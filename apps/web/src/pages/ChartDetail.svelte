<script lang="ts">
  import { api } from '../lib/api';
  import type { Track } from '../lib/api';
  import TrackRow from '../components/media/TrackRow.svelte';
  import { player } from '../stores/player.svelte';
  import { navigate } from '../lib/router.svelte';
  import { planTracks } from '../lib/download/api';
  import { downloads } from '../lib/download/manager.svelte';
  import { library } from '../stores/library.svelte';

  let { id }: { id: string } = $props();
  let data = $state<{ name: string; cover: string; tracks: Track[] } | null>(null);
  let error = $state('');
  let planning = $state(false);

  async function downloadAll() {
    if (!data) return;
    planning = true; error = '';
    try {
      const ids = data.tracks.slice(0, 50).map((t) => t.trackId);
      const r = await planTracks(ids);
      downloads.addJobs(r.ok.map((x) => ({ filename: x.filename!, streamUrl: x.streamUrl!, title: x.title ?? '', artist: x.artist ?? '', bytes: x.bytes ?? null, provider: x.provider })));
      if (r.failed.length) error = '有 ' + r.failed.length + ' 首没有可用音源，已跳过';
    } catch (e) {
      error = e instanceof Error ? e.message : '加入下载失败';
    } finally { planning = false; }
  }

  $effect(() => {
    data = null;
    api.chart(id)
      .then((d) => {
        data = d;
        // 榜单 ID 是固定的：打开即进入常听列表，下次一点就能整单播放。
        // 上游没标注统计周期，所以不自己编「日榜/周榜」，只用「榜 ·」区分于歌单。
        library.pushRecentPlaylist({ id: Number(id) || id, name: '榜 · ' + d.name, cover: d.cover });
      })
      .catch((e) => (error = e instanceof Error ? e.message : '加载失败'));
  });
</script>

<button class="back" onclick={() => navigate('/charts')}>← 排行榜</button>
{#if error}<div class="banner bad">{error}</div>{/if}

{#if data}
  <div class="hero">
    <img src={data.cover} alt="" />
    <div class="meta">
      <h1>{data.name}</h1>
      <div class="sub">{data.tracks.length} 首</div>
      <div class="btns">
        <button class="primary" onclick={() => player.setQueue(data!.tracks, 0, "charts:detail")}>播放全部</button>
        <button onclick={downloadAll} disabled={planning}>{planning ? '准备中…' : '下载全部'}</button>
      </div>
    </div>
  </div>
  <div class="rows">
    {#each data.tracks as t, i (t.trackId)}
      <TrackRow track={t} index={i} rows={data.tracks} />
    {/each}
  </div>
{:else}
  <div class="muted">加载中…</div>
{/if}

<style>
  .back { background: transparent; border: 0; color: var(--muted); padding: 4px 0; cursor: pointer; font-size: 13px; }
  .hero { display: flex; gap: 14px; align-items: center; margin: 6px 0 14px; }
  .hero img { width: 96px; height: 96px; border-radius: 12px; object-fit: cover; }
  .meta h1 { font-size: 19px; margin: 0 0 4px; }
  .sub { font-size: 12px; color: var(--muted); margin-bottom: 8px; }
  .btns { display: flex; gap: 8px; flex-wrap: wrap; }
  .rows { display: grid; gap: 1px; }
  .banner.bad { background: #fdecea; color: #a02718; padding: 8px 12px; border-radius: 10px; font-size: 13px; }
</style>