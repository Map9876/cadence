/**
 * 个人库存储：Node 内置 node:sqlite（DatabaseSync）。
 * 对外函数签名与 JSON 版完全一致，路由与前端无需改动。
 *
 * 表结构：rows(kind, did, item_id, payload, at, PRIMARY KEY(kind, did, item_id))
 * kind = favorite | history | fav_playlist | recent_playlist
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export interface LibraryRow { track: any; at: number }
export interface PlaylistRow { playlist: any; at: number }
export interface LibraryData {
  favorites: Record<string, LibraryRow[]>;
  history: Record<string, LibraryRow[]>;
  favPlaylists?: Record<string, PlaylistRow[]>;
  recentPlaylists?: Record<string, PlaylistRow[]>;
}

const DB_PATH = resolve(process.env.DB_PATH ?? process.env.LIBRARY_DB ?? './data/cadence.db');
const LEGACY = process.env.LEGACY_LIBRARY_JSON ?? './data/library.json';
const LIMITS: Record<string, number> = { favorite: 500, history: 200, fav_playlist: 200, recent_playlist: 100 };

mkdirSync(dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS rows (
    kind TEXT NOT NULL, did TEXT NOT NULL, item_id TEXT NOT NULL,
    payload TEXT NOT NULL, at INTEGER NOT NULL,
    PRIMARY KEY (kind, did, item_id)
  );
  CREATE INDEX IF NOT EXISTS idx_rows_kind_did_at ON rows(kind, did, at DESC);`);

const qGet = db.prepare('SELECT payload, at FROM rows WHERE kind = ? AND did = ? ORDER BY at DESC LIMIT ?');
const qPut = db.prepare(`INSERT INTO rows(kind, did, item_id, payload, at) VALUES(?, ?, ?, ?, ?)
  ON CONFLICT(kind, did, item_id) DO UPDATE SET payload=excluded.payload, at=excluded.at`);
const qDel = db.prepare('DELETE FROM rows WHERE kind = ? AND did = ? AND item_id = ?');
const qTrim = db.prepare(`DELETE FROM rows WHERE kind = ? AND did = ? AND item_id NOT IN
  (SELECT item_id FROM rows WHERE kind = ? AND did = ? ORDER BY at DESC LIMIT ?)`);

function keyOf(kind: string, kindObj: any): string {
  if (kind === 'favorite' || kind === 'history') return String(kindObj?.track?.trackId ?? kindObj?.trackId ?? '');
  return String(kindObj?.playlist?.id ?? kindObj?.id ?? '');
}

function read(kind: string, did: string): any[] {
  return (qGet.all(kind, did, LIMITS[kind] ?? 200) as any[]).map((r) => {
    try { const o = JSON.parse(r.payload); o.at = r.at; return o; } catch { return null; }
  }).filter(Boolean);
}

function get(kind: string, did: string, legacy: string): any[] {
  const rows = read(kind, did);
  if (rows.length || !existsSync(legacy)) return rows;
  // 一次性从旧 library.json 迁移该 did + kind（只在 SQLite 该分区为空时）
  try {
    const d = JSON.parse(readFileSync(legacy, 'utf8')) as LibraryData;
    const map: Record<string, any> = {
      favorite: d.favorites, history: d.history, fav_playlist: d.favPlaylists, recent_playlist: d.recentPlaylists,
    };
    const source: any[] = map[kind]?.[did] ?? [];
    for (const row of source) {
      const obj = kind === 'favorite' || kind === 'history' ? row.track : row.playlist;
      const id = keyOf(kind, obj);
      if (id) qPut.run(kind, did, id, JSON.stringify(obj), row.at || Date.now());
    }
    return read(kind, did);
  } catch { return []; }
}

function put(kind: string, did: string, obj: any) {
  const id = keyOf(kind, obj);
  if (!id) return;
  qPut.run(kind, did, id, JSON.stringify(obj), Date.now());
  qTrim.run(kind, did, kind, did, LIMITS[kind] ?? 200);
}
function del(kind: string, did: string, id: string) { qDel.run(kind, did, String(id)); }

const asTrackRows = (rows: any[]): LibraryRow[] => rows.map((x) => ({ track: x, at: x.at }));
const asPlaylistRows = (rows: any[]): PlaylistRow[] => rows.map((x) => ({ playlist: x, at: x.at }));

export function getFavorites(did: string): LibraryRow[] { return asTrackRows(get('favorite', did, LEGACY)); }
export function getHistory(did: string): LibraryRow[] { return asTrackRows(get('history', did, LEGACY)); }
export function getFavPlaylists(did: string): PlaylistRow[] { return asPlaylistRows(get('fav_playlist', did, LEGACY)); }
export function getRecentPlaylists(did: string): PlaylistRow[] { return asPlaylistRows(get('recent_playlist', did, LEGACY)); }

export function addFavorite(did: string, track: any): LibraryRow[] { put('favorite', did, track); return getFavorites(did); }
export function removeFavorite(did: string, trackId: string): LibraryRow[] { del('favorite', did, trackId); return getFavorites(did); }
export function togglePlaylist(did: string, playlist: any, action: 'add' | 'remove'): PlaylistRow[] {
  const id = String(playlist.id);
  if (action === 'add') put('fav_playlist', did, playlist); else del('fav_playlist', did, id);
  return getFavPlaylists(did);
}
export function pushRecentPlaylist(did: string, playlist: any): PlaylistRow[] { put('recent_playlist', did, playlist); return getRecentPlaylists(did); }
export function pushHistory(did: string, track: any): LibraryRow[] { put('history', did, track); return getHistory(did); }
