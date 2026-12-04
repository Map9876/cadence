import type { TrackRef } from '@cadence/shared';

export interface TrackDto extends TrackRef {
  cover: string;
  fee: number;
  mvId?: number;
  albumId?: number;
  artistIds?: number[];
}

export function normalizeTrack(s: any): TrackDto {
  return {
    trackId: `ne:${s.id}`,
    origin: 'netease',
    title: s.name ?? '',
    artist: (s.ar ?? s.artists ?? []).map((a: any) => a.name).join(' / '),
    album: (s.al ?? s.album ?? {})?.name ?? '',
    durationMs: s.dt ?? s.duration ?? 0,
    cover: String((s.al ?? s.album ?? {})?.picUrl ?? '').replace(/^http:\/\//, 'https://'),
    fee: s.fee ?? 0,
    mvId: s.mv || undefined,
    albumId: (s.al ?? s.album ?? {})?.id,
    artistIds: (s.ar ?? s.artists ?? []).map((a: any) => a.id),
  };
}

export function trackRefOf(t: TrackDto): TrackRef {
  return { trackId: t.trackId, origin: t.origin, title: t.title, artist: t.artist, album: t.album, durationMs: t.durationMs };
}