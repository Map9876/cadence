import { Hono } from 'hono';
import { recordUsage, recordStrict } from '../lib/usage.js';
import { issueSession, verifyBeat, closeSession } from '../lib/usageSession.js';
import { ok, fail } from '../lib/http.js';

export const usageRoute = new Hono();

/** 服务端签发会话与短期密钥（客户端用它做 HMAC，不知道全局密钥） */
usageRoute.post('/session', (c) => ok(c, issueSession(), 300));

/**
 * 心跳上报：一条=一个节拍，带 HMAC 签名。
 * 通过校验 → 实时近似管道立即累加；严格管道按 (sid, section) 去重累计。
 */
usageRoute.post('/beat', async (c) => {
  const b = await c.req.json<{
    sid?: string; ts?: number; sig?: string; seconds?: number;
    progress?: number; seek?: boolean; section?: string; clicks?: number;
  }>().catch(() => ({} as any));
  const v = verifyBeat(b);
  if (!v.ok) return fail(c, 400, v.code, 'heartbeat 校验失败');
  const section = String(b.section ?? '');
  const clicks = Math.max(0, Math.min(100, Math.round(b.clicks ?? 0)));
  if (section) {
    // 实时近似：立即累加，给前台展示用（可容忍误差）
    recordUsage([{ section, clicks, seconds: Number(b.seconds ?? 0) }]);
    // 严格去重：同一会话同板块去重，按有效时长落账
    if (v.validSeconds > 0) recordStrict(v.sid, section, v.validSeconds);
  }
  return ok(c, { accepted: true, progress: v.progress });
});

/** 会话结束：标记失效，后续心跳拒绝（防止会话被复用刷量） */
usageRoute.post('/close', async (c) => {
  const b = await c.req.json<{ sid?: string }>().catch(() => ({} as any));
  const closed = closeSession(String(b.sid ?? ''));
  return ok(c, { closed });
});

/** 兼容旧客户端：无签名的板块汇总（会在 admin 标为 legacy） */
usageRoute.post('/report', async (c) => {
  const body = await c.req.json<{ rows?: { section: string; clicks: number; seconds: number }[] }>().catch(() => ({} as any));
  const rows = body.rows;
  if (!Array.isArray(rows) || rows.length > 200) return fail(c, 400, 'BAD_BODY', 'rows 非法');
  recordUsage(rows);
  return ok(c, { accepted: rows.length, legacy: true });
});
