<script lang="ts">
  import Drawer from '../ui/Drawer.svelte';

  let { text, lines = 3 }: { text: string; lines?: number } = $props();
  let open = $state(false);
  let bodyEl = $state<HTMLElement | null>(null);
  let sheetEl = $state<HTMLElement | null>(null);
  let scrollable = $state(false);
  let truncatable = $state(false);

  function recompute() {
    const el = bodyEl;
    if (!el) return;
    truncatable = el.scrollHeight > el.clientHeight + 2;
  }

  // 抽屉内容是否可滚要用抽屉自己的元素；打开时 body 被锁，宽度变化会影响这里
  function updateScrollable() {
    const el = sheetEl;
    if (el) scrollable = el.scrollHeight > el.clientHeight + 2;
  }

  // 展开状态变化不能再触发 recompute：否则按钮在抽屉打开的瞬间反复出现/消失，视觉上就是「抽动」
  $effect(() => {
    void text; void lines;
    recompute();
    const onResize = () => recompute();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  });

  $effect(() => {
    void open;
    if (!open) return;
    requestAnimationFrame(updateScrollable);
  });

</script>

{#if text}
  <div class="wrap">
    <p bind:this={bodyEl} class="body clamp" style={'--clamp-lines:' + lines}>{text}</p>
    {#if truncatable}
      <button class="more" onclick={() => (open = true)}>展开</button>
    {/if}
  </div>
{/if}

<Drawer bind:open onclose={() => (open = false)} label="简介" scrollSelector=".sheetBody">
  <div class="sheetBody" bind:this={sheetEl} data-scroll class:noscroll={!scrollable} role="presentation">
    <div class="sheetTitle">简介</div>
    <p class="full">{text}</p>
  </div>
</Drawer>

<style>
  .body {
    margin: 0; font-size: 13px; line-height: 1.65; color: var(--muted);
    white-space: pre-wrap; overflow-wrap: anywhere;
  }
  .body.clamp {
    display: -webkit-box; -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--clamp-lines, 3); line-clamp: var(--clamp-lines, 3);
    overflow: hidden; max-height: calc(1.65em * var(--clamp-lines, 3));
  }
  .more { margin-top: 4px; padding: 3px 10px; font-size: 12px; border-radius: 999px; }
  .wrap { display: grid; gap: 2px; }

  .sheetBody { padding: 4px 18px 20px; overflow: auto; -webkit-overflow-scrolling: touch; }
  .sheetBody.noscroll { touch-action: none; }   /* 内容不够高时不让浏览器接管，避免回弹 */
  .sheetBody.noscroll { overflow: hidden; }
  .sheetTitle { font-size: 13px; color: var(--muted); margin-bottom: 8px; }
  .full { margin: 0; font-size: 14px; line-height: 1.75; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>