<script lang="ts">
  import { api, biliToTrack } from '../lib/api';
  import type { ChartItem, Track } from '../lib/api';
  import Tile from '../components/media/Tile.svelte';
  import TrackRow from '../components/media/TrackRow.svelte';
  import { player } from '../stores/player.svelte';

  let source = $state<'netease' | 'kugou' | 'bilibili'>('netease');
  let charts = $state<ChartItem[]>([]);
  let kgTracks = $state<Track[]>([]);
  let biliTracks = $state<Track[]>([]);
  let error = $state('');

  $effect(() => {
    const s = (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('source') : null);
    if (s === 'kugou' || s === 'bilibili') source = s;
  });

  $effect(() => {
    error = '';
    if (source === 'netease') {
      api.home().then((d) => (charts = d.charts)).catch((e) => (error = e instanceof Error ? e.message : '加载失败'));
    } else if (source === 'bilibili') {
      api.biliChart()
        .then((d) => (biliTracks = d.items.map(biliToTrack)))
        .catch((e) => (error = e instanceof Error ? e.message : '加载失败'));
    } else {
      fetch('/api/charts/kugou?limit=50')
        .then((r) => r.json())
        .then((j) => {
          if (!j.ok) throw new Error(j.message ?? '加载失败');
          kgTracks = j.data.items.map((x: any) => ({
            trackId: 'kg:' + x.hash, origin: 'kugou', title: x.title, artist: x.artist,
            album: '', durationMs: x.durationMs, cover: x.cover ?? '', fee: 0,
          }));
        })
        .catch((e) => (error = e instanceof Error ? e.message : '加载失败'));
    }
  });
</script>

<div class="head">
  <h1>排行榜</h1>
  <div class="srcs">
    <button class="src" class:on={source === 'netease'} onclick={() => (source = 'netease')}>网易</button>
    <button class="src" class:on={source === 'kugou'} onclick={() => (source = 'kugou')}>酷狗</button>
    <button class="src" class:on={source === 'bilibili'} onclick={() => (source = 'bilibili')}>B站</button>
  </div>
</div>

{#if error}<div class="banner bad">{error}</div>{/if}

{#if source === 'netease'}
  <div class="grid">
    {#each charts as c (c.id)}
      <Tile href={'/charts/' + c.id} cover={c.cover} title={c.name} sub={c.updateFrequency} />
    {/each}
  </div>
  {#if !charts.length}<div class="muted">加载中…</div>{/if}
{:else if source === 'kugou'}
  {#if kgTracks.length}
    <button class="playAll" onclick={() => player.setQueue(kgTracks, 0, "charts:kugou")}>播放全部（酷狗 TOP50）</button>
    <div class="rows">
      {#each kgTracks as t, i (t.trackId)}<TrackRow track={t} index={i} rows={kgTracks} />{/each}
    </div>
  {:else}
    <div class="muted">加载中…</div>
  {/if}
{:else}
  {#if biliTracks.length}
    <button class="playAll" onclick={() => player.setQueue(biliTracks, 0, "charts:bilibili")}>播放全部（B站音乐区热门）</button>
    <div class="rows">
      {#each biliTracks as t, i (t.trackId)}<TrackRow track={t} index={i} rows={biliTracks} />{/each}
    </div>
  {:else}
    <div class="muted">加载中…</div>
  {/if}
{/if}

<style>
  .head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin: 2px 0 12px; flex-wrap: wrap; }
  h1 { font-size: 18px; margin: 0; letter-spacing: -0.02em; }
  .srcs { display: flex; gap: 6px; }
  .src { font-size: 11px; padding: 3px 10px; border-radius: 999px; background: transparent; color: var(--muted); }
  .src.on { background: var(--surface); color: var(--text); box-shadow: var(--shadow); }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
  .rows { display: grid; gap: 1px; }
  .playAll { margin-bottom: 8px; height: 30px; font-size: 12px; }
  .banner.bad { background: #fdecea; color: #a02718; padding: 8px 12px; border-radius: 10px; font-size: 13px; }
  @media (min-width: 640px) { .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  @media (min-width: 900px) { .grid { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
</style>

