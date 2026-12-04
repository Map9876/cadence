import { netease } from '../providers/netease/api.js';
import { cached } from '../lib/cache.js';

export interface CrossMapResult {
  neteaseId: number;
  confidence: number;
  ambiguous: boolean;
  titleSim: number;
  artistHit: boolean;
  durationDiffMs: number;
}

function bigrams(s: string): Set<string> {
  const t = s.toLowerCase().replace(/[\s\-_/()\[\]]+/g, '');
  const out = new Set<string>();
  for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
  if (t.length === 1) out.add(t);
  return out;
}

function similarity(a: string, b: string): number {
  const A = bigrams(a); const B = bigrams(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const g of A) if (B.has(g)) hit += 1;
  return (2 * hit) / (A.size + B.size);
}

function primaryArtist(a: string): string {
  return (a ?? '').split(/\s*[/&,、]\s*/)[0]?.toLowerCase().trim() ?? '';
}

export async function mapToNetease(input: { title: string; artist: string; album?: string; durationMs?: number }): Promise<CrossMapResult | null> {
  const key = 'crossmap:' + input.title.toLowerCase() + ':' + primaryArtist(input.artist);
  return cached(key, 30 * 24 * 3600_000, async () => {
    try {
      const q = [input.title, primaryArtist(input.artist)].filter(Boolean).join(' ');
      const res: any = await netease.cloudsearch(q, 1, 10, 0);
      const songs: any[] = res?.result?.songs ?? [];
      if (!songs.length) return null;

      const scored = songs.map((s) => {
        const titleSim = similarity(input.title, s.name ?? '');
        const artistName = (s.ar ?? []).map((x: any) => x.name).join(' ');
        const artistHit = primaryArtist(artistName).includes(primaryArtist(input.artist)) && !!primaryArtist(input.artist);
        const durationDiffMs = Math.abs((s.dt ?? 0) - (input.durationMs ?? 0));
        const durationScore = input.durationMs ? Math.max(0, 1 - durationDiffMs / 20000) : 0.5;
        const albumSim = input.album ? similarity(input.album, (s.al ?? {}).name ?? '') : 0.5;
        const confidence = 0.45 * titleSim + 0.25 * (artistHit ? 1 : 0) + 0.2 * durationScore + 0.1 * albumSim;
        return { id: s.id as number, titleSim, artistHit, durationDiffMs, confidence };
      }).sort((a, b) => b.confidence - a.confidence);

      const best = scored[0]!;
      const second = scored[1];
      const ambiguous = !!second && best.confidence - second.confidence < 0.03;

      if (best.confidence < 0.82) return null;
      const durOk = !input.durationMs || best.durationDiffMs <= 2000;
      if (!durOk && !ambiguous) return null;

      return {
        neteaseId: best.id,
        confidence: Math.round(best.confidence * 1000) / 1000,
        ambiguous,
        titleSim: Math.round(best.titleSim * 1000) / 1000,
        artistHit: best.artistHit,
        durationDiffMs: best.durationDiffMs,
      };
    } catch {
      return null;
    }
  }) as Promise<CrossMapResult | null>;
}
