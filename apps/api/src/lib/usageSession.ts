/**
 * 小站版 WBI：会话 + 动态密钥 + HMAC 签名 + 上下文校验。
 * 目标不是绝对防伪造（密钥下发到浏览器本身就可被读到），而是把伪造成本从
 * 「随便 curl 一下」提高到「必须维持一条自洽的会话链路」。
 *
 * 服务端签发 { sid, secret, exp }，secret 仅该会话有效；
 * 客户端用 Web Crypto HMAC-SHA256(secret, canonical(payload)) 签名；
 * 服务端校验：签名一致、sid 有效未过期、ts 单调递增且在窗口内、
 * progress 单调递增（seek 需显式声明）、两次心跳间隔 1..60s。
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const SECRET = process.env.USAGE_HMAC_SECRET ?? 'cadence-local-usage-secret-change-me';
const TTL_MS = 30 * 60_000;

interface Session { secret: string; createdAt: number; lastTs: number; progress: number; valid: boolean; lastBeat: number }
const sessions = new Map<string, Session>();

export function issueSession() {
  const sid = randomBytes(12).toString('base64url');
  const secret = randomBytes(16).toString('base64url');
  const now = Date.now();
  sessions.set(sid, { secret, createdAt: now, lastTs: 0, progress: 0, valid: true, lastBeat: now });
  // 定期清理过期会话
  for (const [k, v] of sessions) if (now - v.createdAt > TTL_MS) sessions.delete(k);
  return { sid, secret, exp: now + TTL_MS };
}

export function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

export type VerifyOk = { ok: true; sid: string; validSeconds: number; progress: number };
export type VerifyFail = { ok: false; code: string };

/** 校验一条上报；返回有效播放秒数（严格去重管道使用） */
export function verifyBeat(body: {
  sid?: string; ts?: number; sig?: string; seconds?: number; progress?: number;
  seek?: boolean; beats?: number;
}): VerifyOk | VerifyFail {
  const sid = String(body.sid ?? '');
  const s = sessions.get(sid);
  if (!s) return { ok: false, code: 'SESSION_UNKNOWN' };
  const now = Date.now();
  if (now - s.createdAt > TTL_MS) { sessions.delete(sid); return { ok: false, code: 'SESSION_EXPIRED' }; }
  if (!s.valid) return { ok: false, code: 'SESSION_INVALID' };

  const ts = Number(body.ts ?? 0);
  const seconds = Number(body.seconds ?? 0);
  const progress = Number(body.progress ?? 0);
  const seek = !!body.seek;
  if (!Number.isFinite(ts) || !Number.isFinite(seconds) || !Number.isFinite(progress)) return { ok: false, code: 'BAD_NUMBER' };
  if (Math.abs(now - ts) > 120_000) return { ok: false, code: 'TS_SKEW' };
  if (ts <= s.lastTs) return { ok: false, code: 'TS_NOT_MONOTONIC' };
  if (s.lastTs && ts - s.lastTs > 60_000) return { ok: false, code: 'BEAT_TOO_FAR' };
  if (seconds < 0 || seconds > 60) return { ok: false, code: 'SECONDS_OUT_OF_RANGE' };

  // 进度单调（允许显式 seek 重置）
  if (!seek && progress + 0.01 < s.progress) return { ok: false, code: 'PROGRESS_BACKWARD' };
  const delta = seek ? 0 : Math.max(0, progress - s.progress);
  if (delta > 60) return { ok: false, code: 'PROGRESS_JUMP' };
  // 上报秒数与进度推进应大致相符（容差 2s，兼容 timeupdate 节流）
  // seek / 切板块后的第一条心跳进度从 0 起，跳过此项校验
  if (!seek && Math.abs(delta - seconds) > 2) return { ok: false, code: 'PROGRESS_MISMATCH' };

  const canonical = `${sid}|${ts}|${seconds.toFixed(3)}|${progress.toFixed(3)}|${seek ? 1 : 0}`;
  const got = String(body.sig ?? '');
  if (!got || got.length !== 64) return { ok: false, code: 'BAD_SIG' };
  const want = sign(canonical, s.secret);
  const a = Buffer.from(got); const b = Buffer.from(want);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, code: 'SIG_MISMATCH' };

  s.lastTs = ts; s.progress = seek ? 0 : progress; s.lastBeat = now;
  // 有效播放门槛：单心跳 >= 1 秒，且会话累计时长计入严格管道
  const validSeconds = seconds >= 1 ? seconds : 0;
  return { ok: true, sid, validSeconds, progress: s.progress };
}

/** 会话结束时标记，严格管道会按累计有效时长落账 */
export function closeSession(sid: string): boolean {
  const s = sessions.get(sid);
  if (!s) return false;
  s.valid = false;
  return true;
}
