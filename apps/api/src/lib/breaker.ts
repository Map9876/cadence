type State = { fails: number[]; openUntil: number; probes: number; openMs: number };

const NON_TRIP: string[] = ['NO_RIGHTS', 'TRIAL_ONLY', 'BR_TOO_LOW', 'NO_MAPPING', 'NOT_FOUND'];
const WINDOW = 60_000;
const THRESHOLD = 5;
const BASE_OPEN = 60_000;
const MAX_OPEN = 10 * 60_000;

export class BreakerRegistry {
  private map = new Map<string, State>();

  private state(key: string): State {
    let s = this.map.get(key);
    if (!s) { s = { fails: [], openUntil: 0, probes: 0, openMs: BASE_OPEN }; this.map.set(key, s); }
    return s;
  }

  allow(key: string): boolean {
    const s = this.state(key);
    const now = Date.now();
    if (s.openUntil === 0) return true;
    if (now < s.openUntil) return false;
    // 半开：放 2 个探针
    return s.probes < 2;
  }

  record(key: string, ok: boolean, code?: string) {
    const s = this.state(key);
    const now = Date.now();

    if (ok) {
      if (s.openUntil > 0) {
        s.probes += 1;
        if (s.probes >= 2) { this.map.set(key, { fails: [], openUntil: 0, probes: 0, openMs: BASE_OPEN }); }
      } else {
        s.fails = [];
      }
      return;
    }

    if (code && NON_TRIP.includes(code)) return; // 曲目属性，不算服务故障

    s.fails = s.fails.filter((t) => now - t < WINDOW);
    s.fails.push(now);

    if (s.openUntil > 0) {
      // 半开探针失败 → 重新打开并加倍
      s.openUntil = now + Math.min(MAX_OPEN, s.openMs * 2);
      s.openMs = Math.min(MAX_OPEN, s.openMs * 2);
      s.probes = 0;
      return;
    }

    if (s.fails.length >= THRESHOLD) {
      s.openUntil = now + s.openMs;
      s.probes = 0;
    }
  }

  openKeys(): string[] {
    const now = Date.now();
    return [...this.map.entries()].filter(([, s]) => s.openUntil > now).map(([k]) => k);
  }
}

export const breakers = new BreakerRegistry();
