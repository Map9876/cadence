const KRC_KEY = new Uint8Array([0x40, 0x47, 0x61, 0x77, 0x5e, 0x32, 0x74, 0x47, 0x51, 0x36, 0x31, 0x2d, 0xce, 0xd2, 0x6e, 0x69]);

export interface KrcLine { startMs: number; durationMs: number; text: string }

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate');
  const stream = new Blob([data]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** 酷狗 KRC：magic 'krc1' → 16 字节 XOR → zlib inflate → [start,dur]文本 */
export async function decryptKrc(buf: Uint8Array): Promise<{ lrc: string; lines: KrcLine[] }> {
  const magic = String.fromCharCode(buf[0], buf[1], buf[2], buf[3]);
  if (magic !== 'krc1') throw new Error('not a krc file');
  const body = buf.subarray(4);
  const xored = new Uint8Array(body.length);
  for (let i = 0; i < body.length; i++) xored[i] = body[i] ^ KRC_KEY[i % KRC_KEY.length];
  const plain = new TextDecoder('utf-8').decode(await inflate(xored));

  const lines: KrcLine[] = [];
  for (const raw of plain.split(String.fromCharCode(10))) {
    const m = /^\[(\d+),(\d+)\](.*)$/.exec(raw.trim());
    if (!m) continue;
    const text = m[3].replace(/<\d+,\d+,\d+>/g, '').replace(/<\d+,\d+>/g, '').trim();
    if (!text) continue;
    lines.push({ startMs: Number(m[1]), durationMs: Number(m[2]), text });
  }

  const lrc = lines
    .map((l) => {
      const total = Math.floor(l.startMs / 1000);
      const mm = String(Math.floor(total / 60)).padStart(2, '0');
      const ss = String(total % 60).padStart(2, '0');
      const cs = String(Math.floor((l.startMs % 1000) / 10)).padStart(2, '0');
      return '[' + mm + ':' + ss + '.' + cs + ']' + l.text;
    })
    .join(String.fromCharCode(10));

  return { lrc, lines };
}
