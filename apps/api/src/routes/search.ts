import { Hono } from 'hono';
import { netease } from '../providers/netease/api.js';
import { normalizeTrack } from '../providers/netease/normalize.js';
import { fail, ok } from '../lib/http.js';
import { cached } from '../lib/cache.js';
import * as qq from '../providers/qq/api.js';
import * as kugou from '../providers/kugou/api.js';
import * as bili from '../providers/bilibili/api.js';

export const searchRoute = new Hono();

type SearchType = 'song' | 'artist' | 'album' | 'playlist' | 'mv';
const TYPE_MAP: Record<SearchType, 1 | 10 | 100 | 1000 | 1004> = {
  song: 1, album: 10, artist: 100, playlist: 1000, mv: 1004,
};

searchRoute.get('/', async (c) => {
  const q = (c.req.query('q') ?? '').trim();
  if (!q) return fail(c, 400, 'MISSING_Q', '缺少 q');
  const source = (c.req.query('source') ?? 'netease') as 'netease' | 'qq' | 'kugou' | 'bilibili';

  if (source === 'bilibili') {
    const limit = Math.min(Number(c.req.query('limit') ?? 20) || 20, 50);
    try {
      const rows = await cached('search:bili:' + q + ':' + limit, 60_000, async () => {
        const list = await bili.searchVideo(q, limit);
        return list.map((x) => ({
          trackId: 'bili:' + x.bvid + ':0', origin: 'bilibili', title: x.title, artist: x.up,
          album: x.tag ?? '', durationMs: x.durationMs, cover: x.cover, fee: 0,
        }));
      });
      return ok(c, { type: 'song', source, q, total: rows.length, tracks: rows }, 60);
    } catch (e) {
      return fail(c, 502, 'UPSTREAM', 'bilibili 搜索失败: ' + (e instanceof Error ? e.message : ''));
    }
  }

  if (source === 'qq' || source === 'kugou') {
    const limit = Math.min(Number(c.req.query('limit') ?? 20) || 20, 50);
    try {
      const rows = await cached('search:' + source + ':' + q + ':' + limit, 60_000, async () => {
        if (source === 'qq') {
          const list = await qq.search(q, limit);
          return list.map((x) => ({
            trackId: 'qq:' + x.mid, origin: 'qq', title: x.name, artist: x.artist,
            album: x.album, durationMs: x.durationMs, cover: '', fee: 0, mediaMid: x.mediaMid,
          }));
        }
        const list = await kugou.search(q, limit);
        return list.map((x) => ({
          trackId: 'kg:' + x.hash, origin: 'kugou', title: x.name, artist: x.artist,
          album: x.album, durationMs: x.durationMs, cover: x.cover ?? '', fee: 0,
        }));
      });
      return ok(c, { type: 'song', source, q, total: rows.length, tracks: rows }, 60);
    } catch (e) {
      return fail(c, 502, 'UPSTREAM', (source + ' 搜索失败: ') + (e instanceof Error ? e.message : ''));
    }
  }
  const type = ((c.req.query('type') ?? 'song') as SearchType);
  if (!TYPE_MAP[type]) return fail(c, 400, 'BAD_TYPE', 'type 仅支持 song|artist|album|playlist|mv');
  const limit = Math.min(Number(c.req.query('limit') ?? 30) || 30, 50);
  const offset = Math.max(Number(c.req.query('offset') ?? 0) || 0, 0);
  const cookie = c.req.header('x-netease-cookie') || undefined;

  try {
    // 注意：失败结果不能进缓存，否则 60s 内持续 502
    const res: any = await cached('search:' + type + ':' + q + ':' + limit + ':' + offset, 60_000, async () => {
      const r: any = await netease.cloudsearch(q, TYPE_MAP[type], limit, offset, { cookie });
      if (r?.code !== 200) throw new Error('upstream ' + r?.code);
      return r;
    });
    const r = res.result ?? {};

    if (type === 'song') {
      return ok(c, { type, q, total: r.songCount ?? 0, tracks: (r.songs ?? []).map(normalizeTrack) }, 60);
    }
    if (type === 'artist') {
      return ok(c, {
        type, q, total: r.artistCount ?? 0,
        artists: (r.artists ?? []).map((a: any) => ({
          id: a.id, name: a.name, avatar: a.picUrl ?? a.img1v1Url ?? '',
          albumSize: a.albumSize ?? 0, source: 'netease' as const,
        })),
      }, 60);
    }
    if (type === 'album') {
      return ok(c, {
        type, q, total: r.albumCount ?? 0,
        albums: (r.albums ?? []).map((a: any) => ({
          id: a.id, name: a.name, cover: a.picUrl,
          artist: (a.artists ?? []).map((x: any) => x.name).join(' / '),
          publishTime: a.publishTime ?? 0, source: 'netease' as const,
        })),
      }, 60);
    }
    if (type === 'playlist') {
      return ok(c, {
        type, q, total: r.playlistCount ?? 0,
        playlists: (r.playlists ?? []).map((p: any) => ({
          id: p.id, name: p.name, cover: p.coverImgUrl,
          playCount: p.playCount ?? 0, trackCount: p.trackCount ?? 0,
          creator: p.creator?.nickname ?? '', source: 'netease' as const,
        })),
      }, 60);
    }
    return ok(c, {
      type, q, total: r.mvCount ?? 0,
      mvs: (r.mvs ?? []).map((m: any) => ({
        id: m.id, name: m.name, cover: m.cover, artist: m.artistName,
        durationMs: m.duration ?? 0, playCount: m.playCount ?? 0, source: 'netease' as const,
      })),
    }, 60);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'search failed');
  }
});