import type { FailCode, QualityLevel, TrackRef, UnlockAttempt, UnlockCandidate } from '@cadence/shared';
import { netease } from '../providers/netease/api.js';
import { unmMatch } from './strategies/unm.js';
import { mapToNetease } from './crossmap.js';
import { breakers } from '../lib/breaker.js';
import { recordUnlock } from '../lib/telemetry.js';
import { randomUUID } from 'node:crypto';

export interface ResolveResult {
  ok: boolean;
  candidate?: UnlockCandidate;
  attempts: UnlockAttempt[];
  failCode?: FailCode;
  elapsedMs: number;
  traceId: string;
  mappedFrom?: { trackId: string; neteaseId: number; confidence: number };
}

export interface ResolveOptions {
  quality?: QualityLevel;
  allowRelay?: boolean;
  excludeProviders?: string[];
  budgetMs?: number;
  cookie?: string;
}

const MIN_LAYER_MS = 1200;

function neteaseIdOf(trackId: string): number | null {
  const n = Number(trackId.replace(/^ne:/, ''));
  return Number.isFinite(n) ? n : null;
}

async function officialStrategy(id: number, level: QualityLevel, cookie?: string) {
  const started = Date.now();
  try {
    const res: any = await netease.songUrl([id], level, { cookie });
    const item = res?.data?.[0];
    const ms = Date.now() - started;
    if (!item) return { code: 'NOT_FOUND' as FailCode, ms };
    if (!item.url) return { code: 'NO_RIGHTS' as FailCode, ms };
    if (item.freeTrialInfo) return { code: 'TRIAL_ONLY' as FailCode, ms };
    return {
      ms,
      candidate: {
        url: item.url,
        backupUrls: [],
        provider: 'netease',
        strategy: 'official',
        claimedQuality: level,
        claimedBr: item.br ?? 0,
        size: item.size ?? 0,
        mime: item.type ? 'audio/' + item.type : '',
        headers: { referer: 'https://music.163.com/', 'user-agent': 'Mozilla/5.0' },
        expiresAt: Date.now() + 10 * 60_000,
      } as UnlockCandidate,
    };
  } catch {
    return { code: 'UPSTREAM_5XX' as FailCode, ms: Date.now() - started };
  }
}

export async function resolveTrack(track: TrackRef, opts: ResolveOptions = {}): Promise<ResolveResult> {
  const started = Date.now();
  const traceId = randomUUID();
  const budget = opts.budgetMs ?? 9000;
  const level = opts.quality ?? 'exhigh';
  const attempts: UnlockAttempt[] = [];
  const exclude = new Set(opts.excludeProviders ?? []);
  let lastCode: FailCode = 'PROVIDER_DOWN';
  let mappedFrom: ResolveResult['mappedFrom'];
  const remain = () => budget - (Date.now() - started);

  let id = neteaseIdOf(track.trackId);
  if (id === null) {
    const mapped = await mapToNetease({ title: track.title, artist: track.artist, album: track.album, durationMs: track.durationMs });
    if (!mapped) {
      const ms = Date.now() - started;
      attempts.push({ strategy: 'official', ok: false, code: 'NO_MAPPING', ms });
      recordUnlock({ ts: Date.now(), traceId, trackId: track.trackId, origin: track.origin, quality: level, strategy: 'official', ok: false, code: 'NO_MAPPING', ms });
      return { ok: false, attempts, failCode: 'NO_MAPPING', elapsedMs: ms, traceId };
    }
    id = mapped.neteaseId;
    mappedFrom = { trackId: track.trackId, neteaseId: id, confidence: mapped.confidence };
  }

  const log = (a: UnlockAttempt) => {
    attempts.push(a);
    recordUnlock({
      ts: Date.now(), traceId, trackId: track.trackId, origin: track.origin,
      quality: level, strategy: a.strategy, provider: a.provider,
      ok: a.ok, code: a.code, ms: a.ms,
    });
  };

  if (remain() > MIN_LAYER_MS) {
    if (!breakers.allow('official:netease')) {
      log({ strategy: 'official', provider: 'netease', ok: false, code: 'BREAKER_OPEN', ms: 0 });
    } else {
      const r = await officialStrategy(id, level, opts.cookie);
      breakers.record('official:netease', !!r.candidate, r.code);
      log({ strategy: 'official', provider: 'netease', ok: !!r.candidate, code: r.code, ms: r.ms });
      if (r.candidate) return { ok: true, candidate: r.candidate, attempts, elapsedMs: Date.now() - started, traceId, mappedFrom };
      lastCode = (r.code as FailCode) ?? lastCode;
    }
  }

  if (remain() > MIN_LAYER_MS) {
    const sources = (process.env.UNM_SOURCES ?? 'kugou,bodian,migu')
      .split(',').map((s) => s.trim())
      .filter((s) => s && !exclude.has(s) && breakers.allow('unm:' + s));

    if (!sources.length) {
      log({ strategy: 'unm', ok: false, code: 'BREAKER_OPEN', ms: 0 });
      lastCode = 'BREAKER_OPEN';
    } else {
      const r = await unmMatch(track, { sources, br: 320_000, timeoutMs: Math.max(MIN_LAYER_MS, remain() - 300) });
      const provider = r.candidate?.provider;
      if (provider) breakers.record('unm:' + provider, r.ok, r.code as FailCode | undefined);
      breakers.record('unm', r.ok, r.code as FailCode | undefined);
      log({ strategy: 'unm', provider, ok: r.ok, code: r.code as FailCode, ms: r.ms });
      if (r.ok && r.candidate) return { ok: true, candidate: r.candidate, attempts, elapsedMs: Date.now() - started, traceId, mappedFrom };
      lastCode = (r.code as FailCode) ?? lastCode;
    }
  }

  return { ok: false, attempts, failCode: lastCode, elapsedMs: Date.now() - started, traceId, mappedFrom };
}
