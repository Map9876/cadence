import { weapiEncrypt } from './crypto.js';

const WEB = 'https://music.163.com';
const EAPI_HOST = 'https://interface.music.163.com';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

export interface NeteaseCtx {
  cookie?: string;
}

function baseHeaders(cookie?: string): Record<string, string> {
  return {
    'user-agent': UA,
    referer: `${WEB}/`,
    origin: WEB,
    'content-type': 'application/x-www-form-urlencoded',
    ...(cookie ? { cookie } : {}),
  };
}

/** weapi 通用请求：POST /weapi/<path>，body 为 params + encSecKey */
export async function weapi<T = any>(
  path: string,
  payload: Record<string, unknown> = {},
  ctx: NeteaseCtx = {},
  timeoutMs = 9000,
): Promise<T> {
  const form = weapiEncrypt({
    ...payload,
    csrf_token: '',
  });
  const body = new URLSearchParams({ params: form.params, encSecKey: form.encSecKey });
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(`${WEB}/weapi/${path.replace(/^\//, '')}`, {
      method: 'POST',
      headers: baseHeaders(ctx.cookie),
      body,
      signal: ac.signal,
    });
    const text = await res.text();
    try { return JSON.parse(text) as T; } catch {
      throw new Error(`weapi ${path} 非 JSON 响应 (${res.status}): ${text.slice(0, 120)}`);
    }
  } finally { clearTimeout(timer); }
}

/** eapi 通用请求（客户端协议），返回体若加密会自动解密 */
export async function eapi<T = any>(
  path: string,
  payload: Record<string, unknown> = {},
  ctx: NeteaseCtx = {},
  timeoutMs = 9000,
): Promise<T> {
  const { eapiEncrypt, eapiDecrypt } = await import('./crypto.js');
  const header: Record<string, unknown> = { osver: '16', deviceId: 'cadence', os: 'android', appver: '9.5.61', requestId: crypto.randomUUID(), ...payload };
  const form = eapiEncrypt(path, { ...header, header: JSON.stringify(header) });
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(`${EAPI_HOST}${path}`, {
      method: 'POST',
      headers: { ...baseHeaders(ctx.cookie), 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ params: form.params }),
      signal: ac.signal,
    });
    const text = await res.text();
    try { return JSON.parse(text) as T; } catch { return (eapiDecrypt(text) ?? {}) as T; }
  } finally { clearTimeout(timer); }
}


/** 公开 GET 接口（/api/*），不需要签名 */
export async function pubGet<T = any>(path: string, params: Record<string, string | number> = {}, ctx: NeteaseCtx = {}, timeoutMs = 9000): Promise<T> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const url = `${WEB}${path}${qs.size ? '?' + qs.toString() : ''}`;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, referer: `${WEB}/`, ...(ctx.cookie ? { cookie: ctx.cookie } : {}) }, signal: ac.signal });
    const text = await res.text();
    try { return JSON.parse(text) as T; } catch { throw new Error(`GET ${path} 非 JSON (${res.status})`); }
  } finally { clearTimeout(timer); }
}

/**
 * 网易风控码 -460/-462 是 IP 级瞬时限流。
 * 策略：全局 cooldown 闸门 + 指数退避（3 次）；命中限流时先静默等待，避免把整个站打成 502。
 */
let pauseUntil = 0;

async function riskGate(): Promise<void> {
  const wait = pauseUntil - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, Math.min(wait, 5000)));
}

async function retryOnRisk<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  let out: any;
  for (let i = 0; i < tries; i++) {
    await riskGate();
    out = await fn();
    const code = out?.code;
    if (code !== -462 && code !== -460) return out as T;
    pauseUntil = Date.now() + 2500 * (i + 1) + Math.random() * 800;
    await new Promise((r) => setTimeout(r, 700 * (i + 1) + Math.random() * 400));
  }
  return out as T;
}

export function riskState() {
  return { paused: Date.now() < pauseUntil, pauseUntil };
}

export const netease = {
  search: (keyword: string, limit = 30, offset = 0, ctx: NeteaseCtx = {}) =>
    weapi('/cloudsearch/pc', { s: keyword, type: 1, limit, offset, total: true }, ctx),

  songDetail: (ids: number[], ctx: NeteaseCtx = {}) =>
    weapi('/v3/song/detail', { c: JSON.stringify(ids.map((id) => ({ id }))) }, ctx),

  songUrl: (ids: number[], level = 'exhigh', ctx: NeteaseCtx = {}) =>
    retryOnRisk(() => weapi('/song/enhance/player/url/v1', {
      ids: JSON.stringify(ids), level, encodeType: 'flac',
    }, ctx)),

  lyric: (id: number, ctx: NeteaseCtx = {}) =>
    weapi('/song/lyric', { id, lv: -1, kv: -1, tv: -1 }, ctx),

  toplist: (ctx: NeteaseCtx = {}) => weapi('/toplist', {}, ctx),

  playlistDetail: (id: number, ctx: NeteaseCtx = {}) =>
    retryOnRisk(() => weapi('/v6/playlist/detail', { id, n: 1000, s: 8 }, ctx)),

  artistSongs: (id: number, limit = 50, ctx: NeteaseCtx = {}) =>
    weapi('/v1/artist/songs', { id, offset: 0, limit, order: 'hot' }, ctx),

  albumDetail: (id: number, ctx: NeteaseCtx = {}) => weapi(`/v1/album/${id}`, {}, ctx),

  cloudsearch: (keyword: string, type: 1 | 10 | 100 | 1000 | 1004 = 1, limit = 30, offset = 0, ctx: NeteaseCtx = {}) =>
    retryOnRisk(() => weapi('/cloudsearch/pc', { s: keyword, type, limit, offset, total: true }, ctx)),

  lyricFull: (id: number, ctx: NeteaseCtx = {}) =>
    weapi('/song/lyric', { id, lv: -1, kv: -1, tv: -1 }, ctx),

  artistMvs: (id: number, limit = 12, offset = 0, ctx: NeteaseCtx = {}) =>
    weapi('/artist/mvs', { artistId: id, limit, offset, total: true }, ctx),

  // ---- MV ----
  mvAll: (q: { area?: string; type?: string; order?: string; limit?: number; offset?: number } = {}, ctx: NeteaseCtx = {}) =>
    // 关键：分类是「tags」JSON 字符串（地区/类型/排序），不是三个平铺参数
    pubGet('/api/mv/all', {
      tags: JSON.stringify({
        地区: q.area ?? '全部',
        类型: q.type ?? '全部',
        排序: q.order ?? '最热',
      }),
      limit: q.limit ?? 30,
      offset: q.offset ?? 0,
      total: 'true',
    }, ctx),
  mvFirst: (limit = 12, ctx: NeteaseCtx = {}) => pubGet('/api/mv/first', { limit }, ctx),
  mvExclusive: (limit = 6, ctx: NeteaseCtx = {}) => pubGet('/api/mv/exclusive/rcmd', { limit }, ctx),
  mvDetail: (id: number, ctx: NeteaseCtx = {}) => pubGet('/api/mv/detail', { id }, ctx),
  mvUrl: (id: number, r = 1080, ctx: NeteaseCtx = {}) => weapi('/song/enhance/play/mv/url', { id, r }, ctx),

  // ---- 首页聚合 ----
  newsong: (limit = 12, ctx: NeteaseCtx = {}) => pubGet('/api/personalized/newsong', { limit }, ctx),
  personalized: (limit = 12, ctx: NeteaseCtx = {}) => pubGet('/api/personalized/playlist', { limit }, ctx),
  albumNew: (limit = 12, area = 'ALL', ctx: NeteaseCtx = {}) => pubGet('/api/album/new', { area, limit }, ctx),
  toplist: (ctx: NeteaseCtx = {}) => pubGet('/api/toplist', {}, ctx),
  topListDetail: (id: number, ctx: NeteaseCtx = {}) => pubGet('/api/playlist/detail', { id }, ctx),

  // ---- 实体 ----
  artistDetail: (id: number, ctx: NeteaseCtx = {}) => pubGet(`/api/artist/${id}`, {}, ctx),
  artistTopSongs: (id: number, limit = 50, ctx: NeteaseCtx = {}) =>
    retryOnRisk(() => weapi('/v1/artist/songs', { id, offset: 0, limit, order: 'hot' }, ctx)),
  artistAlbums: (id: number, limit = 24, ctx: NeteaseCtx = {}) =>
    pubGet(`/api/artist/albums/${id}`, { limit }, ctx),
};