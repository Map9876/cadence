/**
 * 用户端听歌统计（只存本机 localStorage，不上传明细）。
 * - 每天 24 个桶的真实播放秒数：cadence.listen.days -> { "2026-12-04": [0,...23] }
 * - 板块维度：cadence.listen.sections -> { "home:recommend": { clicks, seconds } }
 * - 当前段落来源由 player.setQueue(list, index, section) 传入。
 */
const DAYS_KEY = 'cadence.listen.days';
const SECTIONS_KEY = 'cadence.listen.sections';
const MAX_DAYS = 400;

type DayBuckets = Record<string, number[]>;
type SectionStat = { clicks: number; seconds: number };
type SectionMap = Record<string, SectionStat>;

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T ?? fallback; } catch { return fallback; }
}
function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ }
}

class ListenStats {
  days = $state<DayBuckets>(read(DAYS_KEY, {} as DayBuckets));
  sections = $state<SectionMap>(read(SECTIONS_KEY, {} as SectionMap));
  private pending = 0;
  private section = '';
  private lastTick = 0;
  // 本会话待上报的增量（只含板块 ID + 秒数）
  private reportRows: Record<string, { clicks: number; seconds: number }> = {};
  private reportTimer: ReturnType<typeof setInterval> | null = null;
  // 小站版 WBI：服务端签发的会话与短期密钥
  private sid = '';
  private secret = '';
  private exp = 0;
  private progress = 0;
  private seekFlag = false;
  private sessionPromise: Promise<void> | null = null;

  setSection(section: string) {
    const next = section || '';
    if (next !== this.section) {
      // 切板块：先把上一板块积攒的增量发掉，保证一条心跳只对应一个板块、进度单调
      if (this.section && Object.keys(this.reportRows).length) void this.flushBeat();
      this.section = next;
      this.progress = 0;
      this.seekFlag = true; // 新板块进度从 0 起，服务端允许显式重置
    }
    if (!this.section) return;
    const cur = this.sections[this.section] ?? { clicks: 0, seconds: 0 };
    cur.clicks += 1;
    this.sections = { ...this.sections, [this.section]: cur };
    write(SECTIONS_KEY, this.sections);
    const r = this.reportRows[this.section] ?? { clicks: 0, seconds: 0 };
    r.clicks += 1;
    this.reportRows[this.section] = r;
    this.startReporting();
  }

  /**
   * 累计真实播放秒数。调用方传 audio.currentTime 的差值（媒体进度），
   * 不用 Date.now() 墙钟差——浏览器会节流 timeupdate，墙钟差被 5s 上限削掉会导致少算。
   */
  tick(sec: number, progress = 0, seek = false) {
    if (seek) { this.seekFlag = true; this.progress = progress; }
    if (Number.isFinite(progress)) this.progress = progress;
    if (!Number.isFinite(sec) || sec <= 0 || sec > 30) return;
    this.pending += sec;
    const now = new Date();
    const key = now.toISOString().slice(0, 10);
    const buckets = (this.days[key] ?? Array(24).fill(0)).slice();
    buckets[now.getHours()] = (buckets[now.getHours()] ?? 0) + sec;
    const next = { ...this.days, [key]: buckets };
    const keys = Object.keys(next).sort();
    if (keys.length > MAX_DAYS) delete next[keys[0]!];
    this.days = next;
    write(DAYS_KEY, next);

    if (this.section) {
      const cur = this.sections[this.section] ?? { clicks: 0, seconds: 0 };
      cur.seconds += sec;
      this.sections = { ...this.sections, [this.section]: cur };
      write(SECTIONS_KEY, this.sections);
      const r = this.reportRows[this.section] ?? { clicks: 0, seconds: 0 };
      r.seconds += sec;
      this.reportRows[this.section] = r;
    }
    this.lastTick = Date.now();
  }

  private startReporting() {
    this.ensureSession();
    if (this.reportTimer) return;
    // 心跳 20 秒一次，本地积攒批量发（B站长视频约 5s，小站没必要那么密）
    this.reportTimer = setInterval(() => void this.flushBeat(), 20_000);
    this.reportTimer.unref?.();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') void this.flushBeat();
      });
      window.addEventListener('pagehide', () => {
        void this.flushBeat();
        if (this.sid) void fetch('/api/usage/close', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sid: this.sid }), keepalive: true,
        }).catch(() => {});
      });
    }
  }

  private ensureSession(): Promise<void> {
    if (this.sid && Date.now() < this.exp - 30_000) return Promise.resolve();
    if (this.sessionPromise) return this.sessionPromise;
    this.sessionPromise = fetch('/api/usage/session', { method: 'POST' })
      .then((r) => r.json())
      .then((j) => {
        if (j?.ok) { this.sid = j.data.sid; this.secret = j.data.secret; this.exp = j.data.exp; }
      })
      .catch(() => { /* 离线时降级：不上报，不影响本机统计 */ })
      .finally(() => { this.sessionPromise = null; });
    return this.sessionPromise;
  }

  private async hmac(data: string): Promise<string> {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(this.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
    return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /** 发一条带签名的心跳；一次可携带多个板块的增量 */
  async flushBeat() {
    const rows = Object.entries(this.reportRows).map(([section, v]) => ({ section, ...v }));
    await this.ensureSession();
    if (!this.sid || !rows.length) return;
    const ts = Date.now();
    // 主板块：本轮秒数最多的那个；其余板块的秒数也一并累计到它名下会失真，
    // 所以逐板块发心跳（签名里 section 不参与，服务端按 body.section 落账）。
    // 正常情况只有一个板块（切换时已先 flush）；多板块兜底：逐条递增 ts
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]!;
      const beatTs = ts + i;
      const seconds = Number(r.seconds.toFixed(3));
      const seek = this.seekFlag && i === 0;
      const progress = Number(this.progress.toFixed(3));
      const canonical = `${this.sid}|${beatTs}|${seconds.toFixed(3)}|${progress.toFixed(3)}|${seek ? 1 : 0}`;
      const sig = await this.hmac(canonical);
      try {
        await fetch('/api/usage/beat', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sid: this.sid, ts: beatTs, sig, seconds, progress, seek, section: r.section, clicks: r.clicks }),
          keepalive: true,
        });
      } catch { /* 上报失败不影响本机统计 */ }
    }
    this.reportRows = {};
    this.seekFlag = false;
  }

  get totalSeconds(): number {
    let n = 0;
    for (const buckets of Object.values(this.days)) for (const s of buckets) n += s || 0;
    return Math.round(n);
  }
  get activeDays(): number { return Object.values(this.days).filter((b) => b.some((s) => s > 0)).length; }
  get lastTickAt(): number { return this.lastTick; }
  get sectionList() {
    return Object.entries(this.sections).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.seconds - a.seconds);
  }
  /** 最近 n 天（含今天）的 [{date, seconds}]，用于热力图 */
  recentDays(n = 91) {
    const out: { date: string; seconds: number; level: number }[] = [];
    // 统一用 UTC 日期：写入侧也是 new Date().toISOString().slice(0,10)，
    // 若这里用本地午夜再 toISOString，UTC+8 会退回前一天，导致当天数据永远显示为空。
    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(todayUtc - i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      const sec = Math.round((this.days[key] ?? []).reduce((a, b) => a + (b || 0), 0));
      out.push({ date: key, seconds: sec, level: sec === 0 ? 0 : sec < 600 ? 1 : sec < 1800 ? 2 : sec < 3600 ? 3 : 4 });
    }
    return out;
  }
}

export const listenStats = new ListenStats();
