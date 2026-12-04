import { Hono } from 'hono';
import * as bili from '../providers/bilibili/api.js';
import { mintTicket } from '../lib/ticket.js';
import { fail, ok } from '../lib/http.js';

export const videoRoute = new Hono();

/** B站视频的站内流：拿 MP4 合并流发票据，前端 <video autoplay> 直接播，不用跨域 iframe */
videoRoute.post('/bili/:bvid', async (c) => {
  const bvid = c.req.param('bvid');
  try {
    const v = await bili.view(bvid);
    if (!v) return fail(c, 404, 'NOT_FOUND', 'B站视频不存在');
    const stream = await bili.durl(bvid, v.cid);
    if (!stream) return fail(c, 502, 'NO_VIDEO', 'B站没有可用的 MP4 流（可回退官方播放器）');

    const headers = { referer: 'https://www.bilibili.com/', 'user-agent': 'Mozilla/5.0' };
    // B站 CDN 会用非标准端口（如 4483）和 mountaintoys.cn 边缘域名，
    // 通用 hostguard 只允许 80/443，所以这里对 B站流单独校验域名后缀。
    let u: URL;
    try { u = new URL(stream.url); } catch { return fail(c, 502, 'BAD_URL', '音源地址非法'); }
    const BILI_CDN = ['bilivideo.com', 'bilivideo.cn', 'bilibili.com', 'mountaintoys.cn'];
    if (u.protocol !== 'https:' || !BILI_CDN.some((s) => u.hostname === s || u.hostname.endsWith('.' + s))) {
      return fail(c, 502, 'HOST_NOT_ALLOWED', '视频源域名不在 B站 CDN 白名单');
    }

    const t = mintTicket({
      url: stream.url, kind: 'video', headers,
      expectDurationMs: v.durationMs,
      unlock: { strategy: 'official', provider: 'bilibili', claimedQuality: 'mp4' },
    });

    return ok(c, {
      bvid, title: v.title, cover: v.cover, durationMs: v.durationMs, bytes: stream.size,
      ticket: t.id, streamUrl: `/api/media/stream/${t.id}`, expiresAt: t.expiresAt,
    }, 300);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : '视频解析失败');
  }
});
