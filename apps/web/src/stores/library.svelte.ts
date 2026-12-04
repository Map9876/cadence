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
  private hydrated = false;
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

  /** 启动时从服务端个人库（SQLite）拉取，以服务端为准，避免换环境 / 清 localStorage 后数据丢失 */
  async hydrate() {
    if (this.hydrated) return;
    this.hydrated = true;
    try {
      const [fav, his, pls] = await Promise.all([
        fetch('/api/library/favorites', { headers: didHeaders() }).then((r) => r.json()).catch(() => null),
        fetch('/api/library/history', { headers: didHeaders() }).then((r) => r.json()).catch(() => null),
        fetch('/api/library/playlists', { headers: didHeaders() }).then((r) => r.json()).catch(() => null),
      ]);
      if (fav?.ok && Array.isArray(fav.data?.rows) && fav.data.rows.length) {
        const rows = fav.data.rows.map((r: any) => r.track).filter(Boolean);
        this.favorites = rows;
        this.ids = new Set(rows.map((t: Track) => t.trackId));
        write(FAV, rows);
      }
      if (his?.ok && Array.isArray(his.data?.rows) && his.data.rows.length) {
        const rows = his.data.rows.map((r: any) => r.track).filter(Boolean);
        this.history = rows;
        write(HIS, rows);
      }
      if (pls?.ok) {
        const favPl = pls.data?.favorites?.map((r: any) => r.playlist).filter(Boolean) ?? [];
        const recPl = pls.data?.recent?.map((r: any) => r.playlist).filter(Boolean) ?? [];
        if (favPl.length) { this.playlists = favPl; try { localStorage.setItem(FAVPL, JSON.stringify(favPl)); } catch {} }
        if (recPl.length) { this.recentPlaylists = recPl; try { localStorage.setItem(RECPL, JSON.stringify(recPl)); } catch {} }
      }
    } catch { /* 离线时用本机数据 */ }
  }

  clear(kind: 'favorites' | 'history') {
    if (kind === 'favorites') { this.favorites = []; this.ids = new Set(); write(FAV, []); }
    else { this.history = []; write(HIS, []); }
  }
}

export const library = new LibraryStore();