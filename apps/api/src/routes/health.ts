import { Hono } from 'hono';
import { ticketCount } from '../lib/ticket.js';
import { withTimeout } from '../lib/http.js';

export const healthRoute = new Hono();

const UNM = process.env.UNM_ENDPOINT ?? 'http://127.0.0.1:9101';

async function probeUnm() {
  if (process.env.UNM_ENABLED !== '1') return { enabled: false };
  const started = Date.now();
  try {
    const r = await withTimeout(fetch(`${UNM}/healthz`), 800, 'unm health timeout');
    return { enabled: true, ok: r.ok, ms: Date.now() - started };
  } catch (e) {
    return { enabled: true, ok: false, ms: Date.now() - started, error: e instanceof Error ? e.message : 'unknown' };
  }
}

healthRoute.get('/', async (c) => {
  const unm = await probeUnm();
  return c.json({
    ok: true,
    data: {
      service: 'cadence-api',
      uptimeSec: Math.round(process.uptime()),
      rssMb: Math.round(process.memoryUsage().rss / 1048576),
      tickets: ticketCount(),
      unm,
      now: new Date().toISOString(),
    },
  });
});
