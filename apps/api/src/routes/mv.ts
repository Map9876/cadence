import { Hono } from 'hono';
import { netease } from '../providers/netease/api.js';
import { cached } from '../lib/cache.js';
import { assertAllowedHost } from '../lib/hostguard.js';
import { probeCandidate } from '../lib/probe.js';
import { mintTicket } from '../lib/ticket.js';
import { fail, ok } from '../lib/http.js';

export const mvRoute = new Hono();

const AREAS = ['全部', '内地', '港台', '欧美', '日本', '韩国'];
const TYPES = ['全部', '官方版', '原生', '现场版', '网易出品'];
const ORDERS = ['上升最快', '最热', '最新', '独家'];
const ORDER_DEFAULT = '最热';

const pick = (v: string | undefined, allowed: string[], fallback = '全部') => (v && allowed.includes(v) ? v : fallback);

mvRoute.get('/', async (c) => {
  const area = pick(c.req.query('area'), AREAS);
  const type = pick(c.req.query('type'), TYPES);
  const order = pick(c.req.query('order'), ORDERS, ORDER_DEFAULT);
  const limit = Math.min(Number(c.req.query('limit') ?? 24) || 24, 48);
  const offset = Math.max(Number(c.req.query('offset') ?? 0) || 0, 0);

  try {
    const data: any = await cached(`mv:${area}:${type}:${order}:${limit}:${offset}`, 120_000, async () => {
      // 「独家」走官方推荐接口；其余走 MV 分类接口（官方总量约 5000 支）
      if (order === '独家') return netease.mvExclusive(Math.min(limit + offset, 60));
      const r: any = await netease.mvAll({ area, type, order, limit, offset });
      if (r?.code !== 200) throw new Error('upstream ' + r?.code);
      return r;
    });
    return ok(c, {
      total: data.count ?? data.data?.length ?? 0,
      hasMore: order === '独家' ? false : !!data.hasMore,
      filters: { area, type, order, areas: AREAS, types: TYPES, orders: ORDERS },
      items: (data.data ?? []).map((x: any) => ({
        id: x.id, name: x.name, cover: x.cover, artist: x.artistName,
        artistId: x.artistId,         durationMs: x.duration ?? 0, playCount: x.playCount ?? 0,
        publishTime: x.publishTime ?? 0,
        desc: x.briefDesc ?? '', source: 'netease' as const,
      })),
    }, 120);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'mv list failed');
  }
});

mvRoute.get('/first', async (c) => {
  try {
    const data = await cached('mv:first', 120_000, () => netease.mvFirst(12));
    return ok(c, (data?.data ?? []).map((x: any) => ({
      id: x.id, name: x.name, cover: x.cover, artist: x.artistName,
      durationMs: x.duration ?? 0, playCount: x.playCount ?? 0, source: 'netease' as const,
    })), 120);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'mv first failed');
  }
});

/**
 * 近一年热门 MV：官方 /api/mv/all 没有时间范围参数，且列表项不带 publishTime。
 * 实测「最热」前 40 条全是历史 MV，而「最新」前 100 条全部落在近一年内，
 * 所以以「最新」100 条为候选池，查详情拿 publishTime 后再按播放数排序。
 */
mvRoute.get('/hot-year', async (c) => {
  try {
    const items = await cached('mv:hot-year', 10 * 60_000, async () => {
      const fresh: any = await netease.mvAll({ area: '全部', type: '全部', order: '最新', limit: 100, offset: 0 });
      if (fresh?.code !== 200) throw new Error('upstream ' + fresh?.code);
      const seen = new Set<number>();
      const rows: any[] = (fresh.data ?? []).filter((x: any) => {
        if (seen.has(x.id)) return false;
        seen.add(x.id);
        return true;
      });
      const cutoff = Date.now() - 365 * 24 * 3600_000;
      const out: any[] = [];
      for (let i = 0; i < rows.length; i += 8) {
        const batch = rows.slice(i, i + 8);
        const details = await Promise.all(batch.map((x) => netease.mvDetail(x.id).catch(() => null)));
        batch.forEach((x, k) => {
          // 网易返回的是 "2026-12-31" 这样的日期字符串，不是毫秒时间戳
          const raw = (details[k] as any)?.data?.publishTime;
          const pt = typeof raw === 'number' ? raw : Date.parse(String(raw ?? ''));
          if (Number.isFinite(pt) && pt >= cutoff) {
            out.push({
              id: x.id, name: x.name, cover: x.cover, artist: x.artistName,
              artistId: x.artistId, durationMs: x.duration ?? 0, playCount: x.playCount ?? 0,
              publishTime: pt, desc: x.briefDesc ?? '', source: 'netease' as const,
            });
          }
        });
      }
      return out.sort((a, b) => b.playCount - a.playCount).slice(0, 24);
    });
    return ok(c, { total: items.length, hasMore: false, items }, 600);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'hot-year failed');
  }
});

mvRoute.get('/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isFinite(id)) return fail(c, 400, 'BAD_ID', 'id 非法');
  try {
    const d: any = await netease.mvDetail(id);
    if (!d?.data) return fail(c, 404, 'NOT_FOUND', 'MV 不存在');
    const m = d.data;
    return ok(c, {
      id: m.id, name: m.name, cover: m.cover, artist: m.artistName, artistId: m.artistId,
      durationMs: m.duration ?? 0, playCount: m.playCount ?? 0,
      publishTime: m.publishTime ?? 0, desc: m.desc ?? m.briefDesc ?? '', source: 'netease' as const,
    }, 300);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'mv detail failed');
  }
});

mvRoute.post('/:id/play', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isFinite(id)) return fail(c, 400, 'BAD_ID', 'id 非法');
  const body = await c.req.json<{ r?: number }>().catch(() => ({} as any));
  const candidates = [body.r ?? 720, 480, 240].filter(Boolean);

  let lastErr = '';
  for (const r of candidates) {
    try {
      const u: any = await netease.mvUrl(id, r);
      const item = u?.data?.[0] ?? u?.data;
      const url: string | undefined = item?.url;
      if (!url) { lastErr = `r=${r} 无直链`; continue; }
      assertAllowedHost(url, ['126.net']);
      const d: any = await netease.mvDetail(id).catch(() => null);
      const durationMs = d?.data?.duration ?? 0;
      const verdict = await probeCandidate({ url, headers: { referer: 'https://music.163.com/', 'user-agent': 'Mozilla/5.0' }, claimedBr: item.br ?? 0, expectDurationMs: durationMs }, 8000);
      if (!verdict.ok) { lastErr = `r=${r} 校验失败 ${verdict.code}`; continue; }
      const ticket = mintTicket({ url, kind: 'video', headers: { referer: 'https://music.163.com/', 'user-agent': 'Mozilla/5.0' }, expectDurationMs: durationMs, unlock: { strategy: 'official', provider: 'netease', claimedQuality: String(r), actualBr: verdict.actualBr } });
      return ok(c, {
        ticket: ticket.id, streamUrl: `/api/media/stream/${ticket.id}`,
        r, container: verdict.container, bytes: verdict.contentLength ?? null, expiresAt: ticket.expiresAt,
      });
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }
  return fail(c, 502, 'MV_UNAVAILABLE', lastErr || '没有可用清晰度');
});