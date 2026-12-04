import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const FILE = resolve(process.env.LIBRARY_DB ?? './data/library.json');

export interface LibraryRow { track: any; at: number }
export interface PlaylistRow { playlist: any; at: number }
export interface LibraryData {
  favorites: Record<string, LibraryRow[]>;
  history: Record<string, LibraryRow[]>;
  favPlaylists?: Record<string, PlaylistRow[]>;
  recentPlaylists?: Record<string, PlaylistRow[]>;
}

function empty(): LibraryData { return { favorites: {}, history: {}, favPlaylists: {}, recentPlaylists: {} }; }

let cache: LibraryData | null = null;

function load(): LibraryData {
  if (cache) return cache;
  try {
    cache = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) as LibraryData : empty();
  } catch { cache = empty(); }
  return cache;
}

let flushTimer: NodeJS.Timeout | null = null;
function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    try {
      mkdirSync(dirname(FILE), { recursive: true });
      writeFileSync(FILE, JSON.stringify(cache ?? empty()));
    } catch (e) { console.error('[store] flush failed', e); }
  }, 300);
  flushTimer.unref?.();
}

export function getFavorites(did: string): LibraryRow[] { return load().favorites[did] ?? []; }
export function getHistory(did: string): LibraryRow[] { return load().history[did] ?? []; }

export function addFavorite(did: string, track: any): LibraryRow[] {
  const d = load();
  const list = (d.favorites[did] ?? []).filter((x) => x.track.trackId !== track.trackId);
  list.unshift({ track, at: Date.now() });
  d.favorites[did] = list.slice(0, 500);
  scheduleFlush();
  return d.favorites[did]!;
}

export function removeFavorite(did: string, trackId: string): LibraryRow[] {
  const d = load();
  d.favorites[did] = (d.favorites[did] ?? []).filter((x) => x.track.trackId !== trackId);
  scheduleFlush();
  return d.favorites[did]!;
}

export function getFavPlaylists(did: string): PlaylistRow[] { return load().favPlaylists?.[did] ?? []; }
export function getRecentPlaylists(did: string): PlaylistRow[] { return load().recentPlaylists?.[did] ?? []; }

export function togglePlaylist(did: string, playlist: any, action: 'add' | 'remove'): PlaylistRow[] {
  const d = load();
  const cur = (d.favPlaylists ??= {});
  const list = (cur[did] ?? []).filter((x) => String(x.playlist.id) !== String(playlist.id));
  if (action === 'add') list.unshift({ playlist, at: Date.now() });
  cur[did] = list.slice(0, 200);
  scheduleFlush();
  return cur[did]!;
}

export function pushRecentPlaylist(did: string, playlist: any): PlaylistRow[] {
  const d = load();
  const cur = (d.recentPlaylists ??= {});
  const list = (cur[did] ?? []).filter((x) => String(x.playlist.id) !== String(playlist.id));
  list.unshift({ playlist, at: Date.now() });
  cur[did] = list.slice(0, 100);
  scheduleFlush();
  return cur[did]!;
}

export function pushHistory(did: string, track: any): LibraryRow[] {
  const d = load();
  const list = (d.history[did] ?? []).filter((x) => x.track.trackId !== track.trackId);
  list.unshift({ track, at: Date.now() });
  d.history[did] = list.slice(0, 200);
  scheduleFlush();
  return d.history[did]!;
}