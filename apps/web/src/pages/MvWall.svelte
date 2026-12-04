<script lang="ts">
  import { api } from '../lib/api';
  import type { MvItem } from '../lib/api';
  import MvCard from '../components/media/MvCard.svelte';

  const AREAS = ['全部', '内地', '港台', '欧美', '日本', '韩国'];
  const TYPES = ['全部', '官方版', '原生', '现场版', '网易出品'];
  const ORDERS = ['上升最快', '最热', '最新', '独家', '近一年热门'];

  let area = $state('全部');
  let type = $state('全部');
  let order = $state('上升最快');   // 默认给“当下在涨”的，而不是历史累计
  let items = $state<MvItem[]>([]);
  let total = $state(0);
  let hasMore = $state(false);
  let loading = $state(false);
  let error = $state('');

  async function load(reset = true) {
    loading = true; error = '';
    try {
      const d = await api.mvList({
        area, type, order, limit: 48, offset: reset ? 0 : items.length,
      });
      items = reset ? d.items : [...items, ...d.items];
      total = d.total; hasMore = d.hasMore;
    } catch (e) {
      error = e instanceof Error ? e.message : '加载失败';
    } finally { loading = false; }
  }

  $effect(() => { void load(true); });

  function pick(setter: (v: string) => void, v: string) { setter(v); setTimeout(() => load(true), 0); }
</script>

<div class="head">
  <h1>MV</h1>
  <span class="muted count">{total ? total + ' 支' : ''}</span>
  <span class="muted tipText">官方 MV 库约 5000 支，可持续加载</span>
</div>

<div class="filters">
  <div class="row">
    <span class="k">地区</span>
    {#each AREAS as a (a)}<button class="chip" class:on={area === a} onclick={() => pick((v) => (area = v), a)}>{a}</button>{/each}
  </div>
  <div class="row">
    <span class="k">类型</span>
    {#each TYPES as t (t)}<button class="chip" class:on={type === t} onclick={() => pick((v) => (type = v), t)}>{t}</button>{/each}
  </div>
  <div class="row">
    <span class="k">排序</span>
    {#each ORDERS as o (o)}<button class="chip" class:on={order === o} onclick={() => pick((v) => (order = v), o)}>{o}</button>{/each}
  </div>
</div>

{#if error}<div class="banner bad">{error}</div>{/if}

<div class="grid">
  {#each items as mv (mv.id)}
    <MvCard {mv} />
  {/each}
</div>

{#if hasMore}
  <button class="more" onclick={() => load(false)} disabled={loading}>{loading ? '加载中…' : '加载更多'}</button>
{:else if items.length}
  <div class="end">共 {total} 个 MV，已全部加载</div>
{/if}

<style>
  .head { display: flex; align-items: baseline; gap: 8px; margin: 0 0 4px; }
  h1 { font-size: 17px; line-height: 1.2; margin: 0; letter-spacing: -0.02em; }
  .count { font-size: 11px; min-width: 56px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tipText { font-size: 10px; white-space: nowrap; }
  .filters { display: grid; gap: 4px; margin-bottom: 8px; }
  .row { display: flex; align-items: center; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 1px 0; height: 30px; min-width: 0; }
  .row::-webkit-scrollbar { display: none; }
  .k { font-size: 11px; color: var(--muted); flex: 0 0 auto; min-width: 30px; width: auto; white-space: nowrap; }
  .chip {
    font-size: 12px; height: 28px; padding: 0 11px; line-height: 1;
    border-radius: 999px; background: var(--surface); flex: 0 0 auto; position: relative;
    white-space: nowrap; writing-mode: horizontal-tb;
  }
  .chip::before { content: ''; position: absolute; inset: -5px -2px; }
  .chip.on { background: var(--text); color: #fff; border-color: var(--text); }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .more { display: block; margin: 16px auto 0; }
  .end { text-align: center; color: var(--muted); font-size: 12px; margin-top: 14px; }
  .banner.bad { background: #fdecea; color: #a02718; padding: 8px 12px; border-radius: 10px; font-size: 13px; margin-bottom: 8px; }
  @media (min-width: 640px) { .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (min-width: 900px) { .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
</style>