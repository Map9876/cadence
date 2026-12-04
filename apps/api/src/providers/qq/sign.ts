import { createHash } from 'node:crypto';

/** 逐字移植自 QQMusicApi/qqmusic_api/algorithms/sign.py */
const PART_1_INDEXES = [23, 14, 6, 36, 16, 7, 19];
const PART_2_INDEXES = [16, 1, 32, 12, 19, 27, 8, 5];
const SCRAMBLE_VALUES = [89, 39, 179, 150, 218, 82, 58, 252, 177, 52, 186, 123, 120, 64, 242, 133, 143, 161, 121, 179];

export function zzcSign(payload: string | Uint8Array): string {
  const buf = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : Buffer.from(payload);
  const hashHex = createHash('sha1').update(buf).digest('hex').toUpperCase();

  let part1 = '';
  for (const i of PART_1_INDEXES) part1 += hashHex[i] ?? '';
  let part2 = '';
  for (const i of PART_2_INDEXES) part2 += hashHex[i] ?? '';

  const part3 = Buffer.alloc(20);
  for (let i = 0; i < SCRAMBLE_VALUES.length; i++) {
    const byte = parseInt(hashHex.slice(i * 2, i * 2 + 2), 16);
    part3[i] = SCRAMBLE_VALUES[i]! ^ byte;
  }

  const b64 = part3.toString('base64').replace(/[\\/+=]/g, '');
  return ('zzc' + part1 + b64 + part2).toLowerCase();
}
