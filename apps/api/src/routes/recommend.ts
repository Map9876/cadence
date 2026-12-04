import { Hono } from 'hono';
import { netease } from '../providers/netease/api.js';
import { normalizeTrack } from '../providers/netease/normalize.js';
import { didOf } from '../lib/did.js';
import { getFavorites, getHistory } from '../lib/store.js';
import { cached } from '../lib/cache.js';
import { ok } from '../lib/http.js';
import * as bili from '../providers/bilibili/api.js';

export const recommendRoute = new Hono();

/** 匿名「猜你喜欢」：取最近播放/收藏里出现最多的艺人，拉他们的热门歌；不足则用新歌补齐 */
recommendRoute.get('/daily', async (c) => {
  const did = didOf(c);
  const rows = [...getHistory(did), ...getFavorites(did)];

  const counter = new Map<number, number>();
  for (const r of rows) {
    const ids: number[] = r.track?.artistIds ?? [];
    ids.slice(0, 1).forEach((id) => counter.set(id, (counter.get(id) ?? 0) + 1));
  }
  const topArtists = [...counter.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);

  const result = await cached('recommend:' + did + ':' + topArtists.join(','), 30 * 60_000, async () => {
    const collected: any[] = [];
    for (const id of topArtists) {
      try {
        const d: any = await netease.artistTopSongs(id, 12);
        for (const s of d?.songs ?? []) collected.push(normalizeTrack(s));
      } catch { /* 单艺人失败不影响整体 */ }
    }

    const seen = new Set<string>();
    const tracks = collected.filter((t) => (seen.has(t.trackId) ? false : (seen.add(t.trackId), true))).slice(0, 12);

    if (tracks.length < 6) {
      try {
        const ns: any = await netease.newsong(12);
        for (const x of ns?.result ?? []) {
          const t = normalizeTrack(x.song ?? x);
          if (!seen.has(t.trackId)) { seen.add(t.trackId); tracks.push(t); }
        }
      } catch { /* ignore */ }
    }

    return {
      basis: topArtists.length ? ('history' as const) : ('newsong' as const),
      artistIds: topArtists,
      tracks: tracks.slice(0, 12),
    };
  });

  return ok(c, { did, ...result }, 300);
});

/**
 * B站「为你推荐」（M24）。
 * 参考 bili-music/src-tauri/src/home_feed/for_you.rs：
 *   最近播放/收藏 → 最多 2 个 seed → archive/related 拉相关 → 60–600s + 音乐区 +
 *   排除已听 → 同 UP 最多 2 首 → 上限 20；不足用新歌速递/榜单补位。
 * 与音频区 song/similar 不同，related 返回真实 bvid，能直接发票据播放。
 */
recommendRoute.get('/for-you', async (c) => {
  const did = didOf(c);
  const refresh = c.req.query('refresh') === '1';
  const rows = [...getHistory(did), ...getFavorites(did)];

  const biliRows = rows.filter((r) => String(r.track?.trackId ?? '').startsWith('bili:'));
  const bvidOf = (r: (typeof rows)[number]) => String(r.track.trackId).split(':')[1] ?? '';
  const heard = new Set(biliRows.map((r) => bvidOf(r).toLowerCase()).filter(Boolean));

  // 最近未听过的 2 首作 seed；冷启动取音乐区榜单前 2
  const seeds: string[] = [];
  for (const r of biliRows) {
    const bv = bvidOf(r);
    if (bv && !seeds.some((s) => s.toLowerCase() === bv.toLowerCase())) seeds.push(bv);
    if (seeds.length >= 2) break;
  }
  const basis = seeds.length ? 'history' : 'ranking';
  if (!seeds.length) {
    try { seeds.push(...(await bili.ranking(1003)).slice(0, 2).map((x) => x.bvid)); } catch { /* 冷启动失败返回空 */ }
  }
  if (!seeds.length) return ok(c, { did, basis, seeds: [], tracks: [] }, 60);

  const key = `recommend:bili-for-you:${did}:${seeds.join(',')}:${heard.size}`;
  const build = async () => {
    const batches = await Promise.all(seeds.map((s) => bili.related(s).catch(() => [] as bili.BiliVideo[])));

    const excluded = new Set([...heard, ...seeds.map((s) => s.toLowerCase())]);
    const seen = new Set<string>();
    const owners = new Map<number, number>();
    const picked: bili.BiliVideo[] = [];

    // 轮转各 seed 的结果，避免单条相关视频刷屏
    const rounds = Math.max(0, ...batches.map((b) => b.length));
    for (let i = 0; i < rounds && picked.length < 20; i++) {
      for (const batch of batches) {
        const x = batch[i];
        if (!x || !bili.isMusicVideo(x)) continue;
        const bv = x.bvid.toLowerCase();
        if (seen.has(bv) || excluded.has(bv)) continue;
        if (x.mid) {
          const used = owners.get(x.mid) ?? 0;
          if (used >= 2) continue;
          owners.set(x.mid, used + 1);
        }
        seen.add(bv);
        picked.push(x);
        if (picked.length >= 20) break;
      }
    }

    // 不足补位：新歌速递 + 音乐区排行（新歌无时长，播放前由 view 补）
    if (picked.length < 8) {
      const filler = [
        ...(await bili.newMusic().catch(() => [] as bili.BiliVideo[])),
        ...(await bili.ranking(1003).catch(() => [] as bili.BiliVideo[])),
      ];
      for (const x of filler) {
        if (picked.length >= 12) break;
        const bv = x.bvid.toLowerCase();
        if (!bv || seen.has(bv) || excluded.has(bv)) continue;
        if (x.durationMs && !bili.isMusicVideo(x)) continue;
        seen.add(bv);
        picked.push(x);
      }
    }

    return { basis, seeds, tracks: picked.map(bili.toTrack) };
  };

  const result = refresh ? await build() : await cached(key, 30 * 60_000, build);
  return ok(c, { did, ...result }, 300);
});
