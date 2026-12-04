import { Hono } from 'hono';
import { cached } from '../lib/cache.js';
import { fail, ok } from '../lib/http.js';
import * as kugou from '../providers/kugou/api.js';
import * as bili from '../providers/bilibili/api.js';

export const chartsRoute = new Hono();

chartsRoute.get('/kugou', async (c) => {
  const rankid = Number(c.req.query('rankid') ?? 8888) || 8888;
  const limit = Math.min(Number(c.req.query('limit') ?? 20) || 20, 50);
  try {
    const items = await cached('kugou:chart:' + rankid + ':' + limit, 10 * 60_000, () => kugou.chart(rankid, limit));
    if (!items.length) return fail(c, 502, 'EMPTY', '酷狗榜单暂无数据');
    return ok(c, { rankid, items }, 600);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'kugou chart failed');
  }
});
chartsRoute.get('/bilibili', async (c) => {
  const rid = Number(c.req.query('rid') ?? 1003) || 1003;
  const all = c.req.query('all') === '1';
  try {
    // 默认按 bili-music 的口径过滤：1–10 分钟、音乐区、非教学/乐评
    const items = await cached('bili:rank:' + rid + ':' + all, 5 * 60_000, async () => {
      const rows = await bili.ranking(rid);
      return all ? rows : rows.filter(bili.isMusicVideo);
    });
    if (!items.length) return fail(c, 502, 'EMPTY', 'B站排行暂无数据');
    return ok(c, { rid, items }, 300);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'bilibili ranking failed');
  }
});

chartsRoute.get('/bilibili/feed', async (c) => {
  const rid = Number(c.req.query('rid') ?? 1003) || 1003;
  const page = Math.max(1, Number(c.req.query('page') ?? 1) || 1);
  try {
    const items = await cached('bili:feed:' + rid + ':' + page, 3 * 60_000, () => bili.regionFeed(rid, page, 20));
    return ok(c, { rid, page, items }, 180);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'bilibili feed failed');
  }
});
