import { Hono } from 'hono';
import { clearToken, setToken, tokenStatus, type Provider } from '../lib/tokens.js';
import { fail, ok } from '../lib/http.js';

export const authRoute = new Hono();

const VALID: Provider[] = ['qq', 'kugou', 'bilibili', 'netease'];

authRoute.get('/status', (c) => ok(c, tokenStatus()));

authRoute.post('/:provider', async (c) => {
  const provider = c.req.param('provider') as Provider;
  if (!VALID.includes(provider)) return fail(c, 400, 'BAD_PROVIDER', '不支持的音源');
  const body = await c.req.json<Record<string, string>>().catch(() => ({}));
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(body ?? {})) {
    if (typeof v === 'string' && v.trim()) fields[k] = v.trim();
  }
  if (!Object.keys(fields).length) return fail(c, 400, 'EMPTY', '没有可保存的内容');
  // 只保存，不回显任何内容
  setToken(provider, fields);
  return ok(c, { provider, bound: true, updatedAt: Date.now(), keys: Object.keys(fields) });
});

authRoute.delete('/:provider', (c) => {
  const provider = c.req.param('provider') as Provider;
  if (!VALID.includes(provider)) return fail(c, 400, 'BAD_PROVIDER', '不支持的音源');
  clearToken(provider);
  return ok(c, { provider, bound: false });
});
