import { Hono } from 'hono';
import { assertAllowedHost } from '../lib/hostguard.js';
import { cached } from '../lib/cache.js';

export const imageRoute = new Hono();

/**
 * B站封面代理：部分 i*.hdslb.com 图片在无 Referer / 浏览器缓存旧 403 后会裂。
 * 服务端带 bilibili Referer 取图并缓存一天，前端只请求本站同源地址。
 */
imageRoute.get('/', async (c) => {
  const raw = c.req.query('url') ?? '';
  if (!raw) return c.json({ ok: false, code: 'MISSING_URL', message: '缺少 url' }, 400);
  try {
    assertAllowedHost(raw);
  } catch (e) {
    return c.json({ ok: false, code: 'HOST_NOT_ALLOWED', message: e instanceof Error ? e.message : '域名不允许' }, 403);
  }

  try {
    const bytes = await cached('img:' + raw, 24 * 3600_000, async () => {
      const r = await fetch(raw, {
        headers: { referer: 'https://www.bilibili.com/', 'user-agent': 'Mozilla/5.0' },
      });
      if (!r.ok) throw new Error('upstream ' + r.status);
      return new Uint8Array(await r.arrayBuffer());
    });
    c.header('content-type', 'image/jpeg');
    c.header('cache-control', 'public, max-age=86400');
    return c.body(bytes);
  } catch (e) {
    return c.json({ ok: false, code: 'UPSTREAM', message: e instanceof Error ? e.message : '取图失败' }, 502);
  }
});
