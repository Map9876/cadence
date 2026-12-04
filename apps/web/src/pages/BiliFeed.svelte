<script lang="ts">
  import { api, biliToTrack, biliCover } from '../lib/api';
  import type { BiliVideoItem } from '../lib/api';
  import { player } from '../stores/player.svelte';
  import { navigate } from '../lib/router.svelte';
  import Icon from '../components/ui/Icon.svelte';
  import BiliVideo from '../components/media/BiliVideo.svelte';

  type Tab = 'feed' | 'rank';
  let tab = $state<Tab>('feed');
  let items = $state<BiliVideoItem[]>([]);
  let page = $state(1);
  let loading = $state(false);
  let error = $state('');
  let sentinel = $state<HTMLElement | null>(null);
  let video = $state<BiliVideoItem | null>(null);
  let resumeMusic = $state(false);

  async function load(reset = false) {
    if (loading) return;
    loading = true;
    error = '';
    const next = reset ? 1 : page + 1;
    try {
      // 热门榜一次性 100 条，没有 display_id 翻页；分区流才翻页
      const d = tab === 'feed' ? await api.biliFeed(next) : await api.biliChart();
      const rows = d.items;
      if (!rows.length && reset) error = '暂时没有可显示的内容';
      const seen = new Set((reset ? [] : items).map((x) => x.bvid));
      const fresh = rows.filter((x) => !seen.has(x.bvid));
      items = reset ? fresh : [...items, ...fresh];
      page = next;
    } catch (e) {
      error = e instanceof Error ? e.message : '加载失败';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    void tab;
    void load(true);
  });

  $effect(() => {
    const el = sentinel;
    if (!el || tab !== 'feed') return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !loading) void load();
    }, { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  });

  function play(i: number) {
    player.setQueue(items.map(biliToTrack), i, "bili:feed");
  }

  function openVideo(x: BiliVideoItem) {
    resumeMusic = player.playing;
    if (resumeMusic) player.toggle();
    video = x;
    // 压一条历史：手机物理返回键只关视频层，不退出 B站流页
    history.pushState({ cadenceVideo: true }, '', location.href);
  }

  function closeVideo() {
    if (!video) return;
    video = null;
    if (resumeMusic && !player.playing) player.toggle();
    resumeMusic = false;
    if (history.state?.cadenceVideo) history.back();
  }

  $effect(() => {
    const onPop = () => { if (video) closeVideo(); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  });

  const fmtNum = (n = 0) => (n >= 10000 ? (n / 10000).toFixed(1) + '万' : String(n));
  function fmtDur(ms: number) {
    const s = Math.max(0, Math.round(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
</script>

<div class="head">
  <div class="titleRow">
    <h1>B站音乐流</h1>
    <button class="close" onclick={() => navigate('/')} aria-label="关闭 B站流">关闭 ×</button>
  </div>
  <div class="tabs">
    <button class:on={tab === 'feed'} onclick={() => (tab = 'feed')}>推荐流</button>
    <button class:on={tab === 'rank'} onclick={() => (tab = 'rank')}>热门榜</button>
    <span class="muted tiny">{tab === 'feed' ? '音乐区分区信息流 · 下滑加载' : '音乐区排行榜 · 100 条'}</span>
  </div>
</div>

{#if error}<div class="banner">{error}</div>{/if}

<div class="feed">
  {#each items as x, i (x.bvid + i)}
    <div class="card">
      <div class="coverWrap">
        <img src={biliCover(x.cover)} alt="" loading="lazy" />
        <div class="stats">
          <span><Icon name="play" size={11} /> {fmtNum(x.play)}</span>
          <span><Icon name="danmaku" size={11} /> {fmtNum(x.danmaku)}</span>
        </div>
        <span class="dur">{fmtDur(x.durationMs)}</span>
        <button class="watch" aria-label="看视频" title="看视频"
          onclick={(e) => { e.stopPropagation(); openVideo(x); }}>
          <Icon name="play" size={13} />
        </button>
      </div>
      <button class="body" onclick={() => play(i)} aria-label={'播放 ' + x.title}>
        <span class="name">{x.title}</span>
        <span class="upLine"><span class="upTag">UP</span><span class="upName">{x.up || '未知 UP'}</span><span class="dots">⋮</span></span>
      </button>
    </div>
  {/each}
</div>

{#if tab === 'feed'}
  <div class="foot" bind:this={sentinel}>
    {#if loading}<span class="muted tiny">加载中…</span>{:else}<button onclick={() => void load()}>加载更多</button>{/if}
  </div>
{/if}

{#if video}
  <BiliVideo
    bvid={video.bvid}
    title={video.title}
    onclose={closeVideo}
    onplayaudio={() => { const i = items.findIndex((x) => x.bvid === video?.bvid); resumeMusic = false; closeVideo(); if (i >= 0) play(i); }}
  />
{/if}

<style>
  .head { margin: 2px 0 10px; }
  .titleRow { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  h1 { font-size: 18px; margin: 0; letter-spacing: -0.02em; }
  .close { font-size: 11px; padding: 4px 10px; color: var(--muted); }
  .tabs { display: flex; align-items: center; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
  .tabs button { font-size: 12px; padding: 4px 12px; border-radius: 999px; background: transparent; color: var(--muted); }
  .tabs button.on { background: var(--surface); color: var(--text); box-shadow: var(--shadow); }
  .tiny { font-size: 11px; }
  .banner { background: #fff1f0; color: #cf1322; padding: 8px 12px; border-radius: 6px; font-size: 12px; margin-bottom: 8px; }
  .feed { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .card { min-width: 0; background: var(--surface); border: 1px solid var(--line); border-radius: 4px; overflow: hidden; }
  .coverWrap { position: relative; width: 100%; aspect-ratio: 16 / 9; background: var(--surface-2); overflow: hidden; }
  .coverWrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .stats { position: absolute; left: 6px; bottom: 5px; display: flex; gap: 8px; color: #fff; font-size: 11px;
           text-shadow: 0 1px 3px rgba(0,0,0,.7); }
  .stats span { display: inline-flex; align-items: center; gap: 2px; }
  .dur { position: absolute; right: 6px; bottom: 5px; color: #fff; font-size: 11px; text-shadow: 0 1px 3px rgba(0,0,0,.7); }
  .watch { position: absolute; right: 6px; top: 6px; width: 30px; height: 30px; padding: 0; border-radius: 50%;
           background: rgba(251, 114, 153, .82); border: 1px solid rgba(255,255,255,.7); color: #fff;
           display: grid; place-items: center; }
  .body { display: grid; gap: 5px; width: 100%; padding: 7px 8px 9px; background: var(--surface); border: 0; text-align: left; }
  .name { font-size: 14px; line-height: 1.4; color: var(--text); display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2;
          -webkit-box-orient: vertical; overflow: hidden; min-height: 36px; }
  .upLine { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); min-width: 0; }
  .upTag { flex: 0 0 auto; border: 1px solid var(--line); border-radius: 2px; padding: 0 2px; font-size: 9px; line-height: 14px; }
  .upName { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dots { margin-left: auto; flex: 0 0 auto; }
  .foot { display: grid; place-items: center; padding: 12px 0 140px; }
  .foot button { font-size: 12px; padding: 6px 14px; }
  @media (min-width: 768px) { .feed { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (min-width: 1120px) { .feed { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
</style>
