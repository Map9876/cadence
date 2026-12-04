import { randomUUID } from 'node:crypto';
import type { Context } from 'hono';

const COOKIE = 'cadence_did';

export function didOf(c: Context): string {
  const h = c.req.header('x-did');
  if (h && /^[\w-]{8,64}$/.test(h)) return h;
  const cookie = c.req.header('cookie') ?? '';
  const m = new RegExp(COOKIE + '=([\\w-]{8,64})').exec(cookie);
  if (m) return m[1]!;
  const fresh = randomUUID();
  c.header('set-cookie', COOKIE + '=' + fresh + '; Path=/; Max-Age=31536000; SameSite=Lax');
  return fresh;
}
