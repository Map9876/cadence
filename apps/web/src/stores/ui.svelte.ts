class UiStore {
  nowPlaying = $state(false);
  locked = $state(false);
  toast = $state('');
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    try { this.locked = localStorage.getItem('cadence.lock') === '1'; } catch { /* ignore */ }
  }

  openNowPlaying() { this.nowPlaying = true; }
  closeNowPlaying() { this.nowPlaying = false; }
  toggleNowPlaying() { this.nowPlaying = !this.nowPlaying; }

  setLocked(v: boolean) {
    this.locked = v;
    try { localStorage.setItem('cadence.lock', v ? '1' : '0'); } catch { /* ignore */ }
    this.showToast(v ? '已锁定，只有播放条可操作' : '已解锁');
  }

  showToast(msg: string) {
    this.toast = msg;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.toast = ''; this.timer = null; }, 2000);
  }
}

export const ui = new UiStore();
