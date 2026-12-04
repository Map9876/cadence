import { downloadViaAnchor, ensurePermission, listNames, loadDirHandle, pickDirectory, probeWritable, supportsFsa, writeUrlToDir } from '../fs/usb';
import { withDuplicateSuffix } from '../fs/naming';
import { zipDownload, zipSupported } from './zipStream';

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'skipped';

export interface Job {
  key: string;
  filename: string;
  streamUrl: string;
  title: string;
  artist: string;
  bytes: number | null;
  received: number;
  status: JobStatus;
  error?: string;
  provider?: string;
}

const dirKey = 'cadence.dirName';

class DownloadManager {
  jobs = $state<Job[]>([]);
  dir = $state<FileSystemDirectoryHandle | null>(null);
  dirName = $state<string>('');
  running = $state(false);
  concurrency = $state(2);
  fallbackMode = $state(false);
  // 加入队列后的即时反馈：让用户知道可以继续添加，最后一次性合并下载
  notice = $state('');

  notify(msg: string) {
    this.notice = msg;
    setTimeout(() => { if (this.notice === msg) this.notice = ''; }, 2600);
  }

  get pending(): number { return this.jobs.filter((j) => j.status === 'queued').length; }
  get doneCount(): number { return this.jobs.filter((j) => j.status === 'done').length; }
  get totalBytes(): number { return this.jobs.reduce((s, j) => s + (j.bytes ?? 0), 0); }
  get canZip(): boolean { return !this.dir && zipSupported(); }

  async init() {
    const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    this.concurrency = isMobile ? 2 : 3;
    // 默认就是「下载到系统目录 + 合并 zip」：浏览器直写 U 盘目录在多数环境不可用，
    // 不再主动走 FSA 选目录流程，用户把下载好的文件拷到 U 盘即可。
    this.fallbackMode = true;
  }

  async choose() {
    let handle: FileSystemDirectoryHandle | null = null;
    try { handle = await pickDirectory(); } catch (e) {
      console.warn('[download] 选择目录失败', e);
      this.fallbackMode = true;
      return false;
    }
    if (!handle) { this.fallbackMode = true; return false; }
    const writable = await probeWritable(handle);
    if (!writable) {
      this.fallbackMode = true;
      this.dir = null;
      return false;
    }
    this.dir = handle;
    this.dirName = (handle as any).name ?? '';
    this.fallbackMode = false;
    try { localStorage.setItem(dirKey, this.dirName); } catch { /* ignore */ }
    return true;
  }

  addJobs(items: { filename: string; streamUrl: string; title: string; artist: string; bytes: number | null; provider?: string }[]) {
    const existing = new Set(this.jobs.map((j) => j.filename));
    for (const it of items) {
      const filename = withDuplicateSuffix(it.filename, existing);
      existing.add(filename);
      this.jobs = [...this.jobs, {
        key: filename + ':' + Date.now() + ':' + Math.random().toString(36).slice(2, 6),
        filename,
        streamUrl: it.streamUrl,
        title: it.title,
        artist: it.artist,
        bytes: it.bytes,
        received: 0,
        status: 'queued',
        provider: it.provider,
      }];
    }
    this.notify('已加入下载队列（' + this.jobs.length + '）· 可继续添加，最后合并下载');
  }

  private patch(key: string, change: Partial<Job>) {
    this.jobs = this.jobs.map((j) => (j.key === key ? { ...j, ...change } : j));
  }

  clearFinished() {
    this.jobs = this.jobs.filter((j) => j.status !== 'done' && j.status !== 'skipped');
  }

  retry(key: string) {
    this.jobs = this.jobs.map((j) => (j.key === key ? { ...j, status: 'queued', error: undefined, received: 0 } : j));
  }

  async start() {
    if (this.running) return;
    if (!this.dir && !this.fallbackMode) {
      try { await this.choose(); } catch { this.fallbackMode = true; }
    }
    this.running = true;

    // 没有可写目录时：优先把整批流式打包成**一个** zip（不再逐个弹窗）
    if (!this.dir && zipSupported()) {
      const pending = this.jobs.filter((j) => j.status === 'queued' || j.status === 'failed');
      if (pending.length) {
        const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        try {
          this.jobs = this.jobs.map((j) => (pending.includes(j) ? { ...j, status: 'running' } : j));
          await zipDownload(
            pending.map((j) => ({ name: j.filename, url: j.streamUrl, bytes: j.bytes })),
            'Cadence-' + ymd + '.zip',
            {
              onProgress: (done, total, name) => {
                this.jobs = this.jobs.map((j) =>
                  j.filename === name ? { ...j, status: 'done', received: j.bytes ?? 0 } : j,
                );
              },
            },
          );
          this.jobs = this.jobs.map((j) =>
            pending.some((p) => p.key === j.key) && j.status !== 'done' ? { ...j, status: 'done', received: j.bytes ?? 0 } : j,
          );
          this.running = false;
          return;
        } catch (e) {
          console.warn('[download] zip 打包失败，回退逐个下载', e);
          this.jobs = this.jobs.map((j) => (j.status === 'running' ? { ...j, status: 'queued' } : j));
        }
      }
    }

    const runOne = async (job: Job) => {
      if (!this.jobs.some((j) => j.key === job.key)) return;
      this.patch(job.key, { status: 'running' });

      try {
        if (this.dir) {
          const okPerm = await ensurePermission(this.dir);
          if (!okPerm) throw new Error('目录权限被拒绝');
          const { bytes } = await writeUrlToDir(this.dir, job.filename, job.streamUrl, (p) => {
            const cur = this.jobs.find((j) => j.key === job.key);
            this.patch(job.key, { received: p.received, bytes: p.total || cur?.bytes || null });
          });
          const expect = this.jobs.find((j) => j.key === job.key)?.bytes ?? 0;
          if (expect && Math.abs(bytes - expect) > 1024) throw new Error('字节数不符 ' + bytes + '/' + expect);
          this.patch(job.key, { status: 'done', received: bytes });
        } else {
          downloadViaAnchor(job.streamUrl, job.filename);
          this.patch(job.key, { status: 'skipped', error: '已交给浏览器下载（请手动移到 U 盘）' });
        }
      } catch (e) {
        this.patch(job.key, { status: 'failed', error: e instanceof Error ? e.message : '写入失败' });
      }
    };

    const queue = this.jobs.filter((j) => j.status === 'queued' || j.status === 'failed');
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length) {
        const job = queue[cursor++]!;
        if (job.status === 'failed') this.retry(job.key);
        await runOne(job);
      }
    };
    await Promise.all(Array.from({ length: Math.min(this.concurrency, Math.max(1, queue.length)) }, worker));
    this.running = false;
  }

  async existingNames(): Promise<Set<string>> {
    if (!this.dir) return new Set();
    return listNames(this.dir);
  }
}

export const downloads = new DownloadManager();