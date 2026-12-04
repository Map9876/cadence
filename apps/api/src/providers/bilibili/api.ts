const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/132.0 Safari/537.36';
const REFERER = 'https://www.bilibili.com/';

let buvidCache: { b3: string; b4: string; at: number } | null = null;
const BUVID_TTL = 6 * 3600_000;

/** buvid3/buvid4：不带这个 cookie 时 B站多数接口回 412 / 空 */
export async function getBuvid(): Promise<{ b3: string; b4: string }> {
  if (buvidCache && Date.now() - buvidCache.at < BUVID_TTL) return { b3: buvidCache.b3, b4: buvidCache.b4 };
  try {
    const res = await fetch('https://api.bilibili.com/x/frontend/finger/spi', { headers: { 'user-agent': UA } });
    const j: any = await res.json();
    const b3 = j?.data?.b_3 ?? '';
    const b4 = j?.data?.b_4 ?? '';
    if (b3) buvidCache = { b3, b4, at: Date.now() };
    return { b3, b4 };
  } catch {
    return { b3: '', b4: '' };
  }
}

async function bget(path: string, params: Record<string, string | number> = {}, opts: { referer?: boolean; ua?: string } = {}) {
  const { b3, b4 } = await getBuvid();
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const url = 'https://api.bilibili.com' + path + (qs.size ? '?' + qs.toString() : '');
  const headers: Record<string, string> = {};
  // 关键：ranking/v2 带 Referer 会 -352（azusa 注释：using a referrer actually gets blocked）
  if (opts.referer !== false) headers.referer = REFERER;
  headers['user-agent'] = opts.ua ?? UA;
  if (b3) headers.cookie = 'buvid3=' + b3 + (b4 ? '; buvid4=' + b4 : '');
  const res = await fetch(url, { headers });
  const text = await res.text();
  try { return JSON.parse(text); } catch { throw new Error('bili 非 JSON (' + res.status + ')'); }
}

export interface BiliVideo {
  bvid: string; cid: number; title: string; up: string;
  cover: string; durationMs: number; tag?: string; play?: number;
  danmaku?: number;
  mid?: number; pid?: number;
}

const httpsify = (u: string) => (u ? u.replace(/^http:\/\//, 'https://') : '');
const stripEm = (s: string) => (s ?? '').replace(/<[^>]+>/g, '');

/** bili-music/ranking.rs 的口径：1–10 分钟才算「歌」，短片段/长讲座不当曲目 */
export const MIN_SECONDS = 60;
export const MAX_SECONDS = 600;
const NEGATIVE_WORDS = ['教学', '教程', '乐评', '解说', '解析', '讲解', '教会', '一节课', '保姆级', '零基础入门'];

export function isMusicVideo(x: BiliVideo): boolean {
  if (!x.bvid) return false;
  const sec = x.durationMs / 1000;
  if (!(sec >= MIN_SECONDS && sec <= MAX_SECONDS)) return false;
  if (x.pid !== undefined && x.pid !== 1003) return false;
  if (NEGATIVE_WORDS.some((w) => x.title.includes(w))) return false;
  return true;
}

/** B站视频 → 本项目 Track（bili:<bvid>:<cid>，播放时凭 bvid 取 cid） */
export function toTrack(x: BiliVideo) {
  return {
    trackId: 'bili:' + x.bvid + ':0',
    origin: 'bilibili',
    title: x.title,
    artist: x.up || '未知 UP',
    album: x.tag ?? '',
    durationMs: x.durationMs,
    cover: x.cover,
    fee: 0,
  };
}

/**
 * 音乐区排行：用 ranking/v2，且 **不带 Referer**（带 Referer 必 -352，azusa 的 HACK）。
 * 音乐区 rid：官方「音乐」分区是 1003（bili-music 项目用 1003），3 是「音乐」旧分区。
 */
export async function ranking(rid = 1003): Promise<BiliVideo[]> {
  const j: any = await bget('/x/web-interface/ranking/v2', { rid, type: 'all' }, { referer: false });
  const list: any[] = j?.data?.list ?? [];
  return list.map((x) => ({
    bvid: x.bvid,
    cid: Number(x.cid ?? 0),
    title: stripEm(x.title),
    // ranking/v2 的作者字段是 owner.name，不是 author（author 是搜索/分区流的字段）
    up: x.owner?.name ?? x.author ?? '',
    cover: httpsify(x.pic ?? ''),
    durationMs: (x.duration ?? 0) * 1000,
    tag: x.tname ?? x.typename ?? '',
    play: x.stat?.view ?? 0,
    danmaku: x.stat?.danmaku ?? x.stat?.video_review ?? 0,
    mid: x.owner?.mid ? Number(x.owner.mid) : undefined,
    pid: x.pid_v2 ?? undefined,
  }));
}

/** 视频搜索：带 buvid3 时实测 code 0 */
export async function searchVideo(keyword: string, limit = 20): Promise<BiliVideo[]> {
  const j: any = await bget('/x/web-interface/search/type', {
    search_type: 'video', keyword, page: 1, page_size: Math.min(limit, 50),
  });
  const list: any[] = j?.data?.result ?? [];
  return list.map((x) => ({
    bvid: x.bvid,
    cid: 0, // 搜索结果不带 cid，播放前用 view() 取
    title: stripEm(x.title),
    up: x.author ?? '',
    cover: httpsify('https:' === String(x.pic_url ?? '').slice(0, 5) ? x.pic_url : x.pic ?? ''),
    durationMs: typeof x.duration === 'string' ? parseDur(x.duration) : (x.duration ?? 0) * 1000,
    tag: x.typename ?? '',
    play: x.play ?? 0,
  }));
}

function parseDur(s: string): number {
  const parts = s.split(':').map((x) => Number(x) || 0);
  if (parts.length === 2) return (parts[0]! * 60 + parts[1]!) * 1000;
  if (parts.length === 3) return (parts[0]! * 3600 + parts[1]! * 60 + parts[2]!) * 1000;
  return 0;
}

/** 详情：cid / 封面 / 时长 */
export async function view(bvid: string): Promise<BiliVideo | null> {
  const j: any = await bget('/x/web-interface/view', { bvid });
  const d = j?.data;
  if (!d) return null;
  return {
    bvid: d.bvid,
    cid: Number(d.cid ?? 0),
    title: d.title ?? '',
    up: d.owner?.name ?? '',
    cover: httpsify(d.pic ?? ''),
    durationMs: (d.duration ?? 0) * 1000,
    tag: d.tname ?? '',
    play: d.stat?.view ?? 0,
  };
}

/** MP4 音视频合并流（fnval=0）：浏览器 <video> 可直接播，用来做站内自动播放 */
export async function durl(bvid: string, cid: number): Promise<{ url: string; size: number } | null> {
  const j: any = await bget('/x/player/playurl', { cid, bvid, qn: 64, fnval: 0 });
  const d = j?.data?.durl?.[0];
  return d?.url ? { url: httpsify(d.url), size: Number(d.size ?? 0) } : null;
}

export interface BiliAudio { url: string; backup: string[]; bandwidth: number }

/** 取流：优先 dash.audio（按带宽降序），无 dash 时回落 durl */
export async function playurl(bvid: string, cid: number): Promise<{ audios: BiliAudio[]; durl?: string }> {
  const j: any = await bget('/x/player/playurl', { cid, bvid, qn: 64, fnval: 16 });
  const data = j?.data ?? {};
  const dash = data?.dash;
  const audios: BiliAudio[] = [];
  if (dash) {
    const push = (arr: any[] | undefined) => {
      for (const a of arr ?? []) {
        if (!a?.baseUrl) continue;
        audios.push({
          url: httpsify(a.baseUrl),
          backup: (a.backupUrl ?? []).map((u: string) => httpsify(u)),
          bandwidth: a.bandwidth ?? 0,
        });
      }
    };
    push(dash.flac?.audio ? [dash.flac.audio] : []);
    push(dash.dolby?.audio ? [dash.dolby.audio] : []);
    push(dash.audio);
    audios.sort((a, b) => b.bandwidth - a.bandwidth);
  }
  const durl = data?.durl?.[0]?.url ? httpsify(data.durl[0].url) : undefined;
  return { audios, durl };
}
/**
 * 分区推荐流（信息流）：display_id 是翻页游标，request_cnt 每页条数。
 * azusa 的 HACK：这里 User-Agent 必须为空，否则 403。
 */
export async function regionFeed(rid = 1003, page = 1, count = 20): Promise<BiliVideo[]> {
  const j: any = await bget('/x/web-interface/region/feed/rcmd', {
    display_id: page, request_cnt: count, from_region: rid,
  }, { ua: '' });
  const list: any[] = j?.data?.archives ?? [];
  return list.map((x) => ({
    bvid: x.bvid, cid: Number(x.cid ?? 0),
    title: stripEm(x.title), up: x.author?.name ?? '',
    cover: httpsify(x.cover ?? x.pic ?? ''),
    durationMs: (x.duration ?? 0) * 1000,
    tag: x.tname ?? '', play: x.stat?.view ?? 0,
    danmaku: x.stat?.danmaku ?? x.stat?.video_review ?? 0,
    mid: x.author?.mid ? Number(x.author.mid) : undefined,
    pid: x.pid_v2 ?? undefined,
  }));
}

/**
 * 相关视频（以歌推歌真正可用的接口）：`archive/related` 返回 bvid + owner.mid，
 * 而音频区 `song/similar` 返回的 bvid 恒为空串、cid 恒为 0，拿不到可播轨道。
 */
export async function related(bvid: string): Promise<BiliVideo[]> {
  const j: any = await bget('/x/web-interface/archive/related', { bvid });
  const list: any[] = j?.data ?? [];
  return list.map((x) => ({
    bvid: x.bvid ?? '',
    cid: 0,
    title: stripEm(x.title ?? ''),
    up: x.owner?.name ?? '',
    mid: x.owner?.mid ? Number(x.owner.mid) : undefined,
    cover: httpsify(x.pic ?? ''),
    durationMs: (x.duration ?? 0) * 1000,
    tag: x.tnamev2 ?? x.tname ?? '',
    // related 的 stat 是数字，ranking 的 stat 是 {view}
    play: typeof x.stat === 'number' ? x.stat : (x.stat?.view ?? 0),
    danmaku: typeof x.stat === 'object' ? (x.stat?.danmaku ?? 0) : 0,
    pid: x.pid_v2 ?? undefined,
  }));
}

/** 新歌速递：没有 duration，只做冷启动/补位，播放前由 view() 补 cid 与时长 */
export async function newMusic(): Promise<BiliVideo[]> {
  const j: any = await bget('/x/centralization/interface/new/music');
  const list: any[] = j?.data?.list ?? [];
  return list.map((x) => ({
    bvid: x.bvid ?? '',
    cid: 0,
    title: stripEm(x.music_title ?? ''),
    up: x.author ?? '',
    cover: httpsify(x.cover ?? ''),
    durationMs: 0,
    tag: x.album ?? '',
    play: x.total_vv ?? 0,
  }));
}

/** 相似音频（以歌推歌）：B站音频库接口 */
export async function similarAudio(sid: string | number): Promise<BiliVideo[]> {
  const j: any = await bget('/audio/music-service-c/web/song/similar', { sid });
  const list: any[] = j?.data ?? [];
  return list.map((x: any) => ({
    bvid: '', cid: 0,
    title: x.title ?? '', up: x.uname ?? '',
    cover: httpsify(x.cover ?? ''),
    durationMs: (x.duration ?? 0) * 1000,
    tag: '', play: x.play_num ?? 0,
  }));
}

/** 某 UP 主的音频列表（按 UP 连播） */
export async function upperAudio(mid: string | number, page = 1, size = 30): Promise<BiliVideo[]> {
  const j: any = await bget('/audio/music-service/web/song/upper', { uid: mid, pn: page, ps: size, order: 1 });
  const list: any[] = j?.data?.data ?? [];
  return list.map((x: any) => ({
    bvid: '', cid: 0,
    title: x.title ?? '', up: x.uname ?? '',
    cover: httpsify(x.cover ?? ''),
    durationMs: (x.duration ?? 0) * 1000,
    tag: '', play: x.play_num ?? 0,
  }));
}
