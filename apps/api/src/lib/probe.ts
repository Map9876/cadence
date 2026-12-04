import type { FailCode } from '@cadence/shared';

export interface ProbeInput {
  url: string;
  headers: Record<string, string>;
  claimedBr?: number;
  expectDurationMs: number;
  backupUrls?: string[];
}

export interface ProbeVerdict {
  ok: boolean;
  code?: FailCode;
  container?: 'mp3' | 'flac' | 'm4a' | 'ogg' | 'wav' | 'unknown';
  mime?: string;
  contentLength?: number;
  actualBr?: number;
  estimatedDurationMs?: number;
  headBytes?: number;
  httpStatus?: number;
  elapsedMs: number;
}

const AUDIO_MIME = /^(audio\/|video\/mp4|application\/octet-stream)/i;
const QUALITY_MIN: Record<string, number> = {
  standard: 96_000, exhigh: 240_000, lossless: 600_000, hires: 1_200_000, jymaster: 1_800_000,
};

const MP3_BR = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];

function sniff(buf: Uint8Array): ProbeVerdict['container'] {
  const b = buf;
  if (b.length < 12) return 'unknown';
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return 'mp3'; // ID3
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return 'mp3';        // frame sync
  if (b[0] === 0x66 && b[1] === 0x4c && b[2] === 0x61 && b[3] === 0x43) return 'flac';
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'm4a'; // ftyp
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return 'ogg';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return 'wav';
  return 'unknown';
}

/** 从 mp3 帧头读真实码率（跳过 ID3v2） */
function mp3Bitrate(buf: Uint8Array): number | undefined {
  let off = 0;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
    off = 10 + size;
  }
  for (let i = off; i < Math.min(buf.length - 4, off + 4096); i++) {
    if (buf[i] === 0xff && (buf[i + 1] & 0xe0) === 0xe0) {
      const idx = (buf[i + 2] >> 4) & 0x0f;
      const br = MP3_BR[idx];
      if (br) return br * 1000;
    }
  }
  return undefined;
}


function readU32(b: Uint8Array, o: number): number {
  return ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
}

/** 从 MP4 的 mvhd box 读时长（视频/ MV 用它，mp3 那套字节反推不适用） */
export function mp4DurationMs(buf: Uint8Array): number | undefined {
  for (let i = 0; i + 32 < buf.length; i++) {
    if (buf[i] === 0x6d && buf[i + 1] === 0x76 && buf[i + 2] === 0x68 && buf[i + 3] === 0x64) {
      const version = buf[i + 4];
      if (version === 0) {
        const timescale = readU32(buf, i + 16);
        const duration = readU32(buf, i + 20);
        if (timescale > 0 && duration > 0) return Math.round((duration / timescale) * 1000);
      } else {
        const timescale = readU32(buf, i + 24);
        const hi = readU32(buf, i + 28);
        const lo = readU32(buf, i + 32);
        const duration = hi * 2 ** 32 + lo;
        if (timescale > 0 && duration > 0) return Math.round((duration / timescale) * 1000);
      }
    }
  }
  return undefined;
}

export async function probeCandidate(input: ProbeInput, timeoutMs = 6000): Promise<ProbeVerdict> {
  const started = Date.now();
  const urls = [input.url, ...(input.backupUrls ?? [])].slice(0, 3);

  for (const url of urls) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    let status = 0;
    try {
      const res = await fetch(url, {
        headers: { ...input.headers, range: 'bytes=0-65535' },
        signal: ac.signal,
        redirect: 'follow',
      });
      status = res.status;
      if (status !== 200 && status !== 206) continue;

      const mime = res.headers.get('content-type') ?? '';
      const cr = res.headers.get('content-range');
      const cl = res.headers.get('content-length');
      const total = cr?.split('/')[1] ? Number(cr.split('/')[1]) : cl ? Number(cl) : undefined;
      const buf = new Uint8Array(await res.arrayBuffer());
      const container = sniff(buf);

      if (!AUDIO_MIME.test(mime) || container === 'unknown') {
        return { ok: false, code: 'NOT_AUDIO', mime, httpStatus: status, headBytes: buf.length, elapsedMs: Date.now() - started };
      }

      const actualBr = container === 'mp3' ? mp3Bitrate(buf) : undefined;
      // mp4/m4a：优先用 mvhd 里的真实时长；mp3：用码率反推
      const mp4Dur = container === 'm4a' ? mp4DurationMs(buf) : undefined;
      const effectiveBr = actualBr ?? input.claimedBr ?? 128_000;
      const estimated = mp4Dur ?? (total ? Math.round((total * 8 * 1000) / effectiveBr) : undefined);
      const expect = input.expectDurationMs || 0;

      if (total !== undefined && expect > 0) {
        if (expect >= 90_000 && estimated !== undefined && estimated >= 25_000 && estimated <= 60_000) {
          return { ok: false, code: 'TRIAL_ONLY', container, mime, contentLength: total, actualBr, estimatedDurationMs: estimated, httpStatus: status, elapsedMs: Date.now() - started };
        }
        const tolerance = Math.max(15_000, expect * 0.05);
        if (estimated !== undefined && Math.abs(estimated - expect) > tolerance) {
          return { ok: false, code: 'TRIAL_ONLY', container, mime, contentLength: total, actualBr, estimatedDurationMs: estimated, httpStatus: status, elapsedMs: Date.now() - started };
        }
      }

      return {
        ok: true,
        container, mime, contentLength: total, actualBr,
        estimatedDurationMs: estimated, headBytes: buf.length, httpStatus: status,
        elapsedMs: Date.now() - started,
      };
    } catch {
      /* 换下一个候选 */
    } finally { clearTimeout(timer); }
  }

  return { ok: false, code: 'UPSTREAM_5XX', elapsedMs: Date.now() - started, httpStatus: status };
}

export function qualityMinBr(level: string): number {
  return QUALITY_MIN[level] ?? 96_000;
}