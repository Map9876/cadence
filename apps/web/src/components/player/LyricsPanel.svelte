<script lang="ts">
  import { player } from '../../stores/player.svelte';

  let { full = false }: { full?: boolean } = $props();

  interface Line { t: number; text: string }
  let raw = $state('');
  let tlyric = $state('');
  let loading = $state(false);
  let error = $state('');
  let boxEl = $state<HTMLElement | null>(null);
  let lastIdx = -1;
  let userScrolledAt = 0;
  // 首次定位必须瞬间完成：从顶部 smooth 滑到当前句会让用户以为歌词没同步
  let instantOnce = true;

  function parseLrc(text: string): Line[] {
    const out: Line[] = [];
    for (const line of text.split(String.fromCharCode(10))) {
      const m = /^\[(\d+):(\d+)(?:[.:](\d+))?\](.*)$/.exec(line.trim());
      if (!m) continue;
      const t = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number('0.' + m[3]) : 0);
      const s = (m[4] ?? '').trim();
      if (s) out.push({ t, text: s });
    }
    return out.sort((a, b) => a.t - b.t);
  }

  const lines = $derived(parseLrc(raw));
  const activeIdx = $derived.by(() => {
    const pos = player.position;
    let lo = 0, hi = lines.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid]!.t <= pos + 0.15) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  });

  // 只在「换行」时聚焦一次；句内绝不跟随（用户可能正在看别的句子）
  $effect(() => {
    const idx = activeIdx;
    const count = lines.length; // 歌词异步到达时重跑，保证首帧也能定位
    if (idx < 0 || idx === lastIdx || !count) return;
    const instant = instantOnce;
    if (!instant && Date.now() - userScrolledAt < 3000) return;
    const box = boxEl;
    if (!box) return;
    const el = box.querySelectorAll('li')[idx] as HTMLElement | undefined;
    // DOM 还没渲染出这一行时不要消耗 instantOnce，等下一次重试
    if (!el) return;
    lastIdx = idx;
    instantOnce = false;
    // 浮层刚挂载时 clientHeight 可能还是 0，所以每帧重新算目标位置，不用第一次的旧值
    const doScroll = (behavior: ScrollBehavior) => {
      const target = box.querySelectorAll('li')[idx] as HTMLElement | undefined;
      if (!target) return;
      const br = box.getBoundingClientRect();
      const er = target.getBoundingClientRect();
      const delta = er.top + er.height / 2 - (br.top + br.height / 2);
      scrollToLine(box, Math.max(0, box.scrollTop + delta), behavior);
    };
    doScroll(instant ? 'instant' : 'smooth');
    if (instant) {
      requestAnimationFrame(() => {
        doScroll('instant');
        requestAnimationFrame(() => doScroll('instant'));
      });
    }
  });

  // scrollTo 自己也会触发 scroll 事件；不区分的话会把程序化滚动当成用户手动看别的句子，
  // userScrolledAt 被刷新后下一次换行又被 3 秒保护挡掉，于是「永远不跟随」。
  let programmatic = false;
  function scrollToLine(box: HTMLElement, top: number, behavior: ScrollBehavior) {
    programmatic = true;
    box.scrollTo({ top, behavior });
    setTimeout(() => { programmatic = false; }, behavior === 'smooth' ? 450 : 120);
  }
  function onUserScroll() {
    if (!programmatic) userScrolledAt = Date.now();
  }

  /** 供全屏字幕页在浮层上弹/歌词到达后主动定位，避免依赖 effect 时序 */
  export function locateNow(instant = true) {
    const box = boxEl;
    const idx = activeIdx;
    if (!box || idx < 0) return;
    const el = box.querySelectorAll('li')[idx] as HTMLElement | undefined;
    if (!el) return;
    // 用视口矩形差定位，避免全屏模式上下不对称 padding 带来的偏移
    const br = box.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const delta = er.top + er.height / 2 - (br.top + br.height / 2);
    scrollToLine(box, Math.max(0, box.scrollTop + delta), instant ? 'instant' : 'smooth');
    lastIdx = idx;
    instantOnce = false;
  }

  $effect(() => {
    const id = player.current?.trackId;
    if (!id) return;
    loading = true; error = ''; raw = ''; tlyric = '';
    lastIdx = -1;
    instantOnce = true;
    fetch('/api/lyric/' + encodeURIComponent(id))
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) { error = j.code ?? '暂无歌词'; return; }
        raw = j.data.lrc ?? '';
        tlyric = j.data.tlyric ?? '';
        // 歌词异步到达后立刻钉到当前句；双帧覆盖浮层 transform 动画期间的布局
        if (full) {
          requestAnimationFrame(() => {
            locateNow(true);
            requestAnimationFrame(() => locateNow(true));
          });
          // gapShrink/stackIn 会改变前面行的位置，动画结束后再精确钉一次
          setTimeout(() => locateNow(true), 520);
        }
      })
      .catch(() => (error = '歌词加载失败'))
      .finally(() => (loading = false));
  });

  function seek(t: number) {
    if (player.audio && Number.isFinite(player.audio.duration)) player.audio.currentTime = t;
  }
</script>

<div class="panel" class:full bind:this={boxEl} onscroll={onUserScroll} role="presentation">
  {#if loading}
    <div class="muted center">歌词加载中…</div>
  {:else if !lines.length}
    <div class="muted center">{error || '暂无歌词'}</div>
  {:else}
    <ul>
      {#each lines as line, i (i)}
        <li class:active={i === activeIdx} style={full ? 'animation-delay:' + Math.min(i, 40) * 16 + 'ms' : ''}>
          <button onclick={() => seek(line.t)}>{line.text}</button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .panel {
    height: 100%; overflow: auto; padding: 8px 4px; overscroll-behavior: contain;
    scrollbar-width: none; -ms-overflow-style: none;
    mask-image: linear-gradient(180deg, transparent 0, #000 12%, #000 88%, transparent 100%);
  }
  .panel::-webkit-scrollbar { display: none; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  li { text-align: center; }
  li button {
    background: transparent; border: 0; color: var(--muted);
    font-size: 15px; line-height: 1.55; padding: 5px 10px;
    cursor: pointer; width: 100%; transition: color 0.15s;
  }
  li.active button { color: var(--text); font-weight: 600; font-size: 16px; }
  .center { text-align: center; padding: 24px 0; font-size: 13px; }

  /* 全屏字幕：行从下方依次上移，行距从 15px 收拢到 2px（向上堆叠） */
  .panel.full { height: 100%; padding: 8vh 10px 14vh; mask-image: none; -webkit-mask-image: none; }
  .panel.full ul { gap: 2px; animation: gapShrink 460ms cubic-bezier(0.22, 0.61, 0.36, 1) both; }
  .panel.full li { animation: stackIn 420ms cubic-bezier(0.22, 0.61, 0.36, 1) backwards; }
  .panel.full li button { font-size: 19px; line-height: 1.65; padding: 8px 12px; }
  .panel.full li.active button { font-size: 23px; font-weight: 650; color: var(--accent); }
  @keyframes stackIn { from { transform: translateY(22px); opacity: 0; } to { transform: none; opacity: 1; } }
  @keyframes gapShrink { from { gap: 15px; } to { gap: 2px; } }
  @media (prefers-reduced-motion: reduce) {
    .panel.full ul, .panel.full li { animation: none; }
  }
</style>
