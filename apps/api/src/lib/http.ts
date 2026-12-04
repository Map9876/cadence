import type { Context } from 'hono';

export function ok<T>(c: Context, data: T, ttlSeconds = 0) {
  if (ttlSeconds > 0) {
    c.header('cache-control', `public, max-age=${ttlSeconds}, stale-while-revalidate=${ttlSeconds}`);
  }
  return c.json({ ok: true, data });
}

export function fail(c: Context, status: 400 | 401 | 403 | 404 | 410 | 429 | 500 | 502 | 503, code: string, message: string, extra: Record<string, unknown> = {}) {
  return c.json({ ok: false, code, message, ...extra }, status);
}

export async function withTimeout<T>(p: Promise<T>, ms: number, label = 'timeout'): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(label)), ms); }),
    ]);
  } finally { if (timer) clearTimeout(timer); }
}
