<script lang="ts">
  import { api } from '../lib/api';
  import type { MvItem } from '../lib/api';
  import ExpandableText from '../components/media/ExpandableText.svelte';
  import { navigate } from '../lib/router.svelte';
  import { planMv } from '../lib/download/api';
  import { downloads } from '../lib/download/manager.svelte';

  let { id }: { id: string } = $props();
  let mv = $state<(MvItem & { publishTime: number }) | null>(null);
  let streamUrl = $state('');
  let quality = $state<number | null>(null);
  let bytes = $state<number | null>(null);
  let error = $state('');
  let loading = $state(false);
  let planning = $state(false);

  const fmt = (ms: number) => {
    const s = Math.round(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  const fmtBytes = (n: number | null) => (n ? (n / 1048576).toFixed(1) + ' MB' : '—');

  async function start(r = 720) {
    loading = true; error = '';
    try {
      const d = await api.mvPlay(id, r);
      streamUrl = d.streamUrl;
      quality = d.r;
      bytes = d.bytes;
    } catch (e) {
      error = e instanceof Error ? e.message : '取流失败';
    } finally { loading = false; }
  }

  async function addToDownloads() {
    planning = true; error = '';
    try {
      const d = await planMv(Number(id), quality ?? 720);
      downloads.addJobs([{ filename: d.filename, streamUrl: d.streamUrl, title: mv?.name ?? 'MV', artist: mv?.artist ?? '', bytes: d.bytes }]);
    } catch (e) {
      error = e instanceof Error ? e.message : '加入下载失败';
    } finally { planning = false; }
  }

  $effect(() => {
    api.mvDetail(id).then((d) => (mv = d)).catch((e) => (error = e instanceof Error ? e.message : '加载失败'));
    void start(720);
  });
</script>

<button class="back" onclick={() => navigate('/mv')}>← MV 分类墙</button>

{#if mv}
  <h1>{mv.name}</h1>
  <div class="meta">
    <span>{mv.artist}</span>
    <span>{fmt(mv.durationMs)}</span>
    <span>{Math.round(mv.playCount / 10000)} 万次播放</span>
    {#if quality}<span class="pill ok">{quality}p · {fmtBytes(bytes)}</span>{/if}
  </div>

  <div class="player">
    {#if streamUrl}
      <video controls playsinline preload="metadata" src={streamUrl}></video>
    {:else}
      <div class="placeholder">{loading ? '正在解析视频地址…' : '暂无视频'}</div>
    {/if}
  </div>

  {#if error}<div class="banner bad">{error}</div>{/if}

  <div class="actions">
    <button onclick={() => start(1080)} disabled={loading}>试 1080p</button>
    <button onclick={() => start(720)} disabled={loading}>720p</button>
    <button class="dl" onclick={addToDownloads} disabled={planning}>{planning ? '准备中…' : '加入下载队列'}</button>
  </div>

  {#if mv.desc}
    <div class="desc"><ExpandableText text={mv.desc} lines={3} /></div>
  {/if}
{:else}
  <div class="muted">加载中…</div>
{/if}

<style>
  .back { background: transparent; border: 0; color: var(--muted); padding: 4px 0; cursor: pointer; font-size: 13px; }
  h1 { font-size: 19px; margin: 6px 0 6px; letter-spacing: -0.01em; }
  .meta { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 12px; color: var(--muted); margin-bottom: 10px; }
  .player { background: #000; border-radius: 12px; overflow: hidden; aspect-ratio: 16/9; display: grid; place-items: center; }
  video { width: 100%; height: 100%; display: block; }
  .placeholder { color: #bbb; font-size: 13px; }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0; }
  .dl { padding: 8px 14px; border-radius: 999px; background: var(--accent); color: #fff; border-color: var(--accent); font-size: 14px; }
  .desc { margin-top: 10px; }
  .banner.bad { background: #fdecea; color: #a02718; padding: 8px 12px; border-radius: 10px; font-size: 13px; }
</style>