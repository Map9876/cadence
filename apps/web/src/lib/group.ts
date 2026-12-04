export interface Groupable { title: string; artist: string; fee?: number; durationMs?: number }

const SUFFIX = [
  /\s*[\(\[（【]\s*(live|现场|现场版|演唱会)[^\)\]）】]*[\)\]）】]\s*$/i,
  /\s*[-–—]\s*(live|现场版?)\s*$/i,
  /\s*[\(\[（【]\s*(remix|混音|dj版)[^\)\]）】]*[\)\]）】]\s*$/i,
  /\s*[\(\[（【]\s*(伴奏|instrumental|off vocal)[^\)\]）】]*[\)\]）】]\s*$/i,
  /\s*[\(\[（【]\s*(纯音乐|钢琴版|吉他版|acoustic)[^\)\]）】]*[\)\]）】]\s*$/i,
  /\s*[\(\[（【]\s*(cover|翻自|翻唱)[^\)\]）】]*[\)\]）】]\s*$/i,
  /\s*[\(\[（【]\s*\d{4}[^\)\]）】]*[\)\]）】]\s*$/,
];

export function baseTitle(title: string): string {
  let t = title.trim();
  let changed = true;
  while (changed) {
    changed = false;
    for (const re of SUFFIX) {
      const next = t.replace(re, '').trim();
      if (next && next !== t) { t = next; changed = true; }
    }
  }
  return t;
}

export function versionTag(title: string): string | null {
  const m = /[\(\[（【]\s*([^\)\]）】]{1,12})[\)\]）】]\s*$/.exec(title.trim());
  if (!m) return null;
  const tag = m[1].trim();
  if (/live|现场|remix|混音|伴奏|纯音乐|cover|翻|acoustic|\d{4}/i.test(tag)) return tag;
  return null;
}

function isStudio(t: Groupable): boolean {
  return !/live|现场|remix|混音|伴奏|纯音乐|instrumental|acoustic/i.test(t.title);
}

export interface VersionGroup<T extends Groupable> { key: string; base: string; main: T; rest: T[] }

/** 分组键 = baseTitle + 首位艺人；组内录音室版优先、免费优先、时长接近中位数优先 */
export function groupVersions<T extends Groupable>(rows: T[], artistIdOf?: (t: T) => string): VersionGroup<T>[] {
  const map = new Map<string, T[]>();
  for (const t of rows) {
    const primary = (t.artist ?? '').split(/\s*[/&,、]\s*/)[0] ?? '';
    const key = baseTitle(t.title).toLowerCase() + '\u0000' + (artistIdOf ? artistIdOf(t) : primary.toLowerCase());
    const arr = map.get(key) ?? [];
    arr.push(t);
    map.set(key, arr);
  }
  return [...map.entries()].map(([key, arr]) => {
    const durations = arr.map((x) => x.durationMs ?? 0).sort((a, b) => a - b);
    const median = durations[Math.floor(durations.length / 2)] ?? 0;
    const score = (t: T) => (isStudio(t) ? 0 : 10) + (t.fee ? 1 : 0) + Math.min(3, Math.abs((t.durationMs ?? 0) - median) / 20000);
    const sorted = [...arr].sort((a, b) => score(a) - score(b));
    return { key, base: baseTitle(sorted[0].title), main: sorted[0], rest: sorted.slice(1) };
  });
}
