import { Hono } from 'hono';
import { netease } from '../providers/netease/api.js';
import { normalizeTrack } from '../providers/netease/normalize.js';
import { cached } from '../lib/cache.js';
import { ok } from '../lib/http.js';

export const homeRoute = new Hono();

const settle = async <T,>(p: Promise<T>, fallback: T): Promise<T> => p.catch(() => fallback);
const stagger = (ms: number) => new Promise((r) => setTimeout(r, ms));

homeRoute.get('/', async (c) => {
  const data = await cached('home:v1', 60_000, async () => {
    // 分批错开 120ms，避免 5 个请求同时打网易触发 -462
    const ns = await settle(netease.newsong(12), { code: -1, result: [] } as any);
    const pl = await (stagger(120), settle(netease.personalized(12), { code: -1, result: [] } as any));
    const al = await (stagger(120), settle(netease.albumNew(12), { code: -1, albums: [] } as any));
    const tl = await (stagger(120), settle(netease.toplist(), { code: -1, list: [] } as any));
    const mv = await (stagger(120), settle(netease.mvFirst(6), { code: -1, data: [] } as any));

    return {
      newsongs: (ns.result ?? []).map((x: any) => normalizeTrack(x.song ?? x)),
      playlists: (pl.result ?? []).map((x: any) => ({
        id: x.id, name: x.name, cover: x.picUrl, playCount: x.playCount ?? 0,
        trackCount: x.trackCount ?? 0, source: 'netease' as const,
      })),
      albums: (al.albums ?? []).map((x: any) => ({
        id: x.id, name: x.name, cover: x.picUrl,
        artist: (x.artists ?? []).map((a: any) => a.name).join(' / '),
        publishTime: x.publishTime ?? 0, source: 'netease' as const,
      })),
      charts: (tl.list ?? []).slice(0, 6).map((x: any) => ({
        id: x.id, name: x.name, cover: x.coverImgUrl, updateFrequency: x.updateFrequency ?? '',
        trackCount: x.trackCount ?? 0, source: 'netease' as const,
      })),
      mvs: (mv.data ?? []).map((x: any) => ({
        id: x.id, name: x.name, cover: x.cover, artist: x.artistName,
        durationMs: x.duration ?? 0, playCount: x.playCount ?? 0, source: 'netease' as const,
      })),
    };
  });
  return ok(c, data, 60);
});