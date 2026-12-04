export interface Track {
  trackId: string; origin: string; title: string; artist: string; album: string;
  durationMs: number; cover: string; fee: number; mediaMid?: string;
}
export interface MvItem {
  id: number; name: string; cover: string; artist: string; durationMs: number;
  playCount: number; desc?: string; source: string; publishTime?: number;
}
export interface AlbumItem { id: number; name: string; cover: string; artist: string; publishTime: number; source: string }
export interface PlaylistItem { id: number; name: string; cover: string; playCount?: number; trackCount?: number; creator?: string; source: string }
export interface ChartItem { id: number; name: string; cover: string; updateFrequency: string; trackCount?: number; source: string }
export interface BiliVideoItem {
  bvid: string; cid: number; title: string; up: string; cover: string;
  durationMs: number; tag?: string; play?: number; danmaku?: number;
}

/** B站封面统一走本站代理，绕开 i*.hdslb.com 的 Referer 限制与旧 403 缓存 */
export const biliCover = (u: string) => (u ? '/api/img?url=' + encodeURIComponent(u) : '');

export const biliToTrack = (x: BiliVideoItem): Track => ({
  trackId: 'bili:' + x.bvid + ':0', origin: 'bilibili', title: x.title,
  artist: x.up || '未知 UP', album: x.tag ?? '', durationMs: x.durationMs,
  cover: biliCover(x.cover), fee: 0,
});

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.code + ': ' + (j.message ?? 'request failed'));
  return j.data as T;
}

export const api = {
  home: () => get<{ newsongs: Track[]; playlists: PlaylistItem[]; albums: AlbumItem[]; charts: ChartItem[]; mvs: MvItem[] }>('/api/home'),
  search: (q: string, limit = 30) => get<{ total: number; tracks: Track[] }>('/api/search?q=' + encodeURIComponent(q) + '&limit=' + limit),
  charts: () => get<{ charts: ChartItem[] }>('/api/home').then((h) => ({ charts: h.charts })),
  chart: (id: string) => get<{ id: number; name: string; cover: string; tracks: Track[] }>('/api/playlist/' + id),
  artist: (id: string) => get<{ id: number; name: string; avatar: string; briefDesc: string; tracks: Track[]; albums: AlbumItem[] }>('/api/artist/' + id),
  album: (id: string) => get<{ id: number; name: string; cover: string; artist: string; desc: string; tracks: Track[] }>('/api/album/' + id),
  playlist: (id: string) => get<{ id: number; name: string; cover: string; creator: string; desc: string; tracks: Track[] }>('/api/playlist/' + id),
  kugouChart: (rankid = 8888, limit = 20) =>
    get<{ rankid: number; items: { hash: string; title: string; artist: string; durationMs: number }[] }>('/api/charts/kugou?rankid=' + rankid + '&limit=' + limit),
  biliChart: () => get<{ rid: number; items: BiliVideoItem[] }>('/api/charts/bilibili'),
  biliFeed: (page = 1) => get<{ rid: number; page: number; items: BiliVideoItem[] }>('/api/charts/bilibili/feed?page=' + page),
  biliForYou: async (refresh = false) => {
    const d = await get<{ basis: string; seeds: string[]; tracks: Track[] }>('/api/recommend/for-you' + (refresh ? '?refresh=1' : ''));
    return { ...d, tracks: d.tracks.map((t) => ({ ...t, cover: biliCover(t.cover) })) };
  },
  mvList: (p: { area?: string; type?: string; order?: string; limit?: number; offset?: number }) => {
    if (p.order === '近一年热门') {
      return get<{ total: number; hasMore: boolean; items: MvItem[] }>('/api/mv/hot-year');
    }
    const qs = new URLSearchParams();
    Object.entries(p).forEach(([k, v]) => v !== undefined && qs.set(k, String(v)));
    return get<{ total: number; hasMore: boolean; filters: any; items: MvItem[] }>('/api/mv?' + qs.toString());
  },
  mvDetail: (id: string) => get<MvItem & { publishTime: number }>('/api/mv/' + id),
  mvPlay: async (id: string, r = 720) => {
    const res = await fetch('/api/mv/' + id + '/play', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ r }),
    });
    const j = await res.json();
    if (!j.ok) throw new Error(j.code + ': ' + (j.message ?? 'mv play failed'));
    return j.data as { ticket: string; streamUrl: string; r: number; bytes: number | null };
  },
};