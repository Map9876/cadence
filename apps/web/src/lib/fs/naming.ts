export function sanitize(name: string): string {
  return (name || '')
    .normalize('NFC')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function withDuplicateSuffix(filename: string, existing: Set<string>): string {
  if (!existing.has(filename)) return filename;
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  const ext = dot > 0 ? filename.slice(dot) : '';
  let i = 2;
  let next = base + ' (' + i + ')' + ext;
  while (existing.has(next)) { i++; next = base + ' (' + i + ')' + ext; }
  return next;
}
