<script lang="ts">
  import Icon from '../ui/Icon.svelte';

  let { bvid, title, onclose, onplayaudio }: {
    bvid: string; title: string; onclose: () => void; onplayaudio: () => void;
  } = $props();

  let streamUrl = $state('');
  let failed = $state(false);
  let videoEl = $state<HTMLVideoElement | null>(null);
  let dragY = $state(0);
  let startY = 0;
  let dragging = false;
  let layerEl = $state<HTMLElement | null>(null);

  // fixed 覆盖层仍可能把 touchmove 传给背景页面，必须非 passive 地拦掉；
  // 视频控件区域放过，否则进度条拖不动。
  $effect(() => {
    const el = layerEl;
    if (!el) return;
    const block = (e: Event) => {
      const t = e.target as HTMLElement;
      if (t?.closest?.('video, iframe')) return;
      e.preventDefault();
    };
    const onTouch = (e: TouchEvent) => block(e);
    const onWheel = (e: WheelEvent) => block(e);
    el.addEventListener('touchmove', onTouch, { passive: false });
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('touchmove', onTouch);
      el.removeEventListener('wheel', onWheel);
    };
  });

  // 拖柄、标题栏、下方空白都能下拉关闭；视频区留给播放器控件
  function onLayerDown(e: PointerEvent) {
    const t = e.target as HTMLElement;
    // 按钮/链接要正常点击，不能被拖拽的 pointer capture 吃掉 click
    if (t?.closest?.('video, iframe, button, a')) return;
    startY = e.clientY;
    dragging = true;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function onLayerMove(e: PointerEvent) {
    if (!dragging) return;
    dragY = Math.max(0, e.clientY - startY);
  }
  function onLayerUp() {
    if (!dragging) return;
    dragging = false;
    if (dragY > 90) onclose();
    dragY = 0;
  }

  // 优先用站内票据播放 B站 MP4 合并流：可控 autoplay、无跨域 iframe 风控
  $effect(() => {
    streamUrl = '';
    failed = false;
    fetch('/api/video/bili/' + encodeURIComponent(bvid), { method: 'POST' })
      .then((r) => r.json())
      .then((j) => {
        if (j.ok && j.data?.streamUrl) streamUrl = j.data.streamUrl;
        else failed = true;
      })
      .catch(() => (failed = true));
  });

  $effect(() => {
    if (!streamUrl || !videoEl) return;
    // 用户是点按钮进来的，有交互凭证，可以带声音自动播
    void videoEl.play().catch(() => {});
  });

  // 站内流不可用时回退 B站官方 iframe
  const playerUrl = $derived(
    'https://player.bilibili.com/player.html?bvid=' + encodeURIComponent(bvid) +
    '&autoplay=1&high_quality=1&danmaku=0&p=1',
  );
</script>

<div class="videoLayer" bind:this={layerEl} class:dragging={dragY > 0} style={'transform:translateY(' + dragY + 'px)'}
     onpointerdown={onLayerDown} onpointermove={onLayerMove} onpointerup={onLayerUp} onpointercancel={onLayerUp}
     role="dialog" aria-label="B站视频" tabindex="-1">
  <div class="grabZone" role="presentation" aria-label="下滑收起">
    <div class="grab"></div>
  </div>
  <div class="vhead">
    <button onclick={onclose} aria-label="关闭视频"><Icon name="chevronDown" size={18} /></button>
    <span class="vt">{title}</span>
    <button onclick={onclose} aria-label="关闭"><Icon name="close" size={16} /></button>
  </div>
  <div class="stage">
    {#if streamUrl}
      <video bind:this={videoEl} src={streamUrl} autoplay controls playsinline preload="metadata">
        <track kind="captions" />
      </video>
    {:else if failed}
      <iframe src={playerUrl} title={title} allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        allowfullscreen frameborder="0" scrolling="no"></iframe>
    {:else}
      <div class="loading muted">正在准备视频…</div>
    {/if}
  </div>
  <div class="vfoot">
    <!-- 拇指自然弧线内的大按钮：单手不用伸到左上角也能关 -->
    <button class="bigClose" onclick={onclose}>关闭视频 ↓</button>
    <button class="audioBtn" onclick={onplayaudio}>只听音频 · 加入播放队列</button>
    <div class="links">
      <a class="biliBtn" href={'bilibili://video/' + bvid}>在 B站 App 打开</a>
      <a class="webBtn" href={'https://www.bilibili.com/video/' + bvid} target="_blank" rel="noopener">网页版 ↗</a>
    </div>
    <span class="muted tiny">{failed ? '视频由 B站官方播放器提供' : '站内流 · 打开即播'}</span>
  </div>
</div>

<style>
  /* VSCode 浅色主题的灰白，不是纯白也不是黑底 */
  .videoLayer { position: fixed; inset: 0; z-index: 82; display: flex; flex-direction: column; background: #f3f3f3;
                transition: transform 220ms cubic-bezier(0.22, 0.61, 0.36, 1); }
  .videoLayer.dragging { transition: none; }
  .grabZone { flex: 0 0 auto; display: grid; place-items: center; padding: 9px 0 3px; touch-action: none; cursor: grab; }
  .grab { width: 38px; height: 4px; border-radius: 999px; background: #c7c7cc; }
  .vhead { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 8px 10px; color: var(--text); }
  .vhead button { background: transparent; border: 0; color: var(--text); padding: 8px; min-width: 44px; min-height: 44px; display: grid; place-items: center; }
  .vhead .vt { flex: 1 1 auto; min-width: 0; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .stage { width: 100%; aspect-ratio: 16 / 9; max-height: 72vh; background: #e6e6e6; flex: 0 0 auto;
           display: grid; place-items: center; overflow: hidden; }
  .stage video, .stage iframe { width: 100%; height: 100%; border: 0; display: block; object-fit: contain; }
  .loading { color: #aaa; font-size: 13px; }
  .vfoot { flex: 1 1 auto; display: flex; align-items: flex-start; justify-content: center; gap: 12px; flex-wrap: wrap;
           padding: 16px 12px; background: #f3f3f3; }
  .bigClose { width: 100%; max-width: 420px; min-height: 48px; border-radius: 12px;
              background: var(--surface); border: 1px solid var(--line); color: var(--text);
              font-size: 15px; font-weight: 600; }
  .audioBtn { border-color: #fb7299; color: #fb7299; background: transparent; font-size: 13px; padding: 8px 16px; }
  .links { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; width: 100%; }
  .links a { font-size: 12px; padding: 6px 12px; border-radius: 999px; text-decoration: none; }
  .biliBtn { background: #fb7299; color: #fff; border: 1px solid #fb7299; }
  .webBtn { background: transparent; color: var(--muted); border: 1px solid var(--line); }
  .vfoot .tiny { font-size: 11px; color: var(--muted); }
  @media (min-width: 768px) { .stage { max-height: none; } }
</style>
