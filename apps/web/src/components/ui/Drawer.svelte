<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    open = $bindable(false),
    onclose,
    children,
    label = '',
    enabled = true,
    threshold = 120,
    maxWidth = 520,
    sheetHeight = 'auto',
    snapFull = false,          // 上滑吸附成全屏（歌词用）
    tier = $bindable<'default' | 'full'>('default'),
    scrollSelector = '',
    lockable = false,
    locked = $bindable(false),
  }: {
    open?: boolean;
    onclose?: () => void;
    children: Snippet;
    label?: string;
    enabled?: boolean;
    threshold?: number;
    maxWidth?: number;
    sheetHeight?: string;
    snapFull?: boolean;
    tier?: 'default' | 'full';
    scrollSelector?: string;
    lockable?: boolean;
    locked?: boolean;
  } = $props();

  let dy = $state(0);
  let dragging = $state(false);
  let closing = $state(false);
  let visible = $state(false);
  let startY = 0;
  let startT = 0;
  let scrollEl: HTMLElement | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;
  let sheetEl = $state<HTMLElement | null>(null);
  let backdropEl = $state<HTMLElement | null>(null);
  let pending = false;
  let dragH = $state<number | null>(null);
  let vh = $state(typeof window !== 'undefined' ? window.innerHeight : 800);

  const canDrag = $derived(enabled && !locked);

  function baseH(): number {
    return sheetHeight.endsWith('vh') ? (parseFloat(sheetHeight) / 100) * vh : vh * 0.88;
  }

  /** 从当前位移平滑滑出：先取当前 translateY 作为起点，避免“跳一下再消失” */
  function animateOut(fromDy: number) {
    if (closing) return;
    closing = true;
    const sheet = sheetEl;
    const back = backdropEl;
    if (sheet) {
      sheet.style.transition = 'none';
      sheet.style.transform = 'translateY(' + fromDy + 'px)';
      void sheet.offsetHeight;
      const anim = sheet.animate(
        [{ transform: 'translateY(' + fromDy + 'px)' }, { transform: 'translateY(100%)' }],
        { duration: 260, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' },
      );
      anim.onfinish = () => { /* 由下面定时器卸载 */ };
    }
    if (back) {
      back.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease', fill: 'forwards' });
    }
    if (closeTimer) clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      visible = false;
      open = false;
      onclose?.();
      closing = false;
      dy = 0;
      dragH = null;
      tier = 'default';
      closeTimer = null;
    }, 260);
  }

  function close() { animateOut(dy); }

  $effect(() => {
    if (open) { visible = true; closing = false; tier = 'default'; dragH = null; }
    return () => { if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; } };
  });

  $effect(() => {
    const onResize = () => { vh = window.innerHeight; };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  });

  function applyDelta(delta: number, ev?: Event) {
    if (snapFull) {
      const base = baseH();
      if (tier === 'default') {
        if (delta > 8) { dragging = true; dy = delta; dragH = null; (ev as any)?.preventDefault?.(); }
        else if (delta < -8) { dragging = true; dragH = Math.min(vh, base - delta); (ev as any)?.preventDefault?.(); }
      } else if (delta > 8) {
        dragging = true; dragH = Math.max(base, vh - delta); (ev as any)?.preventDefault?.();
      }
      return;
    }
    if (delta > 8) { dragging = true; dy = delta; (ev as any)?.preventDefault?.(); }
  }

  function finishDrag() {
    const wasDragging = dragging;
    const h = dragH;
    const dist = dy;
    dragging = false;
    dragH = null;
    if (!wasDragging) return;

    const velocity = Math.abs((h !== null ? h - (tier === 'full' ? vh : baseH()) : dist)) / Math.max(1, Date.now() - startT);

    if (snapFull) {
      if (tier === 'default') {
        if (h !== null && (baseH() - h >= 40 || velocity >= 0.25)) { tier = 'full'; dy = 0; return; }
        if (dist > threshold) { animateOut(dist); return; }
        dy = 0;
        return;
      }
      if (h !== null && (vh - h >= 40 || velocity >= 0.25)) { tier = 'default'; }
      dy = 0;
      return;
    }
    if (dist > threshold || velocity > 0.5) { animateOut(dist); return; }
    dy = 0;
  }

  // ---- 鼠标（pointer）----
  function onDown(e: PointerEvent) {
    if (!canDrag || e.pointerType === 'touch') return;
    pending = true; startY = e.clientY; startT = Date.now(); dy = 0; dragH = null;
    window.addEventListener('pointermove', onWinMove, { passive: false });
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
  }
  function onWinMove(e: PointerEvent) {
    if (!pending) return;
    const dlt = e.clientY - startY;
    if ((dy !== 0 && dlt <= 0) || Math.abs(dlt) > 8) applyDelta(dlt, e);
    else if (Math.abs(dlt) > 8) applyDelta(dlt, e);
  }
  function onWinUp() {
    cleanup();
    if (dragging) finishDrag();
  }
  function cleanup() {
    pending = false;
    window.removeEventListener('pointermove', onWinMove);
    window.removeEventListener('pointerup', onWinUp);
    window.removeEventListener('pointercancel', onWinUp);
  }

  // ---- 触摸（统一处理，含从歌词区到顶后继续下拉）----
  let tStartY = 0;
  let touchActive = false;
  let fromScroll: HTMLElement | null = null;

  function onTouchStart(e: TouchEvent) {
    if (!canDrag) return;
    const t = e.touches[0];
    if (!t) return;
    touchActive = true;
    tStartY = t.clientY;
    startT = Date.now();
    dy = 0;
    dragH = null;
    dragging = false;
    fromScroll = scrollSelector && e.target instanceof Element
      ? (e.target.closest(scrollSelector) as HTMLElement | null)
      : null;
  }

  function onTouchMove(e: TouchEvent) {
    if (!touchActive) return;
    const t = e.touches[0];
    if (!t) return;
    const delta = t.clientY - tStartY;
    // 可滚动区域内已滚过顶 → 一律交给浏览器（不串容器、不抽动）
    if (fromScroll && fromScroll.scrollTop > 0) return;
    if (Math.abs(delta) < 8) return;
    applyDelta(delta, e);
  }

  function onTouchEnd() {
    if (!touchActive) return;
    touchActive = false;
    fromScroll = null;
    if (dragging) finishDrag();
  }

  // 供滚动区在「到顶继续下拉」时接管
  export function beginExternal(y: number) {
    if (!canDrag) return false;
    pending = true; startY = y; startT = Date.now(); dy = 0; dragH = null;
    window.addEventListener('pointermove', onWinMove, { passive: false });
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    dragging = true;
    return true;
  }
  export function moveExternal(y: number) { onWinMove({ clientY: y, cancelable: true, preventDefault() {} } as any); return true; }
  export function endExternal() { onWinUp(); }
  export function expandFull() { if (snapFull) { tier = 'full'; dragH = null; } }
  export function collapseToDefault() { if (snapFull) { tier = 'default'; dragH = null; } }

  $effect.pre(() => {
    if (!open) return;
    const scrollY = window.scrollY;
    const html = document.documentElement;
    const prevHtml = html.style.overflow;
    const prevBody = {
      position: document.body.style.position,
      top: document.body.style.top,
      width: document.body.style.width,
      overflow: document.body.style.overflow,
    };
    html.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = -scrollY + 'px';
    document.body.style.width = '100%';
    document.body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevHtml;
      document.body.style.position = prevBody.position;
      document.body.style.top = prevBody.top;
      document.body.style.width = prevBody.width;
      document.body.style.overflow = prevBody.overflow;
      window.scrollTo(0, scrollY);
    };
  });

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') close();
  }

  const heightStyle = $derived(
    closing ? '100%'
      : dragH !== null ? dragH + 'px'
      : tier === 'full' ? '100dvh'
      : sheetHeight,
  );
</script>

<svelte:window onkeydown={onKey} />

{#if visible}
  <div class="overlay" role="dialog" aria-label={label} aria-modal="true">
    <button bind:this={backdropEl} class="backdrop" onclick={() => { if (!locked) close(); }} aria-label="关闭"></button>

    <section
      bind:this={sheetEl}
      class="sheet"
      class:dragging
      class:locked
      class:leaving={closing}
      class:snapping={!dragging && !closing}
      style={(closing ? 'transform: translateY(100%);' : (dragging && dragH === null ? 'transform: translateY(' + dy + 'px);' : 'transform: translateY(0);'))
        + 'height:' + heightStyle + ';--sheet-max:' + maxWidth + 'px'}
      aria-label={label}
      onpointerdown={onDown}
      ontouchstart={onTouchStart}
      ontouchmove={onTouchMove}
      ontouchend={onTouchEnd}
      ontouchcancel={onTouchEnd}
    >
      <div class="capsuleWrap"><div class="capsule"></div></div>
      {@render children()}
    </section>
  </div>
{/if}

<style>
  .overlay { position: fixed; inset: 0; z-index: 80; display: flex; align-items: flex-end; justify-content: center; }
  .backdrop {
    position: absolute; inset: 0; border: 0; padding: 0; cursor: pointer;
    background: transparent;               /* 完全无灰 */
    touch-action: none; overscroll-behavior: contain;
  }
  .sheet {
    position: relative; width: 100%; max-width: var(--sheet-max, 520px); max-height: 100dvh;
    background: var(--bg); border-radius: 20px 20px 0 0;
    box-shadow: 0 -8px 40px rgba(0, 0, 0, 0.14);
    display: flex; flex-direction: column; overflow: hidden;
    will-change: transform, height;
    padding-bottom: env(safe-area-inset-bottom);
    overscroll-behavior: contain;
    touch-action: none;
  }
  .sheet.snapping { transition: height 260ms cubic-bezier(0.22, 0.61, 0.36, 1), transform 260ms cubic-bezier(0.22, 0.61, 0.36, 1); }
  .sheet.leaving { transition: transform 240ms cubic-bezier(0.32, 0.72, 0, 1); }
  .sheet.dragging { transition: none; }
  .sheet.locked { touch-action: auto; }

  .capsuleWrap { display: flex; justify-content: center; padding: 6px 0 2px; flex: 0 0 auto; }
  .capsule { width: 36px; height: 4px; border-radius: 2px; background: rgba(0, 0, 0, 0.18); }

  :global(.sheet [data-scroll]) {
    touch-action: pan-y;
    overscroll-behavior: contain;          /* 不让滚动链传到 sheet / body */
    -webkit-overflow-scrolling: touch;
  }

  @media (min-width: 768px) {
    .overlay { align-items: center; }
    .sheet { border-radius: 18px; max-height: 92dvh; }
  }
</style>