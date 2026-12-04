export interface PlanItem {
  trackId: string;
  ok?: boolean;
  code?: string;
  title?: string;
  artist?: string;
  filename?: string;
  streamUrl?: string;
  bytes?: number | null;
  provider?: string;
}

export async function planTracks(trackIds: string[], quality = 'exhigh'): Promise<{ ok: PlanItem[]; failed: PlanItem[] }> {
  const res = await fetch('/api/download/plan', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ trackIds, quality }),
  });
  const j = await res.json();
  if (!j.ok) throw new Error(j.code + ': ' + (j.message ?? '计划失败'));
  const items: PlanItem[] = j.data.items ?? [];
  return { ok: items.filter((x) => x.ok), failed: items.filter((x) => !x.ok) };
}

export async function planMv(id: number, r = 720) {
  const res = await fetch('/api/download/mv', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id, r }),
  });
  const j = await res.json();
  if (!j.ok) throw new Error(j.code + ': ' + (j.message ?? 'MV 下载失败'));
  return j.data as { filename: string; streamUrl: string; bytes: number | null; r: number };
}
