import { Hono } from 'hono';
import { netease } from '../providers/netease/api.js';
import { cached } from '../lib/cache.js';
import * as qq from '../providers/qq/api.js';
import * as kugou from '../providers/kugou/api.js';
import { decryptKrc } from '@cadence/shared';
import { fail, ok } from '../lib/http.js';

export const lyricRoute = new Hono();

lyricRoute.get('/:trackId', async (c) => {
  const raw = c.req.param('trackId');

  if (raw.startsWith('qq:')) {
    const mid = raw.slice(3);
    try {
      const lrc = await cached('lyric:qq:' + mid, 7 * 24 * 3600_000, () => qq.lyric(mid));
      return ok(c, { trackId: raw, lrc, tlyric: '', source: 'qq' }, 3600);
    } catch (e) {
      return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'qq lyric failed');
    }
  }

  if (raw.startsWith('kg:')) {
    const hash = raw.slice(3);
    try {
      const lrc = await cached('lyric:kg:' + hash, 7 * 24 * 3600_000, async () => {
        const cands = await kugou.lyricCandidates(hash);
        for (const cand of cands.slice(0, 3)) {
          const bytes = await kugou.downloadKrc(cand.id, cand.accesskey);
          if (!bytes) continue;
          try {
            const { lrc } = await decryptKrc(bytes);
            if (lrc) return lrc;
          } catch { /* 试下一个候选 */ }
        }
        return '';
      });
      return ok(c, { trackId: raw, lrc, tlyric: '', source: 'kugou' }, 3600);
    } catch (e) {
      return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'kugou lyric failed');
    }
  }

  // B站视频暂无可复用的 LRC 接口（字幕走 /x/player/v2 且多为 AI 字幕），返回空歌词，避免前端 400
  if (raw.startsWith('bili:')) {
    return ok(c, { trackId: raw, lrc: '', tlyric: '', source: 'bilibili' }, 3600);
  }

  const id = Number(raw.replace(/^ne:/, ''));
  if (!Number.isFinite(id)) return fail(c, 400, 'BAD_ID', '仅支持 ne:/qq:/kg:/bili: 前缀');

  try {
    const data: any = await cached('lyric:' + id, 7 * 24 * 3600_000, () => netease.lyricFull(id));
    if (data?.code !== 200 && !data?.lrc) return fail(c, 502, 'UPSTREAM', '歌词获取失败');
    return ok(c, {
      trackId: 'ne:' + id,
      lrc: data.lrc?.lyric ?? '',
      tlyric: data.tlyric?.lyric ?? '',
      romalrc: data.romalrc?.lyric ?? '',
      source: 'netease',
    }, 3600);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'lyric failed');
  }
});