import { Hono } from 'hono';
import { recordUsage } from '../lib/usage.js';
import { ok, fail } from '../lib/http.js';

export const usageRoute = new Hono();

/** 浏览器端匿名上报：只含板块 ID 与秒数 */
usageRoute.post('/report', async (c) => {
  const body = await c.req.json<{ rows?: { section: string; clicks: number; seconds: number }[] }>().catch(() => ({} as any));
  const rows = body.rows;
  if (!Array.isArray(rows) || rows.length > 200) return fail(c, 400, 'BAD_BODY', 'rows 非法');
  recordUsage(rows);
  return ok(c, { accepted: rows.length });
});
