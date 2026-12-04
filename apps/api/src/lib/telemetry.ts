import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const FILE = resolve(process.env.TELEMETRY_FILE ?? './data/unlock-events.jsonl');

export interface UnlockEvent {
  ts: number;
  traceId: string;
  trackId: string;
  origin: string;
  quality: string;
  strategy: string;
  provider?: string;
  ok: boolean;
  code?: string;
  ms: number;
  actualBr?: number | null;
  breakerOpen?: boolean;
}

let buffer: UnlockEvent[] = [];
let timer: NodeJS.Timeout | null = null;

function flush() {
  if (!buffer.length) return;
  const rows = buffer;
  buffer = [];
  try {
    mkdirSync(dirname(FILE), { recursive: true });
    appendFileSync(FILE, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  } catch (e) { console.error('[telemetry] flush failed', e); }
}

export function recordUnlock(e: UnlockEvent) {
  buffer.push(e);
  if (buffer.length >= 50) return flush();
  if (!timer) {
    timer = setTimeout(() => { timer = null; flush(); }, 2000);
    timer.unref?.();
  }
}

export interface UnlockStats {
  windowHours: number;
  total: number;
  okRate: number;
  byProvider: { provider: string; n: number; ok: number; avgMs: number; topCode: string }[];
  topCodes: { code: string; n: number }[];
}

/** 统计直接读 JSONL（离线可查，不引入数据库依赖） */
export function readStats(windowHours = 24): UnlockStats {
  flush();
  const since = Date.now() - windowHours * 3600_000;
  const rows: UnlockEvent[] = [];
  try {
    const text = readFileSync(FILE, 'utf8');
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try {
        const e = JSON.parse(line) as UnlockEvent;
        if (e.ts >= since) rows.push(e);
      } catch { /* 跳过坏行 */ }
    }
  } catch { /* 文件不存在 */ }

  const byProvider = new Map<string, { n: number; ok: number; ms: number; codes: Map<string, number> }>();
  for (const r of rows) {
    if (r.strategy !== 'unm') continue;
    const key = r.provider ?? 'unknown';
    const cur = byProvider.get(key) ?? { n: 0, ok: 0, ms: 0, codes: new Map() };
    cur.n += 1;
    if (r.ok) cur.ok += 1;
    cur.ms += r.ms ?? 0;
    if (r.code) cur.codes.set(r.code, (cur.codes.get(r.code) ?? 0) + 1);
    byProvider.set(key, cur);
  }

  const codes = new Map<string, number>();
  for (const r of rows) if (!r.ok && r.code) codes.set(r.code, (codes.get(r.code) ?? 0) + 1);

  const okCount = rows.filter((r) => r.ok).length;
  return {
    windowHours,
    total: rows.length,
    okRate: rows.length ? Math.round((okCount / rows.length) * 1000) / 1000 : 0,
    byProvider: [...byProvider.entries()].map(([provider, v]) => ({
      provider, n: v.n, ok: v.ok,
      avgMs: v.n ? Math.round(v.ms / v.n) : 0,
      topCode: [...v.codes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
    })).sort((a, b) => b.n - a.n),
    topCodes: [...codes.entries()].map(([code, n]) => ({ code, n })).sort((a, b) => b.n - a.n).slice(0, 10),
  };
}