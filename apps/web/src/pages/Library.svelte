<script lang="ts">
  import { library } from '../stores/library.svelte';
  import type { PlaylistLite } from '../stores/library.svelte';
  import { playPlaylist } from '../lib/playlist';
  import { linkClick } from '../lib/router.svelte';
  import TrackRow from '../components/media/TrackRow.svelte';
  import ListenHeatmap from '../components/stats/ListenHeatmap.svelte';

  let playingId = $state('');

  async function play(p: PlaylistLite) {
    playingId = String(p.id);
    await playPlaylist(p, 'library:playlist');
    playingId = '';
  }
</script>

<div class="pageHead">
  <h1>我的</h1>
  <a class="adminLink" href="/admin" onclick={(e) => linkClick(e, '/admin')}>站点统计 ›</a>
</div>

<ListenHeatmap />

<section>
  <div class="head">
    <h2>听过的歌单 <span class="n">{library.recentPlaylists.length}</span></h2>
    <a class="ghost" href="/charts?source=netease" onclick={(e) => linkClick(e, '/charts?source=netease')}>找热歌榜 ›</a>
  </div>
  {#if library.recentPlaylists.length}
    <div class="rail">
      {#each library.recentPlaylists as p (p.id)}
        <div class="pcard">
          {#if p.cover}<img src={p.cover} alt="" loading="lazy" />{:else}<div class="coverPh"></div>{/if}
          <button class="pname" class:on={playingId === String(p.id)} onclick={() => void play(p)} title={'播放整单：' + p.name}>
            {p.name}
          </button>
          <span class="hint">{playingId === String(p.id) ? '开始播放…' : '点名字按顺序播放'}</span>
        </div>
      {/each}
    </div>
  {:else}
    <div class="muted">打开一个歌单后，它会留在这里，随时一点就接着听</div>
  {/if}
</section>

<section>
  <div class="head"><h2>我收藏的歌单 <span class="n">{library.playlists.length}</span></h2></div>
  {#if library.playlists.length}
    <div class="rail">
      {#each library.playlists as p (p.id)}
        <div class="pcard">
          {#if p.cover}<img src={p.cover} alt="" loading="lazy" />{:else}<div class="coverPh"></div>{/if}
          <button class="pname" class:on={playingId === String(p.id)} onclick={() => void play(p)} title={'播放整单：' + p.name}>{p.name}</button>
          <span class="hint">点名字按顺序播放</span>
        </div>
      {/each}
    </div>
  {:else}
    <div class="muted">在歌单页点「收藏歌单」即可收藏</div>
  {/if}
</section>

<section>
  <div class="head">
    <h2>最近播放 <span class="n">{library.history.length}</span></h2>
    {#if library.history.length}<button class="ghost" onclick={() => library.clear('history')}>清空</button>{/if}
  </div>
  {#if library.history.length}
    <div class="rows">
      {#each library.history as t, i (t.trackId)}<TrackRow track={t} index={i} rows={library.history} />{/each}
    </div>
  {:else}
    <div class="muted">还没有播放记录</div>
  {/if}
</section>

<section>
  <div class="head">
    <h2>收藏 <span class="n">{library.favorites.length}</span></h2>
    {#if library.favorites.length}<button class="ghost" onclick={() => library.clear('favorites')}>清空</button>{/if}
  </div>
  {#if library.favorites.length}
    <div class="rows">
      {#each library.favorites as t, i (t.trackId)}<TrackRow track={t} index={i} rows={library.favorites} />{/each}
    </div>
  {:else}
    <div class="muted">点歌曲行右侧的心形即可收藏</div>
  {/if}
</section>

<style>
  h1 { font-size: 20px; margin: 4px 0 14px; letter-spacing: -0.02em; }
  section { margin-bottom: 22px; }
  .head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
  h2 { font-size: 15px; margin: 0; }
  .n { font-size: 11px; color: var(--muted); font-weight: 400; margin-left: 4px; }
  .rows { display: grid; gap: 1px; }
  .pageHead { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 4px 0 10px; }
  .adminLink { font-size: 12px; color: var(--accent); text-decoration: none; padding: 4px 10px;
               border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent); border-radius: 999px; }
  .ghost { background: transparent; border: 0; color: var(--muted); font-size: 12px; cursor: pointer; text-decoration: none; }
  .rail { display: grid; grid-auto-flow: column; grid-auto-columns: 132px; gap: 10px; overflow-x: auto; padding-bottom: 6px; }
  .pcard { display: grid; gap: 3px; min-width: 0; }
  .pcard img, .coverPh { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 8px; background: var(--surface-2); }
  .pname { background: transparent; border: 0; padding: 4px 2px; text-align: left; font-size: 13px; line-height: 1.3;
           overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .pname.on { color: var(--accent); }
  .hint { font-size: 10px; color: var(--muted); }
  @media (min-width: 640px) { .rail { grid-auto-columns: 148px; } }
</style>
