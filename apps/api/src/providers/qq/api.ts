import { getToken } from '../../lib/tokens.js';
import { zzcSign } from './sign.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/132.0 Safari/537.36';
const GUID = '1429839143';

export interface QqSong { mid: string; name: string; artist: string; album: string; durationMs: number; mediaMid?: string }

/** 搜索：musicu 的 DoSearchForQQMusicDesktop（匿名可用，client_search_cp 已失效） */
export async function search(keyword: string, limit = 20): Promise<QqSong[]> {
  const payload = {
    comm: { ct: 19, cv: 1859, uin: '0' },
    req: {
      method: 'DoSearchForQQMusicDesktop',
      module: 'music.search.SearchCgiService',
      // 注意：musicu 的 query 需要 percent-encoded（实测传中文原文会返回空列表）
      param: { num_per_page: Math.min(limit, 50), page_num: 1, query: encodeURIComponent(keyword), search_type: 0 },
    },
  };
  const res = await fetch('https://u.y.qq.com/cgi-bin/musicu.fcg', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': UA, referer: 'https://y.qq.com/' },
    body: JSON.stringify(payload),
  });
  const j: any = await res.json().catch(() => null);
  const list: any[] = j?.req?.data?.body?.song?.list ?? [];

  if (!list.length) {
    // 兜底：smartbox 联想（返回 song/album/singer 的 itemlist）
    try {
      const sb = await fetch('https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?key=' + encodeURIComponent(keyword) + '&format=json', {
        headers: { 'user-agent': UA, referer: 'https://y.qq.com/' },
      });
      const sj: any = await sb.json().catch(() => null);
      const items: any[] = sj?.data?.song?.itemlist ?? [];
      return items.map((x) => ({
        mid: x.mid, name: x.name ?? '', artist: x.singer ?? '', album: '',
        durationMs: 0, mediaMid: x.mid,
      })).filter((x) => x.mid);
    } catch { return []; }
  }

  return list.map((s) => ({
    mid: s.mid ?? s.songmid,
    name: s.name ?? s.title ?? '',
    artist: (s.singer ?? []).map((x: any) => x.name).join(' / '),
    album: s.album?.name ?? '',
    durationMs: (s.interval ?? 0) * 1000,
    mediaMid: s.file?.media_mid ?? s.media_mid ?? s.mid,
  })).filter((x) => x.mid);
}

/** 歌词：fcg_query_lyric_new（base64 LRC，不需要 3DES） */
export async function lyric(mid: string): Promise<string> {
  const url = 'https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=' + encodeURIComponent(mid)
    + '&format=json&nobase64=0&g_tk=5381&loginUin=0&hostUin=0&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq.json&needNewCode=0';
  const res = await fetch(url, { headers: { 'user-agent': UA, referer: 'https://y.qq.com/portal/player.html' } });
  const text = await res.text();
  const jsonText = text.replace(/^[^(]*\(/, '').replace(/\);?\s*$/, '');
  let j: any = null;
  try { j = JSON.parse(jsonText); } catch { j = null; }
  const b64 = j?.lyric;
  if (!b64) return '';
  try { return Buffer.from(b64, 'base64').toString('utf8'); } catch { return ''; }
}

const FILE_TYPE: Record<string, { prefix: string; suffix: string }> = {
  '128': { prefix: 'M500', suffix: '.mp3' },
  '320': { prefix: 'M800', suffix: '.mp3' },
  flac: { prefix: 'F000', suffix: '.flac' },
  m4a: { prefix: 'C400', suffix: '.m4a' },
};

/**
 * 取流：musicu.fcg 的 vkey.GetVkeyServer/CgiGetVkey。
 * 付费曲目必须带用户自己的 uin + qqmusic_key，否则 purl 全空 → NO_RIGHTS。
 */
export async function songUrl(mid: string, mediaMid: string | undefined, quality: '128' | '320' | 'flac' = '320'): Promise<{ url?: string; code?: 'NO_RIGHTS' | 'UPSTREAM' }> {
  const tok = getToken('qq');
  const uin = tok?.uin ?? '0';
  const key = tok?.qqmusic_key ?? '';
  if (!key) return { code: 'NO_RIGHTS' };

  const ft = FILE_TYPE[quality] ?? FILE_TYPE['320']!;
  const filename = ft.prefix + mid + (mediaMid || mid) + ft.suffix;
  const payload = {
    req_0: {
      module: 'vkey.GetVkeyServer',
      method: 'CgiGetVkey',
      param: { guid: GUID, songmid: [mid], songtype: [0], uin, loginflag: 1, platform: '20', filename: [filename] },
    },
    comm: { uin, format: 'json', ct: 24, cv: 0 },
  };
  const body = JSON.stringify(payload);
  const qs = 'data=' + encodeURIComponent(body) + '&sign=' + zzcSign(body) + '&format=json&platform=yqq.json';

  const res = await fetch('https://u.y.qq.com/cgi-bin/musicu.fcg?' + qs, {
    headers: { 'user-agent': UA, referer: 'https://y.qq.com/', cookie: 'uin=' + uin + '; qqmusic_key=' + key },
  });
  const j: any = await res.json().catch(() => null);
  const info = j?.req_0?.data?.midurlinfo?.[0];
  const url = info?.purl;
  if (url) {
    const sip: string[] = (j?.req_0?.data?.sip ?? []).filter((x: string) => typeof x === 'string' && x && !x.startsWith('http://ws'));
    const host = sip[0] ?? 'https://dl.stream.qqmusic.qq.com/';
    return { url: host.replace(/\/$/, '') + '/' + url };
  }
  return { code: 'NO_RIGHTS' };
}