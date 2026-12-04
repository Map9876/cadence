import { Hono } from 'hono';
import type { QualityLevel } from '@cadence/shared';
import { resolveTrack } from '../unlock/resolver.js';
import { probeCandidate } from '../lib/probe.js';
import { mintTicket } from '../lib/ticket.js';
import { assertAllowedHost } from '../lib/hostguard.js';
import { fail, ok } from '../lib/http.js';
import { netease } from '../providers/netease/api.js';
import { normalizeTrack, trackRefOf } from '../providers/netease/normalize.js';
import * as qq from '../providers/qq/api.js';
import * as kugou from '../providers/kugou/api.js';
import * as bili from '../providers/bilibili/api.js';

export const playRoute = new Hono();

playRoute.post('/:trackId', async (c) => {
  const trackId = c.req.param('trackId');

  // ---- B站：view 取 cid → playurl 拿 dash.audio ----
  if (trackId.startsWith('bili:')) {
    const body = await c.req.json<{ quality?: QualityLevel; meta?: { title?: string; artist?: string; durationMs?: number } }>().catch(() => ({} as any));
    const meta = body.meta ?? {};
    const [, bvid, cidRaw] = trackId.split(':');
    if (!bvid) return fail(c, 400, 'BAD_ID', 'bili 轨道 id 需要 bvid');

    try {
      let cid = Number(cidRaw) || 0;
      let durationMs = meta.durationMs ?? 0;
      if (!cid || !durationMs) {
        const v = await bili.view(bvid);
        if (!v) return fail(c, 404, 'NOT_FOUND', 'B站视频不存在');
        cid = cid || v.cid;
        durationMs = durationMs || v.durationMs;
      }

      const { audios, durl } = await bili.playurl(bvid, cid);
      const pick = audios[0];
      const url = pick?.url ?? durl;
      if (!url) return fail(c, 502, 'NO_STREAM', 'B站没有可用音频流');

      const headers = { referer: 'https://www.bilibili.com/', 'user-agent': 'Mozilla/5.0' };
      const verdict = await probeCandidate({ url, headers, backupUrls: pick?.backup ?? [], claimedBr: Math.round((pick?.bandwidth ?? 0) / 1000), expectDurationMs: durationMs });
      if (!verdict.ok) return fail(c, 502, verdict.code ?? 'PROBE_FAILED', 'B站音源校验未通过');

      const ticket = mintTicket({
        url, kind: 'audio', headers, backupUrls: pick?.backup ?? [], expectDurationMs: durationMs,
        unlock: { strategy: 'official', provider: 'bilibili', claimedQuality: 'exhigh', actualBr: verdict.actualBr },
      });

      return ok(c, {
        track: { trackId, origin: 'bilibili', title: meta.title ?? '', artist: meta.artist ?? '', album: '', durationMs, cover: '', fee: 0 },
        ticket: ticket.id, streamUrl: '/api/media/stream/' + ticket.id, expiresAt: ticket.expiresAt,
        unlock: { strategy: 'official', provider: 'bilibili', claimedBr: Math.round((pick?.bandwidth ?? 0) / 1000), actualBr: verdict.actualBr ?? null, container: verdict.container, estimatedDurationMs: verdict.estimatedDurationMs ?? null, bytes: verdict.contentLength ?? null },
        attempts: [{ strategy: 'official', provider: 'bilibili', ok: true, ms: verdict.elapsedMs }],
        elapsedMs: verdict.elapsedMs,
      });
    } catch (e) {
      return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'bilibili 取流失败');
    }
  }

  // ---- QQ / 酷狗：直接用各自官方接口取流（不经过 UNM）----
  if (trackId.startsWith('qq:') || trackId.startsWith('kg:')) {
    const body = await c.req.json<{ quality?: QualityLevel; meta?: { title?: string; artist?: string; durationMs?: number; mediaMid?: string } }>().catch(() => ({} as any));
    const meta = body.meta ?? {};
    const isQq = trackId.startsWith('qq:');
    const id = trackId.slice(3);

    let r: { url?: string; code?: string };
    try {
      r = isQq ? await qq.songUrl(id, meta.mediaMid, '320') : await kugou.songUrl(id);
    } catch (e) {
      return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : '取流失败');
    }

    if (!r.url) {
      const hint = isQq ? '需要绑定 QQ 账号（设置页输入 uin + qqmusic_key）' : '需要绑定酷狗账号（设置页输入 token/userid）';
      return fail(c, 502, r.code === 'NO_RIGHTS' ? 'NO_RIGHTS' : 'UPSTREAM', hint, { source: isQq ? 'qq' : 'kugou' });
    }

    const headers: Record<string, string> = isQq
      ? { referer: 'https://y.qq.com/', 'user-agent': 'Mozilla/5.0' }
      : { referer: 'https://www.kugou.com/', 'user-agent': 'Mozilla/5.0' };

    try { assertAllowedHost(r.url, ['qqmusic.qq.com', 'stream.qqmusic.qq.com', 'kugou.com', 'kgmusic.cn']); } catch (e) {
      return fail(c, 502, 'HOST_NOT_ALLOWED', e instanceof Error ? e.message : 'domain blocked');
    }

    const verdict = await probeCandidate({ url: r.url, headers, claimedBr: 320000, expectDurationMs: meta.durationMs ?? 0 });
    if (!verdict.ok) return fail(c, 502, verdict.code ?? 'PROBE_FAILED', '音源校验未通过');

    const ticket = mintTicket({
      url: r.url, kind: 'audio', headers,
      expectDurationMs: meta.durationMs ?? 0,
      unlock: { strategy: 'official', provider: isQq ? 'qq' : 'kugou', claimedQuality: 'exhigh', actualBr: verdict.actualBr },
    });

    return ok(c, {
      track: { trackId, origin: isQq ? 'qq' : 'kugou', title: meta.title ?? '', artist: meta.artist ?? '', album: '', durationMs: meta.durationMs ?? 0, cover: '', fee: 0 },
      ticket: ticket.id,
      streamUrl: '/api/media/stream/' + ticket.id,
      expiresAt: ticket.expiresAt,
      unlock: { strategy: 'official', provider: isQq ? 'qq' : 'kugou', claimedBr: 320000, actualBr: verdict.actualBr ?? null, container: verdict.container, estimatedDurationMs: verdict.estimatedDurationMs ?? null, bytes: verdict.contentLength ?? null },
      attempts: [{ strategy: 'official', provider: isQq ? 'qq' : 'kugou', ok: true, ms: verdict.elapsedMs }],
      elapsedMs: verdict.elapsedMs,
    });
  }
  const body = await c.req.json<{ quality?: QualityLevel; allowRelay?: boolean; excludeProviders?: string[] }>().catch(() => ({} as any));
  const level: QualityLevel = body.quality ?? 'exhigh';

  const id = Number(trackId.replace(/^ne:/, ''));
  if (!Number.isFinite(id)) return fail(c, 400, 'BAD_TRACK_ID', '仅支持 ne:<id>');

  // 元数据（探针需要真实时长）
  let track;
  try {
    const d = await netease.songDetail([id]);
    const s = d?.songs?.[0];
    if (!s) return fail(c, 404, 'TRACK_NOT_FOUND', '曲目不存在');
    track = normalizeTrack(s);
  } catch (e) {
    return fail(c, 502, 'UPSTREAM', e instanceof Error ? e.message : 'detail failed');
  }

  const resolved = await resolveTrack(trackRefOf(track), {
    quality: level,
    allowRelay: body.allowRelay ?? false,
    excludeProviders: body.excludeProviders ?? [],
  });

  if (!resolved.ok || !resolved.candidate) {
    return fail(c, 502, resolved.failCode ?? 'UNLOCK_FAILED', '未找到可用音源', {
      attempts: resolved.attempts, elapsedMs: resolved.elapsedMs,
    });
  }

  try { assertAllowedHost(resolved.candidate.url); } catch (e) {
    return fail(c, 502, 'HOST_NOT_ALLOWED', e instanceof Error ? e.message : 'host blocked', { attempts: resolved.attempts });
  }

  const verdict = await probeCandidate({
    url: resolved.candidate.url,
    headers: resolved.candidate.headers,
    claimedBr: resolved.candidate.claimedBr,
    expectDurationMs: track.durationMs,
  });

  if (!verdict.ok) {
    return fail(c, 502, verdict.code ?? 'PROBE_FAILED', '音源校验未通过', { verdict, attempts: resolved.attempts });
  }

  const ticket = mintTicket({
    url: resolved.candidate.url,
    kind: 'audio',
    headers: resolved.candidate.headers,
    expectDurationMs: track.durationMs,
    unlock: {
      strategy: resolved.candidate.strategy,
      provider: resolved.candidate.provider,
      claimedQuality: resolved.candidate.claimedQuality ?? level,
      actualBr: verdict.actualBr ?? resolved.candidate.claimedBr,
    },
  });

  return ok(c, {
    track,
    ticket: ticket.id,
    streamUrl: `/api/media/stream/${ticket.id}`,
    expiresAt: ticket.expiresAt,
    unlock: {
      strategy: resolved.candidate.strategy,
      provider: resolved.candidate.provider,
      claimedBr: resolved.candidate.claimedBr,
      actualBr: verdict.actualBr ?? null,
      container: verdict.container,
      estimatedDurationMs: verdict.estimatedDurationMs ?? null,
      bytes: verdict.contentLength ?? null,
    },
    attempts: resolved.attempts,
    elapsedMs: resolved.elapsedMs,
  });
});