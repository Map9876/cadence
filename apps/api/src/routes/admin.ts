import { Hono } from 'hono';
import { readStats } from '../lib/telemetry.js';
import { breakers } from '../lib/breaker.js';
import { ok } from '../lib/http.js';
import { ticketCount } from '../lib/ticket.js';
import { readUsage } from '../lib/usage.js';

export const adminRoute = new Hono();

adminRoute.get('/usage', (c) => {
  const days = Math.min(Number(c.req.query('days') ?? 30) || 30, 180);
  return ok(c, readUsage(days));
});

adminRoute.get('/unlock/stats', (c) => {
  const hours = Number((c.req.query('window') ?? '24h').replace('h', '')) || 24;
  return ok(c, { ...readStats(hours), openBreakers: breakers.openKeys(), tickets: ticketCount() });
});
