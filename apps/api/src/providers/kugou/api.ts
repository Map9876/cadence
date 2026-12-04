import { createHash } from 'node:crypto';
import { getToken } from '../../lib/tokens.js';

const LITE_SALT = 'LnT6xpN3khm36zse0QzvmgTZ3waWdRSA';
const V5_KEY_SALT = '185672dd44712f60bb1736df5a377e82';
const APP_ID = '1014';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/132.0 Safari/537.36';

const md5 = (s: string) => createHash('md5').update(s, 'utf8').digest('hex');

/** md5(salt + 按字节序排序的 k=v 无分隔符拼接 + body + salt) */
export function signature(params: Record<string, string>, body = ''): string {
  const joined = Object.keys(params).sort().map((k) => k + '=' + params[k]).join('');
  return md5(LITE_SALT + joined + body + LITE_SALT);
}

export function v5Key(hash: string, userid: string, mid: string): string {
  return md5(hash + V5_KEY_SALT + APP_ID + mid + userid);
}

export function midFromDfid(dfid: string): string {
  const h = md5(dfid);
  return BigInt('0x' + h).toString();
}

export interface KgSong { hash: string; name: string; artist: string; album: string; durationMs: number; albumId?: string; cover?: string }

const toHttps = (u: string) => (u ? u.replace(/^http:\/\//, 'https://') : '');
const coverOfAlbum = (albumId?: string | number) => (albumId ? 'https://imge.kugou.com/stdmusic/240/' + albumId + '.jpg' : '');

export async function search(keyword: string, limit = 20): Promise<KgSong[]> {
  const url = 'http://mobilecdn.kugou.com/api/v3/search/song?keyword=' + encodeURIComponent(keyword)
    + '&page=1&pagesize=' + Math.min(limit, 50);
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  const j: any = await res.json().catch(() => null);
  const list: any[] = j?.data?.info ?? [];
  return list.map((x) => ({
    hash: x.hash,
    name: x.songname ?? '',
    artist: x.singername ?? '',
    album: x.album_name ?? '',
    durationMs: (x.duration ?? 0) * 1000,
    albumId: x.album_id ? String(x.album_id) : undefined,
    cover: coverOfAlbum(x.album_id),
  }));
}

export interface KgLyricCandidate { id: string; accesskey: string; song: string; singer: string; duration: number }

export async function lyricCandidates(hash: string): Promise<KgLyricCandidate[]> {
  const url = 'https://krcs.kugou.com/search?ver=1&man=yes&client=mobi&keyword=&duration=&hash=' + hash;
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  const j: any = await res.json().catch(() => null);
  return (j?.candidates ?? []).map((x: any) => ({
    id: String(x.id), accesskey: x.accesskey, song: x.song, singer: x.singer, duration: x.duration,
  }));
}

export async function downloadKrc(id: string, accesskey: string): Promise<Uint8Array | null> {
  const url = 'https://lyrics.kugou.com/download?ver=1&client=pc&id=' + encodeURIComponent(id)
    + '&accesskey=' + encodeURIComponent(accesskey) + '&fmt=krc&charset=utf8';
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  const j: any = await res.json().catch(() => null);
  if (!j?.content) return null;
  return new Uint8Array(Buffer.from(j.content, 'base64'));
}

/**
 * 取流：官方 wwwapi 需要登录态（token/userid）才会返回 play_url。
 * 未绑定 cookie 时明确返回 NO_RIGHTS，不做无效重试。
 */
export async function songUrl(hash: string): Promise<{ url?: string; code?: 'NO_RIGHTS' | 'UPSTREAM' }> {
  const tok = getToken('kugou');
  const mid = tok?.mid ?? midFromDfid('-');
  const params: Record<string, string> = {
    r: 'play/getdata', hash, dfid: tok?.dfid ?? '-', mid, platid: '4', appid: APP_ID, clientver: '2000',
  };
  if (tok?.token) params.token = tok.token;
  if (tok?.userid) params.userid = tok.userid;

  const qs = new URLSearchParams({ ...params, signature: signature(params) }).toString();
  const res = await fetch('https://wwwapi.kugou.com/yy/index.php?' + qs, { headers: { 'user-agent': UA } });
  const j: any = await res.json().catch(() => null);
  const url = j?.data?.play_url;
  if (url) return { url };
  if (j?.err_code === 30020 || j?.err_code === 20010) return { code: 'NO_RIGHTS' };
  return { code: 'UPSTREAM' };
}

export interface KgRankItem { hash: string; title: string; artist: string; durationMs: number; cover?: string }

/** 酷狗榜单（匿名可拉）：rank/list 拿榜名，rank/song 拿歌曲 */
export async function chart(rankid = 8888, limit = 20): Promise<KgRankItem[]> {
  const url = 'http://mobilecdn.kugou.com/api/v3/rank/song?rankid=' + rankid + '&page=1&pagesize=' + Math.min(limit, 50) + '&version=9108';
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  const j: any = await res.json().catch(() => null);
  const list: any[] = j?.data?.info ?? [];
  return list.map((x) => ({
    hash: x.hash,
    title: x.filename ? String(x.filename).replace(/^.* - /, '') : (x.songname ?? ''),
    artist: x.singername ?? (x.authors?.[0]?.author_name ?? ''),
    durationMs: (x.duration ?? 0) * 1000,
    cover: toHttps(x.album_sizable_cover?.replace?.('{size}', '240') || coverOfAlbum(x.album_id)),
  }));
}