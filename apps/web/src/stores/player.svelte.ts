import type { Track } from '../lib/api';
import { library } from './library.svelte';
import { ShuffleDeck, type ShuffleState } from '../lib/shuffle';
import { listenStats } from './listenStats.svelte';
import { route } from '../lib/router.svelte';

/** 没显式标记来源时按当前页面兜底，保证任何入口播放都能统计 */
const ROUTE_SECTION: Record<string, string> = {
  home: 'home:other', charts: 'charts:list', chart: 'charts:detail', search: 'search:song',
  mvwall: 'mv:wall', mv: 'mv:detail', artist: 'entity:artist', album: 'entity:album',
  playlist: 'entity:playlist', bili: 'bili:feed', library: 'library', downloads: 'downloads',
};
export function sectionOf(explicit: string) {
  return explicit || ROUTE_SECTION[route.name] || 'other:' + route.name;
}

export type PlayState = 'idle' | 'resolving' | 'ready' | 'failed';
export interface UnlockInfo { strategy: string; provider: string; actualBr: number | null; container?: string }

class PlayerStore {
  audio: HTMLAudioElement | null = null;
  private lastAudioTime = 0;
  queue = $state<Track[]>([]);
  index = $state(-1);
  playing = $state(false);
  state = $state<PlayState>('idle');
  position = $state(0);
  duration = $state(0);
  unlock = $state<UnlockInfo | null>(null);
  error = $state('');
  attempts = $state<{ strategy: string; ok: boolean; code?: string; ms: number }[]>([]);
  current = $state<Track | null>(null);
  rate = $state(1);
  volume = $state(1);
  shuffle = $state(false);
  private deck = new ShuffleDeck();
  private lastSaved = 0;

  constructor() {
    try {
      this.shuffle = localStorage.getItem('cadence.shuffle') === '1';
      const raw = localStorage.getItem('cadence.shuffleState');
      if (raw) this.deck = new ShuffleDeck(Math.random, JSON.parse(raw) as ShuffleState);
    } catch { /* 忽略损坏的本地状态 */ }
  }

  private shuffleItems() {
    return this.queue.map((t) => ({ id: t.trackId, artist: t.artist }));
  }

  private saveShuffle() {
    try { localStorage.setItem('cadence.shuffleState', JSON.stringify(this.deck.snapshot())); } catch { /* ignore */ }
  }

  toggleShuffle() {
    this.shuffle = !this.shuffle;
    try { localStorage.setItem('cadence.shuffle', this.shuffle ? '1' : '0'); } catch { /* ignore */ }
    if (this.shuffle) {
      this.deck.reset();
      this.deck.observe(this.shuffleItems(), this.current?.trackId ?? '');
    }
    this.saveShuffle();
  }

  attach(el: HTMLAudioElement) {
    if (this.audio === el) return;
    this.audio = el;
    el.preload = 'metadata';
    // 用媒体播放进度而非墙钟计时：timeupdate 被浏览器节流时也不会少算，
    // 暂停时 currentTime 不前进、恢复后接着走，天然不会把暂停时长算进去。
    this.lastAudioTime = el.currentTime || 0;
    el.addEventListener('play', () => { this.playing = true; this.lastAudioTime = this.audio?.currentTime ?? 0; });
    el.addEventListener('pause', () => { this.playing = false; this.lastAudioTime = this.audio?.currentTime ?? 0; });
    el.addEventListener('seeking', () => {
      if (this.playing) listenStats.tick(0, this.audio?.currentTime ?? 0, true);
      this.lastAudioTime = this.audio?.currentTime ?? 0;
    });
    el.addEventListener('timeupdate', () => {
      if (this.audio) { this.position = this.audio.currentTime; this.duration = this.audio.duration || 0; }
      // 用户端听歌统计：只累计真实播放的媒体进度差
      const t = this.audio?.currentTime ?? 0;
      if (this.playing) listenStats.tick(t - this.lastAudioTime, t, false);
      this.lastAudioTime = t;
      const now = Date.now();
      if (this.current && this.audio && now - this.lastSaved > 3000 && this.audio.currentTime > 3) {
        this.lastSaved = now;
        try { localStorage.setItem('cadence.pos.' + this.current.trackId, String(this.audio.currentTime)); } catch { /* ignore */ }
      }
    });
    el.addEventListener('ended', () => { this.next(); });
    el.addEventListener('error', () => { if (this.state === 'ready') this.state = 'failed'; });
  }

  /** 打开播放页时从 audio 元素重新取一次真实进度，避免 state 落后于实际播放位置 */
  syncNow() {
    if (!this.audio) return;
    if (Number.isFinite(this.audio.currentTime)) this.position = this.audio.currentTime;
    if (Number.isFinite(this.audio.duration)) this.duration = this.audio.duration;
  }

  /** 读该曲自己的记忆位置（秒） */
  savedPosition(trackId: string): number {
    try { return Number(localStorage.getItem('cadence.pos.' + trackId) ?? 0) || 0; } catch { return 0; }
  }

  /** 取流失败时彻底断掉上一首，避免“点播放又播回上一首” */
  private detachAudio() {
    const a = this.audio;
    if (!a) return;
    try { a.pause(); } catch { /* ignore */ }
    a.removeAttribute('src');
    try { a.load(); } catch { /* ignore */ }
  }

  async playTrack(t: Track, queue?: Track[]) {
    if (queue?.length) { this.queue = queue; this.index = queue.findIndex((x) => x.trackId === t.trackId); }
    else if (!this.queue.some((x) => x.trackId === t.trackId)) { this.queue = [...this.queue, t]; this.index = this.queue.length - 1; }

    this.current = t;
    this.lastAudioTime = 0; // 切歌后 currentTime 归零，重置统计基准避免把上一首尾巴算进来
    if (this.shuffle) { this.deck.observe(this.shuffleItems(), t.trackId); this.saveShuffle(); }
    this.state = 'resolving';
    this.error = '';
    this.unlock = null;
    this.attempts = [];
    // 进度条立刻属于“这首歌”：有记忆用记忆，没有显示 0
    const resumeAt = this.savedPosition(t.trackId);
    this.position = resumeAt > 3 ? resumeAt : 0;
    this.duration = 0;

    try {
      const res = await fetch('/api/play/' + encodeURIComponent(t.trackId), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          quality: 'exhigh',
          meta: { title: t.title, artist: t.artist, durationMs: t.durationMs, mediaMid: t.mediaMid },
        }),
      });
      const j = await res.json();
      this.attempts = j.attempts ?? [];
      if (!j.ok) {
        this.state = 'failed';
        this.error = (j.code ?? '') + ': ' + (j.message ?? '播放失败');
        this.detachAudio();
        this.position = 0;
        this.duration = 0;
        this.playing = false;
        return;
      }
      this.unlock = j.data.unlock;
      this.state = 'ready';
      library.pushHistory(t);
      if (this.audio) {
        const audio = this.audio;
        audio.src = j.data.streamUrl;
        // 续播：同一首记住上次位置
        const saved = Number(localStorage.getItem('cadence.pos.' + t.trackId) ?? 0);
        if (saved > 3) {
          const onMeta = () => { if (saved < (audio.duration || 1e9) - 2) audio.currentTime = saved; audio.removeEventListener('loadedmetadata', onMeta); };
          audio.addEventListener('loadedmetadata', onMeta);
        }
        audio.playbackRate = this.rate;
        audio.volume = this.volume;
        await audio.play().catch(() => {});
        this.syncMediaSession(t);
      }
    } catch (e) {
      this.state = 'failed';
      this.error = e instanceof Error ? e.message : '播放失败';
      this.detachAudio();
      this.position = 0;
      this.duration = 0;
      this.playing = false;
    }
  }

  toggle() {
    // 失败态点播放 = 重试当前曲，绝不播旧源
    if (this.state === 'failed' && this.current) { void this.playTrack(this.current); return; }

    if (!this.audio) return;
    if (this.audio.paused) this.audio.play().catch(() => {});
    else this.audio.pause();
  }

  seekTo(ratio: number) {
    if (!this.audio || !Number.isFinite(this.audio.duration)) return;
    this.audio.currentTime = Math.max(0, Math.min(1, ratio)) * this.audio.duration;
  }

  next() {
    if (!this.queue.length) return;
    if (this.shuffle) {
      const id = this.deck.target(this.shuffleItems(), this.current?.trackId ?? '', 1);
      const at = this.queue.findIndex((x) => x.trackId === id);
      if (at >= 0) {
        this.index = at;
        void this.playTrack(this.queue[at]!);
        return;
      }
    }
    const i = (this.index + 1) % this.queue.length;
    this.index = i;
    const t = this.queue[i];
    if (t) void this.playTrack(t);
  }

  prev() {
    if (!this.queue.length) return;
    if (this.shuffle) {
      const id = this.deck.target(this.shuffleItems(), this.current?.trackId ?? '', -1);
      const at = this.queue.findIndex((x) => x.trackId === id);
      if (at >= 0) {
        this.index = at;
        void this.playTrack(this.queue[at]!);
        return;
      }
    }
    const i = (this.index - 1 + this.queue.length) % this.queue.length;
    this.index = i;
    const t = this.queue[i];
    if (t) void this.playTrack(t);
  }

  setRate(v: number) { this.rate = v; if (this.audio) this.audio.playbackRate = v; }
  setVolume(v: number) { this.volume = v; if (this.audio) this.audio.volume = v; }

  private syncMediaSession(t: Track) {
    const ms: any = (navigator as any).mediaSession;
    if (!ms) return;
    try {
      ms.metadata = new (window as any).MediaMetadata({
        title: t.title, artist: t.artist, album: t.album,
        artwork: t.cover ? [{ src: t.cover, sizes: '512x512' }] : [],
      });
      ms.setActionHandler('play', () => this.toggle());
      ms.setActionHandler('pause', () => this.toggle());
      ms.setActionHandler('nexttrack', () => this.next());
      ms.setActionHandler('previoustrack', () => this.prev());
    } catch { /* ignore */ }
  }

  setQueue(list: Track[], startAt = 0, section = '') {
    this.queue = list;
    this.index = startAt;
    listenStats.setSection(sectionOf(section));
    if (this.shuffle) {
      this.deck.reset();
      this.deck.observe(this.shuffleItems(), list[startAt]?.trackId ?? '');
      this.saveShuffle();
    }
    const t = list[startAt];
    if (t) void this.playTrack(t);
  }
}

export const player = new PlayerStore();