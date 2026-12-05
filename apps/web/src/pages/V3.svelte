<script lang="ts">
  // V3 首页：三列榜单表。比常规列表放大一档，一屏能看到大量曲目；
  // 数据用三个真实榜单（各 100–200 首），不会重复。
  import { onMount } from 'svelte';
  import { api } from '../lib/api';
  import type { Track } from '../lib/api';
  import { player } from '../stores/player.svelte';

  type Column = { id: number; title: string; note: string; tracks: Track[] };

  const SPEC = [
    { id: 19723756, title: '飙升榜', note: '此刻涨得最快' },
    { id: 3779629, title: '新歌榜', note: '今天刚上架' },
    { id: 3778678, title: '热歌榜', note: '全站最热' },
  ];
  const LIMIT = 40;

  let cols = $state<Column[]>([]);
  let loading = $state(true);
  let failed = $state(false);
  let playingId = $state('');

  const currentId = $derived(player.current?.trackId ?? '');

  onMount(() => {
    // 并行取三个榜单，再串行去重：同一首歌只出现在最靠左的那一列
    Promise.all(SPEC.map(spec => api.playlist(String(spec.id)).catch(() => null)))
      .then(raw => {
        const seen = new Set<string>();
        const list: Column[] = SPEC.map((spec, i) => {
          const tracks: Track[] = [];
          for (const t of raw[i]?.tracks ?? []) {
            if (seen.has(t.trackId)) continue;
            seen.add(t.trackId);
            tracks.push(t);
            if (tracks.length >= LIMIT) break;
          }
          return { ...spec, tracks };
        });
        if (list.every(c => c.tracks.length === 0)) failed = true;
        cols = list;
      })
      .catch(() => { failed = true; })
      .finally(() => { loading = false; });
  });

  function play(col: Column, index: number) {
    playingId = col.tracks[index]?.trackId ?? '';
    player.setQueue(col.tracks, index, `v3:${col.id}`);
  }
</script>

<div class="v3">
  <header class="head">
    <h1>今日三榜</h1>
    <p>飙升 · 新歌 · 热歌，一屏扫完</p>
  </header>

  {#if loading}
    <div class="grid">
      {#each [0, 1, 2] as c (c)}
        <section class="col">
          <div class="sk-title" style="--d:{c * 90}ms"></div>
          <div class="rows">
            {#each Array(9) as _, i}
              <div class="sk-row" style="--d:{c * 90 + i * 45}ms">
                <span class="sk-idx"></span>
                <span class="sk-img"></span>
                <span class="sk-meta"><i></i><i></i></span>
              </div>
            {/each}
          </div>
        </section>
      {/each}
    </div>
  {:else if failed}
    <p class="err">榜单加载失败，稍后再试</p>
  {:else}
    <div class="grid">
      {#each cols as col (col.id)}
        <section class="col">
          <h2>{col.title}<em>{col.note}</em></h2>
          <div class="rows">
            {#each col.tracks as t, i (t.trackId + i)}
              <button class="row" class:on={currentId === t.trackId}
                onclick={() => play(col, i)} title={`${t.title} — ${t.artist}`}>
                <span class="idx">{i + 1}</span>
                {#if t.cover}
                  <img src={t.cover} alt="" loading="lazy" decoding="async" draggable="false" />
                {:else}
                  <span class="noimg"></span>
                {/if}
                <span class="meta">
                  <b>{t.title}</b>
                  <em>{t.artist}</em>
                </span>
              </button>
            {/each}
          </div>
        </section>
      {/each}
    </div>
  {/if}
</div>

<style>
  .v3 {
    min-height: 100dvh; background: #fafaf8; color: #1c1c1e;
    padding: 0 0 120px;
  }
  /* 标题区压成一行，别占首屏面积 */
  .head { display: flex; align-items: baseline; gap: 10px; padding: 0 20px 2px; }
  .head h1 { margin: 0; font-size: 19px; font-weight: 700; letter-spacing: -.01em; line-height: 1.1; }
  .head p { margin: 0; color: #6b6a64; font-size: 11.5px; line-height: 1.1; }

  .grid {
    display: grid; gap: 0;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: stretch; /* 三列等高、顶部对齐 */
    border-top: 1px solid #00000012;
  }
  .col { min-width: 0; padding: 14px 18px 10px; border-left: 1px solid #00000012; }
  .col:first-child { border-left: 0; }
  /* 固定标题高度，保证三列的第一行永远在同一条水平线上 */
  .col h2 {
    display: flex; align-items: center; gap: 8px;
    box-sizing: border-box; height: 40px; margin: 0 0 6px; padding: 0;
    font-size: 17px; font-weight: 650; line-height: 1;
    border-bottom: 1px solid #00000012;
  }
  .col h2 em { font-size: 11px; font-style: normal; color: #77756e; font-weight: 400; }

  .rows { display: flex; flex-direction: column; }
  .row {
    display: grid; grid-template-columns: 22px 52px minmax(0, 1fr);
    align-items: center; gap: 10px;
    box-sizing: border-box; height: 66px;
    padding: 0 6px; border: 0; border-radius: 8px;
    background: transparent; color: inherit; text-align: left; cursor: pointer;
    transition: background .12s;
  }
  .row:hover { background: #00000008; }
  .row.on { background: #dfff6a; }
  .idx { font-size: 11px; color: #8d8b84; text-align: right; font-variant-numeric: tabular-nums; }
  .row img, .noimg {
    width: 52px; height: 52px; border-radius: 8px; object-fit: cover; display: block;
    background: #dcdcd6;
  }
  .meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .meta b {
    font-size: 14.5px; font-weight: 550; line-height: 1.3; color: #1c1c1e;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .meta em {
    font-size: 12px; font-style: normal; color: #77756e;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }

  /* 骨架 */
  .sk-title { height: 40px; width: 46%; margin: 0 0 6px; border-radius: 4px; }
  .sk-row {
    display: grid; grid-template-columns: 22px 52px minmax(0, 1fr);
    align-items: center; gap: 10px; box-sizing: border-box; height: 66px; padding: 0 6px;
  }
  .sk-idx { width: 12px; height: 10px; border-radius: 3px; justify-self: end; }
  .sk-img { width: 52px; height: 52px; border-radius: 8px; }
  .sk-meta { display: flex; flex-direction: column; gap: 7px; }
  .sk-meta i { display: block; height: 12px; border-radius: 3px; }
  .sk-meta i:first-child { width: 70%; }
  .sk-meta i:last-child { width: 44%; opacity: .6; }
  .sk-title, .sk-idx, .sk-img, .sk-meta i {
    background: linear-gradient(90deg, #00000008 25%, #00000014 37%, #00000008 63%);
    background-size: 400% 100%;
    animation: shimmer 1.6s ease-in-out infinite;
    animation-delay: var(--d, 0ms);
  }
  @keyframes shimmer {
    0% { background-position: 100% 0; }
    100% { background-position: -100% 0; }
  }
  .err { color: #77756e; text-align: center; margin-top: 80px; }

  /* 窄屏也保持三列：整页横向滚动，而不是堆成一列（用户可自行缩放浏览器） */
  @media (max-width: 980px) {
    .v3 { overflow-x: auto; }
    .head { padding: 0 12px 2px; gap: 8px; }
    .grid { min-width: 760px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .col { padding: 12px 12px 8px; }
    .head h1 { font-size: 17px; }
    .head p { font-size: 11px; }
  }
</style>
