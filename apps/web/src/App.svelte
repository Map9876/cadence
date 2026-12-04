<script lang="ts">
  import { route } from './lib/router.svelte';
  import { player } from './stores/player.svelte';
  import { library } from './stores/library.svelte';
  import { syncTitle } from './lib/seo';
  import AppShell from './components/layout/AppShell.svelte';
  import QuickRail from './components/layout/QuickRail.svelte';
  import PlayerBar from './components/player/PlayerBar.svelte';
  import NowPlaying from './components/player/NowPlaying.svelte';
  import Home from './pages/Home.svelte';
  import Charts from './pages/Charts.svelte';
  import BiliFeed from './pages/BiliFeed.svelte';
  import ChartDetail from './pages/ChartDetail.svelte';
  import Search from './pages/Search.svelte';
  import MvWall from './pages/MvWall.svelte';
  import MvDetail from './pages/MvDetail.svelte';
  import Entity from './pages/Entity.svelte';
  import Library from './pages/Library.svelte';
  import Downloads from './pages/Downloads.svelte';
  import Settings from './pages/Settings.svelte';
  import Admin from './pages/Admin.svelte';
  import LockOverlay from './components/ui/LockOverlay.svelte';

  let audioEl = $state<HTMLAudioElement | null>(null);
  $effect(() => { if (audioEl) player.attach(audioEl); });
  // 服务端个人库为准：换环境 / 清 localStorage 后仍能恢复收藏与历史
  $effect(() => { void library.hydrate(); });

  // 标题联动：正在播放 → 「▶ 歌名 - 歌手」；否则按页面名
  $effect(() => {
    syncTitle({
      routeName: route.name,
      title: player.current?.title,
      artist: player.current?.artist,
      playing: player.playing,
    });
  });
</script>

<AppShell>
  {#if route.name === 'home'}
    <Home />
  {:else if route.name === 'charts'}
    <Charts />
  {:else if route.name === 'bili'}
    <BiliFeed />
  {:else if route.name === 'chart'}
    <ChartDetail id={route.params.id} />
  {:else if route.name === 'search'}
    <Search />
  {:else if route.name === 'mvwall'}
    <MvWall />
  {:else if route.name === 'mv'}
    <MvDetail id={route.params.id} />
  {:else if route.name === 'artist'}
    <Entity kind="artist" id={route.params.id} />
  {:else if route.name === 'album'}
    <Entity kind="album" id={route.params.id} />
  {:else if route.name === 'playlist'}
    <Entity kind="playlist" id={route.params.id} />
  {:else if route.name === 'library'}
    <Library />
  {:else if route.name === 'downloads'}
    <Downloads />
  {:else if route.name === 'settings'}
    <Settings />
  {:else if route.name === 'admin'}
    <Admin />
  {:else}
    <div class="nf">
      <h1>404</h1>
      <p class="muted">没有这个页面：{route.path}</p>
      <a href="/">回首页</a>
    </div>
  {/if}
</AppShell>

<PlayerBar />
<QuickRail />
<LockOverlay />
<NowPlaying />
<audio bind:this={audioEl} preload="metadata"></audio>

<style>
  .nf { text-align: center; padding: 48px 0; }
  .nf h1 { font-size: 32px; margin: 0 0 6px; }
  .nf a { color: var(--accent); text-decoration: none; }
  audio { display: none; }
</style>