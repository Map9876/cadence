import { downloadZip } from 'client-zip';
import StreamSaver from 'streamsaver';

export interface ZipEntry { name: string; url: string; bytes?: number | null }

export function zipSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && window.isSecureContext;
}

/**
 * 把多首曲目流式打包成**一个** zip 下载（不进内存、不弹 N 个文件）。
 * StreamSaver 的 mitm 自托管在 /mitm.html，避免依赖第三方域名。
 */
export async function zipDownload(
  entries: ZipEntry[],
  zipName: string,
  hooks: { onProgress?: (done: number, total: number, name: string) => void; signal?: AbortSignal } = {},
): Promise<void> {
  if (!zipSupported()) throw new Error('NO_SERVICE_WORKER');
  (StreamSaver as any).mitm = '/mitm.html';

  const fileStream = StreamSaver.createWriteStream(zipName);
  const total = entries.length;

  async function* files() {
    let done = 0;
    for (const e of entries) {
      if (hooks.signal?.aborted) break;
      try {
        const res = await fetch(e.url, { signal: hooks.signal });
        if (!res.ok || !res.body) continue;
        const size = Number(res.headers.get('content-length') ?? e.bytes ?? 0) || undefined;
        yield { name: e.name, input: res.body, size };
        done += 1;
        hooks.onProgress?.(done, total, e.name);
      } catch {
        // 单首失败不影响整包
      }
    }
  }

  const zip = downloadZip(files() as any);
  await zip.body!.pipeTo(fileStream as any);
}
