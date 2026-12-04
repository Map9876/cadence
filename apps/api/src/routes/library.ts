import { Hono } from 'hono';
import { didOf } from '../lib/did.js';
import { addFavorite, getFavorites, getFavPlaylists, getHistory, getRecentPlaylists, pushHistory, pushRecentPlaylist, removeFavorite, togglePlaylist } from '../lib/store.js';
import { fail, ok } from '../lib/http.js';

export const libraryRoute = new Hono();

libraryRoute.get('/favorites', (c) => {
  const did = didOf(c);
  return ok(c, { did, rows: getFavorites(did) });
});

libraryRoute.post('/favorites', async (c) => {
  const did = didOf(c);
  const body = await c.req.json<{ track?: any; action?: 'add' | 'remove' }>().catch(() => ({} as any));
  if (!body.track?.trackId) return fail(c, 400, 'MISSING_TRACK', '缺少 track');
  const rows = body.action === 'remove' ? removeFavorite(did, body.track.trackId) : addFavorite(did, body.track);
  return ok(c, { did, rows });
});

libraryRoute.get('/playlists', (c) => {
  const did = didOf(c);
  return ok(c, { did, favorites: getFavPlaylists(did), recent: getRecentPlaylists(did) });
});

libraryRoute.post('/playlists', async (c) => {
  const did = didOf(c);
  const body = await c.req.json<{ playlist?: any; action?: 'add' | 'remove' | 'recent' }>().catch(() => ({} as any));
  if (!body.playlist?.id) return fail(c, 400, 'MISSING_PLAYLIST', '缺少 playlist');
  const action = body.action ?? 'add';
  if (action === 'recent') {
    pushRecentPlaylist(did, body.playlist);
    return ok(c, { did, recent: getRecentPlaylists(did) });
  }
  const favorites = togglePlaylist(did, body.playlist, action);
  return ok(c, { did, favorites });
});

libraryRoute.get('/history', (c) => {
  const did = didOf(c);
  return ok(c, { did, rows: getHistory(did) });
});

libraryRoute.post('/history', async (c) => {
  const did = didOf(c);
  const body = await c.req.json<{ track?: any }>().catch(() => ({} as any));
  if (!body.track?.trackId) return fail(c, 400, 'MISSING_TRACK', '缺少 track');
  return ok(c, { did, rows: pushHistory(did, body.track) });
});