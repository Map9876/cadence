import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const PORT = Number(process.env.UNM_PORT ?? 9101);
const SECRET = process.env.UNM_SHARED_SECRET ?? 'change-me-local-only';
const EXPECT = process.env.UNM_VERSION_EXPECT ?? '0.29.0';
const TIMEOUT_MS = Number(process.env.UNM_TIMEOUT_MS ?? 8000);
const MAX_BODY = 1 << 20;
const CONCURRENCY = 4;
const QUEUE_MAX = 32;

let matchFn = null;
let unmVersion = 'unknown';

async function loadUnm() {
  try {
    const pkgUrl = new URL('./node_modules/@unblockneteasemusic/server/package.json', import.meta.url);
    unmVersion = JSON.parse(readFileSync(pkgUrl, 'utf8')).version;
    if (unmVersion !== EXPECT) console.warn(`[unm] version drift: installed=${unmVersion} expect=${EXPECT}`);
    const mod = await import('@unblockneteasemusic/server');
    matchFn = mod.match ?? mod.default ?? null;
    if (typeof matchFn !== 'function') throw new Error('match() not exported');
    console.log(`[unm] loaded @unblockneteasemusic/server@${unmVersion}`);
  } catch (e) {
    console.error('[unm] load failed:', e.message);
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

let active = 0; const waiting = [];
function acquire() {
  if (active < CONCURRENCY) { active++; return Promise.resolve(); }
  if (waiting.length >= QUEUE_MAX) return Promise.reject(Object.assign(new Error('busy'), { code: 'BUSY' }));
  return new Promise((resolve) => waiting.push(() => { active++; resolve(); }));
}
function release() { active--; const next = waiting.shift(); if (next) next(); }

const server = createServer(async (req, res) => {
  const json = (code, obj) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(obj)); };

  if (req.url === '/healthz') return json(200, { ok: true, version: unmVersion, ready: !!matchFn, active, queued: waiting.length });
  if (req.url !== '/match') return json(404, { ok: false, code: 'NOT_FOUND' });
  if (req.headers.authorization !== `Bearer ${SECRET}`) return json(401, { ok: false });
  if (!matchFn) return json(503, { ok: false, code: 'UNM_NOT_LOADED' });

  let body;
  try { body = await readJson(req); } catch (e) { return json(400, { ok: false, code: 'BAD_BODY', message: e.message }); }
  if (!body?.id) return json(400, { ok: false, code: 'MISSING_ID' });

  try { await acquire(); } catch { return json(429, { ok: false, code: 'BUSY' }); }

  const started = Date.now();
  try {
    // UNM 的 match() 依赖网易 detail 的形状：name / artists[] / album{id,name} / duration(ms)
    // 传错形状会以 `reject(undefined)` 静默失败（实测），所以在这里严格构造。
    const artists = String(body.meta?.artist ?? body.meta?.artists ?? '')
      .split(/[\/,&]/).map((s) => s.trim()).filter(Boolean)
      .map((name) => ({ id: 0, name }));
    const meta = {
      id: Number(body.id),
      name: String(body.meta?.title ?? body.meta?.name ?? ''),
      duration: Math.round(body.meta?.durationMs ?? 0),
      album: { id: 0, name: String(body.meta?.album ?? '') },
      artists: artists.length ? artists : [{ id: 0, name: '' }],
      br: Math.min(body.br ?? 320000, 999000),
    };
    const sources = Array.isArray(body.sources) && body.sources.length ? body.sources : ['kugou', 'bodian', 'migu'];
    const out = await Promise.race([
      matchFn(String(body.id), sources, meta),
      new Promise((r) => setTimeout(() => r({ code: 'TIMEOUT' }), TIMEOUT_MS)),
    ]);
    const elapsedMs = Date.now() - started;
    if (!out || !out.url) return json(200, { ok: false, code: out?.code ?? 'ALL_FAILED', elapsedMs, raw: out ?? null });
    return json(200, {
      ok: true,
      url: out.url,
      br: out.br ?? 0,
      size: out.size ?? 0,
      md5: out.md5 ?? '',
      source: out.source ?? 'unknown',
      // UNM 返回的 duration 已是毫秒（我们传进去的就是 ms），不要再乘 1000
      durationMs: Number(out.duration) || 0,
      elapsedMs,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : e === undefined ? 'MATCH_REJECTED_UNDEFINED' : String(e);
    console.error('[unm] match error:', msg);
    return json(200, { ok: false, code: 'UPSTREAM_5XX', message: msg, elapsedMs: Date.now() - started });
  } finally { release(); }
});

process.on('unhandledRejection', (e) => console.error('[unm] unhandledRejection:', e));
process.on('uncaughtException', (e) => console.error('[unm] uncaughtException:', e));

await loadUnm();
server.listen(PORT, '0.0.0.0', () => console.log(`[unm] listening on http://0.0.0.0:${PORT} version=${unmVersion}`));