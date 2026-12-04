import type { TrackRef, UnlockCandidate } from '@cadence/shared';

const ENDPOINT = process.env.UNM_ENDPOINT ?? 'http://127.0.0.1:9101';
const SECRET = process.env.UNM_SHARED_SECRET ?? 'change-me-local-only';
const DEFAULT_SOURCES = (process.env.UNM_SOURCES ?? 'kugou,bodian,migu').split(',').map((s) => s.trim()).filter(Boolean);

export interface UnmResult {
  ok: boolean;
  candidate?: UnlockCandidate;
  code?: string;
  ms: number;
  tried?: unknown;
}

export async function unmMatch(track: TrackRef, opts: { sources?: string[]; br?: number; timeoutMs?: number } = {}): Promise<UnmResult> {
  const started = Date.now();
  const neteaseId = Number(track.trackId.replace(/^ne:/, ''));
  if (!Number.isFinite(neteaseId)) return { ok: false, code: 'NO_MAPPING', ms: 0 };

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? 8500);
  try {
    const res = await fetch(`${ENDPOINT}/match`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${SECRET}` },
      body: JSON.stringify({
        id: String(neteaseId),
        br: opts.br ?? 320_000,
        sources: opts.sources ?? DEFAULT_SOURCES,
        meta: {
          title: track.title, artist: track.artist, album: track.album ?? '',
          durationMs: track.durationMs,
        },
      }),
      signal: ac.signal,
    });
    const j = await res.json().catch(() => null) as any;
    const ms = Date.now() - started;
    if (!j?.ok || !j.url) return { ok: false, code: j?.code ?? 'ALL_FAILED', ms, tried: j?.tried };

    return {
      ok: true,
      ms,
      candidate: {
        url: j.url,
        backupUrls: [],
        provider: (j.source ?? 'unknown') as any,
        strategy: 'unm',
        claimedBr: j.br ?? 0,
        size: j.size ?? 0,
        mime: '',
        headers: { referer: 'https://music.163.com/', 'user-agent': 'Mozilla/5.0' },
        expiresAt: Date.now() + 10 * 60_000,
      },
    };
  } catch (e) {
    return { ok: false, code: e instanceof Error && e.name === 'AbortError' ? 'TIMEOUT' : 'PROVIDER_DOWN', ms: Date.now() - started };
  } finally { clearTimeout(timer); }
}
