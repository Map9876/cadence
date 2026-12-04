const DB_NAME = 'cadence-fs';
const STORE = 'handles';
const KEY = 'download-dir';

export function supportsFsa(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window && window.isSecureContext;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveDirHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(handle, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadDirHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openDb();
    const handle = await new Promise<FileSystemDirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) ?? null);
      req.onerror = () => reject(req.error);
    });
    if (!handle) return null;
    const perm = await (handle as any).queryPermission({ mode: 'readwrite' });
    return perm === 'granted' ? handle : handle;
  } catch { return null; }
}

export async function ensurePermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  try {
    const perm = await (handle as any).queryPermission({ mode: 'readwrite' });
    if (perm === 'granted') return true;
    const req = await (handle as any).requestPermission({ mode: 'readwrite' });
    return req === 'granted';
  } catch { return false; }
}

export async function pickDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!supportsFsa()) return null;
  const handle = await (window as any).showDirectoryPicker({ mode: 'readwrite', id: 'cadence-downloads' });
  // 有些环境（隐私模式 / 特殊 WebView）IndexedDB 不可写，持久化失败不影响本次使用
  try { await saveDirHandle(handle); } catch (e) { console.warn('[usb] 目录句柄持久化失败', e); }
  return handle as FileSystemDirectoryHandle;
}

/** 写一个 1KB 探针验证目录真的可写（有的 SAF 目录能选不能写） */
export async function probeWritable(dir: FileSystemDirectoryHandle): Promise<boolean> {
  try {
    const file = await dir.getFileHandle('.cadence-write-test', { create: true });
    const w = await file.createWritable();
    await w.write(new Uint8Array(1024));
    await w.close();
    await dir.removeEntry('.cadence-write-test');
    return true;
  } catch { return false; }
}

export interface WriteProgress { received: number; total: number }

export async function writeUrlToDir(
  dir: FileSystemDirectoryHandle,
  filename: string,
  url: string,
  onProgress?: (p: WriteProgress) => void,
): Promise<{ bytes: number }> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
  const total = Number(res.headers.get('content-length') ?? 0);

  const fileHandle = await dir.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  const reader = res.body.getReader();
  let received = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      await writable.write(value);
      received += value.byteLength;
      onProgress?.({ received, total });
    }
    await writable.close();
  } catch (e) {
    try { await writable.abort(); } catch { /* ignore */ }
    try { await dir.removeEntry(filename); } catch { /* ignore */ }
    throw e;
  }
  return { bytes: received };
}

export async function listNames(dir: FileSystemDirectoryHandle): Promise<Set<string>> {
  const out = new Set<string>();
  try {
    for await (const [name] of (dir as any).entries()) out.add(name);
  } catch { /* 部分实现对 entries 支持不全 */ }
  return out;
}

/** 降级：a[download]，落到系统下载目录 */
export function downloadViaAnchor(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}