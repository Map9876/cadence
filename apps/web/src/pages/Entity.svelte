<script lang="ts">
  import { api } from '../lib/api';
  import type { Track, AlbumItem } from '../lib/api';
  import TrackRow from '../components/media/TrackRow.svelte';
  import Tile from '../components/media/Tile.svelte';
  import ExpandableText from '../components/media/ExpandableText.svelte';
  import MvCard from '../components/media/MvCard.svelte';
  import type { MvItem } from '../lib/api';
  import { player } from '../stores/player.svelte';
  import { planTracks } from '../lib/download/api';
  import { downloads } from '../lib/download/manager.svelte';
  import { library } from '../stores/library.svelte';
  import Icon from '../components/ui/Icon.svelte';
  import { navigate } from '../lib/router.svelte';

  let { kind, id }: { kind: 'artist' | 'album' | 'playlist'; id: string } = $props();

  type Data = {
    title: string; cover: string; sub?: string; desc?: string;
    tracks: Track[]; albums?: AlbumItem[]; round?: boolean;
  };
  let data = $state<Data | null>(null);
  let error = $state('');
  let mvs = $state<MvItem[]>([]);
  let planning = $state(false);

  async function downloadAll() {
    if (!data) return;
    planning = true;
    try {
      const r = await planTracks(data.tracks.slice(0, 50).map((t) => t.trackId));
      downloads.addJobs(r.ok.map((x) => ({ filename: x.filename!, streamUrl: x.streamUrl!, title: x.title ?? '', artist: x.artist ?? '', bytes: x.bytes ?? null, provider: x.provider })));
    } catch (e) {
      error = e instanceof Error ? e.message : '加入下载失败';
    } finally { planning = false; }
  }

  $effect(() => {
    data = null; error = '';
    const p = kind === 'artist' ? api.artist(id) : kind === 'album' ? api.album(id) : api.playlist(id);
    if (kind === 'artist') {
      fetch('/api/artist/' + id + '/mvs')
        .then((r) => r.json())
        .then((j) => { mvs = j.ok ? j.data : []; })
        .catch(() => (mvs = []));
    } else { mvs = []; }

    p.then((d: any) => {
      if (kind === 'playlist') library.pushRecentPlaylist({ id, name: d.name, cover: d.cover });
      data = kind === 'artist'
        ? { title: d.name, cover: d.avatar, sub: d.albumSize + ' 张专辑 · ' + d.musicSize + ' 首歌', desc: d.briefDesc, tracks: d.tracks, albums: d.albums, round: true }
        : kind === 'album'
          ? { title: d.name, cover: d.cover, sub: d.artist, desc: d.desc, tracks: d.tracks }
          : { title: d.name, cover: d.cover, sub: d.creator, desc: d.desc, tracks: d.tracks };
    }).catch((e) => (error = e instanceof Error ? e.message : '加载失败'));
  });
</script>

{#if error}<div class="banner bad">{error}</div>{/if}

{#if data}
  <div class="hero">
    <img class:round={data.round} src={data.cover} alt="" />
    <div class="meta">
      <h1>{data.title}</h1>
      {#if data.sub}<div class="sub">{data.sub}</div>{/if}
      <div class="btns">
        <button class="primary" onclick={() => player.setQueue(data!.tracks, 0, "entity:detail")} disabled={!data.tracks.length}>播放全部</button>
        <button class="ghostBtn" onclick={downloadAll} disabled={planning || !data.tracks.length}>
          <Icon name="download" size={15} />{planning ? '准备中' : '下载'}
        </button>
        {#if kind === 'playlist'}
          <button class="ghostBtn favBtn" class:on={library.isPlaylistFavorite(id)} onclick={() => library.togglePlaylist({ id, name: data!.title, cover: data!.cover })}>
            <Icon name={library.isPlaylistFavorite(id) ? 'heartFill' : 'heart'} size={15} />
            <span>收藏</span>
          </button>
        {/if}
      </div>
    </div>
  </div>

  {#if data.desc}<ExpandableText text={data.desc} lines={3} />{/if}

  <div class="rows">
    {#each data.tracks as t, i (t.trackId)}
      <TrackRow track={t} index={i} rows={data.tracks} />
    {/each}
  </div>

  {#if mvs.length}
    <h2>相关 MV</h2>
    <div class="mvgrid">
      {#each mvs as m (m.id)}<MvCard mv={m} />{/each}
    </div>
  {/if}

  {#if data.albums?.length}
    <h2>专辑</h2>
    <div class="grid">
      {#each data.albums as a (a.id)}
        <Tile href={'/album/' + a.id} cover={a.cover} title={a.name} sub={new Date(a.publishTime).getFullYear() + ''} />
      {/each}
    </div>
  {/if}
{:else}
  <div class="muted">加载中…</div>
{/if}

<style>
  .hero { display: flex; gap: 10px; align-items: center; margin: 2px 0 8px; }
  .hero img { width: 72px; height: 72px; border-radius: 10px; object-fit: cover; flex: 0 0 auto; }
  .hero img.round { border-radius: 50%; }
  .meta { min-width: 0; }
  .meta h1 { font-size: 16px; margin: 0 0 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sub { font-size: 11px; color: var(--muted); margin-bottom: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* 三个按钮固定一行、等宽，收藏态不会改变布局 */
  .btns { display: grid; grid-template-columns: 1.35fr 1fr 1fr; gap: 6px; align-items: center; }
  .btns > button { height: 30px; padding: 0 6px; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ghostBtn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; }
  .favBtn.on { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 35%, transparent); }
  @media (max-width: 380px) { .btns { grid-template-columns: 1.2fr 1fr 1fr; } }
  .rows { display: grid; gap: 1px; margin: 6px 0 14px; }
  h2 { font-size: 15px; margin: 8px 0; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .banner.bad { background: #fdecea; color: #a02718; padding: 8px 12px; border-radius: 10px; font-size: 13px; }
  .mvgrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
  @media (min-width: 640px) { .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } .mvgrid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>