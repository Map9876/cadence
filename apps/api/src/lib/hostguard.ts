const ALLOW_SUFFIX = [
  'music.126.net', 'music.163.com', '163.com', '126.net', 'vod.126.net',
  'bilivideo.com', 'bilivideo.cn', 'bilibili.com', 'hdslb.com',
  'kugou.com', 'kglink.com', 'qq.com', 'qqmusic.qq.com', 'y.qq.com',
  'kuwo.cn', 'migu.cn', 'bodian.wiki', 'googlevideo.com',
];

const PRIVATE_V4 = [
  /^10\./, /^127\./, /^169\.254\./, /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./, /^0\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

export function assertAllowedHost(raw: string, extra: string[] = []): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw new MediaUrlError('BAD_URL', '不是合法 URL'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new MediaUrlError('BAD_SCHEME', '仅允许 http/https');
  if (u.port && u.port !== '80' && u.port !== '443') throw new MediaUrlError('BAD_PORT', '仅允许 80/443');
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) throw new MediaUrlError('PRIVATE_HOST', '禁止内网主机');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) && PRIVATE_V4.some((re) => re.test(host))) throw new MediaUrlError('PRIVATE_HOST', '禁止私有地址');
  if (host.includes(':') && (host === '::1' || host.startsWith('fe80') || host.startsWith('fc') || host.startsWith('fd'))) {
    throw new MediaUrlError('PRIVATE_HOST', '禁止私有地址');
  }
  const allowed = [...ALLOW_SUFFIX, ...extra];
  if (!allowed.some((s) => host === s || host.endsWith('.' + s))) throw new MediaUrlError('HOST_NOT_ALLOWED', '域名不在白名单');
  return u;
}

export class MediaUrlError extends Error {
  constructor(public code: string, message: string) { super(message); }
}