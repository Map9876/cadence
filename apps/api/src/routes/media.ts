import { Hono } from 'hono';
import { memoryUsage } from 'node:process';
import { assertAllowedHost, MediaUrlError } from '../lib/hostguard.js';
import { getTicket, mintTicket, type TicketKind } from '../lib/ticket.js';
import { fail, ok } from '../lib/http.js';

export const mediaRoute = new Hono();

const ALLOW_RAW = process.env.ALLOW_RAW_TICKET === '1';
const EXTRA_HOSTS = (process.env.EXTRA_ALLOWED_HOSTS ?? '').split(',').map((s) => s.trim()).filter(Boolean);

const PASS_HEADERS = [
  'content-type', 'content-length', 'content-range', 'accept-ranges',
  'etag', 'last-modified', 'content-disposition',
] as const;

/** M0 开发期：允许用已知 URL 换票（生产必须关掉，改由 provider 解析） */
mediaRoute.post('/ticket', async (c) => {
  if (!ALLOW_RAW) return fail(c, 403, 'RAW_TICKET_DISABLED', '生产环境不允许用外部 URL 换票');
  const body = await c.req.json<{ url?: string; kind?: TicketKind; headers?: Record<string, string>; expectDurationMs?: number }>()
    .catch(() => ({}) as any);
  if (!body.url) return fail(c, 400, 'MISSING_URL', '缺少 url');
  try {
    assertAllowedHost(body.url, EXTRA_HOSTS);
    const t = mintTicket({
      url: body.url,
      kind: body.kind ?? 'audio',
      headers: body.headers ?? {},
      expectDurationMs: body.expectDurationMs ?? 0,
    });
    return ok(c, {
      ticket: t.id,
      streamUrl: `/api/media/stream/${t.id}`,
      expiresAt: t.expiresAt,
      kind: t.kind,
    });
  } catch (e) {
    if (e instanceof MediaUrlError) return fail(c, 400, e.code, e.message);
    throw e;
  }
});

async function fetchUpstream(ticketUrl: string, headers: Record<string, string>, range?: string) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 12_000);
  try {
    return await fetch(ticketUrl, {
      headers: { ...headers, ...(range ? { range } : {}) },
      redirect: 'follow',
      signal: ac.signal,
    });
  } finally { clearTimeout(timer); }
}

mediaRoute.get('/stream/:id', async (c) => {
  const id = c.req.param('id');
  const found = getTicket(id);
  if (!found.ok) {
    const status = found.reason === 'TICKET_INVALID' ? 404 : 410;
    return fail(c, status as 404 | 410, found.reason, '票据无效或已过期', { retryable: found.reason !== 'TICKET_INVALID' });
  }
  const t = found.ticket;
  const range = c.req.header('range');
  const candidates = [t.url, ...t.backupUrls];
  let lastStatus = 0;
  let lastErr = '';

  for (const candidate of candidates) {
    try {
      const up = await fetchUpstream(candidate, t.headers, range);
      lastStatus = up.status;
      if (up.status !== 200 && up.status !== 206 && up.status !== 416) { lastErr = `upstream ${up.status}`; continue; }
      if (up.status === 416) return new Response(null, { status: 416, headers: { 'accept-ranges': 'bytes' } });

      const resHeaders: Record<string, string> = {
        'cache-control': 'private, max-age=0',
        'x-content-type-options': 'nosniff',
        'accept-ranges': 'bytes',
      };
      for (const h of PASS_HEADERS) {
        const v = up.headers.get(h);
        if (v) resHeaders[h] = v;
      }
      if (t.unlock) {
        resHeaders['x-unlock-provider'] = t.unlock.provider;
        resHeaders['x-unlock-strategy'] = t.unlock.strategy;
        if (t.unlock.actualBr) resHeaders['x-quality-actual'] = String(t.unlock.actualBr);
      }
      if (!resHeaders['content-type']) resHeaders['content-type'] = 'application/octet-stream';

      return new Response(up.body, { status: up.status, headers: resHeaders });
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }
  return fail(c, 502, 'UPSTREAM_FAILED', `上游不可用: ${lastErr || lastStatus}`, { retryable: true, failover: 'exhausted' });
});

mediaRoute.get('/stats', (c) => ok(c, {
  tickets: undefined,
  rssMb: Math.round(memoryUsage().rss / 1048576),
}));
