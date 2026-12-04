import { Hono } from 'hono';
import { netease } from '../providers/netease/api.js';
import { normalizeTrack } from '../providers/netease/normalize.js';
import { cached } from '../lib/cache.js';
import { fail, ok } from '../lib/http.js';

export const entityRoute = new Hono();

entityRoute.get('/artist/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isFinite(id)) return fail(c, 400, 'BAD_ID', 'id 非法');
  try {
    const data = await cached(`artist:${id}`, 300_000, async () => {
      const [detail, songs, albums] = await Promise.all([
        netease.artistDetail(id).catch(() => null as any),
        netease.artistTopSongs(id, 50).catch(() => null as any),
        netease.artistAlbums(id, 24).catch(() => null as any),
      ]);
      return { detail, songs, albums };
    });
    const a = data.detail?.artist;
    if (!a) return fail(c, 404, 'NOT_FOUND', '艺人不存在');
    return ok(c, {
      id: a.id, name: a.name,
      avatar: a.picUrl ?? a.img1v1Url ?? '',
      briefDesc: a.briefDesc ?? '',
      albumSize: a.albumSize ?? 0, musicSize: a.musicSize ?? 0,
      tracks: (data.songs?.songs ?? []).map(normalizeTrack),
      albums: (data.albums?.hotAlbums ?? []).map((x: any) => ({
        id: x.id, name: x.name, cover: x.picUrl, publishTime: x.publishTime ?? 0,
        artist: a.name, source: 'netease' as const,
      })),
      source: 'netease' as const,
    }, 300);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'artist failed');
  }
});

entityRoute.get('/artist/:id/mvs', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isFinite(id)) return fail(c, 400, 'BAD_ID', 'id 非法');
  try {
    const d: any = await cached('artist-mvs:' + id, 300_000, () => netease.artistMvs(id, 12, 0));
    return ok(c, (d?.mvs ?? []).map((m: any) => ({
      id: m.id, name: m.name, cover: m.imgurl16v9 ?? m.cover ?? '',
      artist: m.artistName ?? '', durationMs: m.duration ?? 0,
      playCount: m.playCount ?? 0, source: 'netease' as const,
    })), 300);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'artist mvs failed');
  }
});

entityRoute.get('/album/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isFinite(id)) return fail(c, 400, 'BAD_ID', 'id 非法');
  try {
    const d: any = await cached(`album:${id}`, 300_000, () => netease.albumDetail(id));
    if (!d?.album) return fail(c, 404, 'NOT_FOUND', '专辑不存在');
    return ok(c, {
      id: d.album.id, name: d.album.name, cover: d.album.picUrl,
      artist: (d.album.artists ?? []).map((x: any) => x.name).join(' / '),
      artistId: d.album.artist?.id, publishTime: d.album.publishTime ?? 0,
      desc: d.album.description ?? '',
      tracks: (d.songs ?? []).map(normalizeTrack),
      source: 'netease' as const,
    }, 300);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'album failed');
  }
});

entityRoute.get('/playlist/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isFinite(id)) return fail(c, 400, 'BAD_ID', 'id 非法');
  try {
    const d: any = await cached(`playlist:${id}`, 300_000, () => netease.playlistDetail(id));
    if (!d?.playlist) {
      const code = d?.code ?? 0;
      return code === -462 || code === -460
        ? fail(c, 503, 'RISK_CONTROL', '网易限流，请稍后重试', { retryable: true })
        : fail(c, 404, 'NOT_FOUND', '歌单不存在');
    }
    return ok(c, {
      id: d.playlist.id, name: d.playlist.name, cover: d.playlist.coverImgUrl,
      creator: d.playlist.creator?.nickname ?? '',
      trackCount: d.playlist.trackCount ?? 0,
      desc: d.playlist.description ?? '',
      tracks: (d.playlist.tracks ?? []).map(normalizeTrack),
      source: 'netease' as const,
    }, 300);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'playlist failed');
  }
});