import type { Track } from '../lib/api';
import { didHeaders } from '../lib/did';

const FAV = 'cadence.favorites';
const HIS = 'cadence.recent';
const FAVPL = 'cadence.favPlaylists';
const RECPL = 'cadence.recentPlaylists';

function read(key: string): Track[] {
  try { return JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { return []; }
}
function write(key: string, list: Track[]) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* ignore */ }
}

export interface PlaylistLite { id: number | string; name: string; cover: string }

class LibraryStore {
  favorites = $state<Track[]>([]);
  history = $state<Track[]>([]);
  private ids = $state<Set<string>>(new Set());
  playlists = $state<PlaylistLite[]>([]);
  recentPlaylists = $state<PlaylistLite[]>([]);

  constructor() {
    this.favorites = read(FAV);
    this.history = read(HIS);
    this.ids = new Set(this.favorites.map((t) => t.trackId));
    try { this.playlists = JSON.parse(localStorage.getItem(FAVPL) ?? '[]'); } catch { this.playlists = []; }
    try { this.recentPlaylists = JSON.parse(localStorage.getItem(RECPL) ?? '[]'); } catch { this.recentPlaylists = []; }
  }

  isPlaylistFavorite(id: number | string): boolean {
    return this.playlists.some((p) => String(p.id) === String(id));
  }

  togglePlaylist(p: PlaylistLite) {
    const on = this.isPlaylistFavorite(p.id);
    const next = on ? this.playlists.filter((x) => String(x.id) !== String(p.id)) : [p, ...this.playlists];
    this.playlists = next;
    try { localStorage.setItem(FAVPL, JSON.stringify(next)); } catch { /* ignore */ }
    fetch('/api/library/playlists', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...didHeaders() },
      body: JSON.stringify({ playlist: p, action: on ? 'remove' : 'add' }),
    }).catch(() => {});
  }

  pushRecentPlaylist(p: PlaylistLite) {
    const next = [p, ...this.recentPlaylists.filter((x) => String(x.id) !== String(p.id))].slice(0, 30);
    this.recentPlaylists = next;
    try { localStorage.setItem(RECPL, JSON.stringify(next)); } catch { /* ignore */ }
    fetch('/api/library/playlists', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...didHeaders() },
      body: JSON.stringify({ playlist: p, action: 'recent' }),
    }).catch(() => {});
  }

  isFavorite(trackId: string): boolean { return this.ids.has(trackId); }

  toggleFavorite(t: Track) {
    const on = this.ids.has(t.trackId);
    const next = on ? this.favorites.filter((x) => x.trackId !== t.trackId) : [t, ...this.favorites];
    this.favorites = next;
    this.ids = new Set(next.map((x) => x.trackId));
    write(FAV, next);

    // 服务端双写：失败不阻塞本地
    fetch('/api/library/favorites', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...didHeaders() },
      body: JSON.stringify({ track: t, action: on ? 'remove' : 'add' }),
    }).catch((e) => console.warn('[library] favorite sync failed', e));
  }

  pushHistory(t: Track) {
    const next = [t, ...this.history.filter((x) => x.trackId !== t.trackId)].slice(0, 50);
    this.history = next;
    write(HIS, next);
    fetch('/api/library/history', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...didHeaders() },
      body: JSON.stringify({ track: t }),
    }).catch(() => {});
  }

  clear(kind: 'favorites' | 'history') {
    if (kind === 'favorites') { this.favorites = []; this.ids = new Set(); write(FAV, []); }
    else { this.history = []; write(HIS, []); }
  }
}

export const library = new LibraryStore();