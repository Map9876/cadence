import { Hono } from 'hono';
import { netease } from '../providers/netease/api.js';
import { normalizeTrack } from '../providers/netease/normalize.js';
import { resolveTrack } from '../unlock/resolver.js';
import { probeCandidate } from '../lib/probe.js';
import { mintTicket } from '../lib/ticket.js';
import { assertAllowedHost } from '../lib/hostguard.js';
import { fail, ok } from '../lib/http.js';

export const downloadRoute = new Hono();

const DOWNLOAD_TTL = 30 * 60_000;
const MAX_BATCH = 50;

function safeName(artist: string, title: string, ext: string): string {
  const raw = `${artist ? artist + ' - ' : ''}${title}`;
  const clean = raw
    .normalize('NFC')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return `${clean || 'track'}.${ext}`;
}

const EXT: Record<string, string> = { mp3: 'mp3', flac: 'flac', m4a: 'm4a', ogg: 'ogg', wav: 'wav', unknown: 'audio' };

async function planOne(trackId: string, quality: any) {
  const id = Number(String(trackId).replace(/^ne:/, ''));
  if (!Number.isFinite(id)) return { trackId, code: 'BAD_ID' };

  const d: any = await netease.songDetail([id]);
  const s = d?.songs?.[0];
  if (!s) return { trackId, code: 'NOT_FOUND' };
  const track = normalizeTrack(s);

  const resolved = await resolveTrack(
    { trackId: track.trackId, origin: 'netease', title: track.title, artist: track.artist, album: track.album, durationMs: track.durationMs },
    { quality, budgetMs: 12_000 },
  );
  if (!resolved.ok || !resolved.candidate) {
    return { trackId, code: resolved.failCode ?? 'UNLOCK_FAILED', title: track.title, artist: track.artist };
  }

  try { assertAllowedHost(resolved.candidate.url); } catch { return { trackId, code: 'HOST_NOT_ALLOWED' }; }

  const verdict = await probeCandidate({
    url: resolved.candidate.url,
    headers: resolved.candidate.headers,
    claimedBr: resolved.candidate.claimedBr,
    expectDurationMs: track.durationMs,
  }, 10_000);
  if (!verdict.ok) {
    return { trackId, code: verdict.code ?? 'PROBE_FAILED', title: track.title, artist: track.artist };
  }

  const ticket = mintTicket({
    url: resolved.candidate.url,
    kind: 'audio',
    headers: resolved.candidate.headers,
    expectDurationMs: track.durationMs,
    ttlMs: DOWNLOAD_TTL,
    unlock: {
      strategy: resolved.candidate.strategy,
      provider: resolved.candidate.provider,
      claimedQuality: resolved.candidate.claimedQuality ?? quality,
      actualBr: verdict.actualBr ?? resolved.candidate.claimedBr,
    },
  });

  const ext = EXT[verdict.container ?? 'unknown'] ?? 'audio';
  return {
    trackId,
    ok: true as const,
    title: track.title,
    artist: track.artist,
    filename: safeName(track.artist, track.title, ext),
    ticket: ticket.id,
    streamUrl: '/api/media/stream/' + ticket.id,
    bytes: verdict.contentLength ?? null,
    durationMs: verdict.estimatedDurationMs ?? track.durationMs,
    actualBr: verdict.actualBr ?? null,
    container: verdict.container,
    provider: resolved.candidate.provider,
    strategy: resolved.candidate.strategy,
    expiresAt: ticket.expiresAt,
  };
}

downloadRoute.post('/plan', async (c) => {
  const body = await c.req.json<{ tracks?: { trackId: string }[]; trackIds?: string[]; quality?: string }>().catch(() => ({} as any));
  const ids: string[] = body.trackIds ?? (body.tracks ?? []).map((t) => t.trackId).filter(Boolean);
  if (!ids.length) return fail(c, 400, 'EMPTY', '没有要下载的曲目');
  if (ids.length > MAX_BATCH) return fail(c, 400, 'TOO_MANY', `单批最多 ${MAX_BATCH} 首`);

  const quality = body.quality ?? 'exhigh';
  const items: any[] = [];
  const CONCURRENCY = 2;
  let cursor = 0;

  async function worker() {
    while (cursor < ids.length) {
      const i = cursor++;
      const id = ids[i]!;
      try {
        items[i] = await planOne(id, quality);
      } catch (e) {
        items[i] = { trackId: id, code: e instanceof Error ? e.message : 'PLAN_FAILED' };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, ids.length) }, worker));

  const okCount = items.filter((x) => x?.ok).length;
  return ok(c, { total: ids.length, ok: okCount, failed: ids.length - okCount, items });
});

downloadRoute.post('/mv', async (c) => {
  const body = await c.req.json<{ id?: number; r?: number }>().catch(() => ({} as any));
  const id = Number(body.id);
  if (!Number.isFinite(id)) return fail(c, 400, 'BAD_ID', '缺少 MV id');

  for (const r of [body.r ?? 720, 480, 240]) {
    try {
      const u: any = await netease.mvUrl(id, r!);
      const item = u?.data?.[0] ?? u?.data;
      const url: string | undefined = item?.url;
      if (!url) continue;
      assertAllowedHost(url, ['126.net']);
      const d: any = await netease.mvDetail(id).catch(() => null);
      const durationMs = d?.data?.duration ?? 0;
      const verdict = await probeCandidate({ url, headers: { referer: 'https://music.163.com/', 'user-agent': 'Mozilla/5.0' }, claimedBr: item.br ?? 0, expectDurationMs: durationMs }, 10_000);
      if (!verdict.ok) continue;
      const ticket = mintTicket({ url, kind: 'video', headers: { referer: 'https://music.163.com/', 'user-agent': 'Mozilla/5.0' }, expectDurationMs: durationMs, ttlMs: DOWNLOAD_TTL });
      return ok(c, {
        id, r, ticket: ticket.id,
        streamUrl: '/api/media/stream/' + ticket.id,
        filename: safeName(d?.data?.artistName ?? '', d?.data?.name ?? 'mv', 'mp4'),
        bytes: verdict.contentLength ?? null,
        expiresAt: ticket.expiresAt,
      });
    } catch { /* 试下一档 */ }
  }
  return fail(c, 502, 'MV_UNAVAILABLE', '没有可用的 MV 清晰度');
});
