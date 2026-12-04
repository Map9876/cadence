<script lang="ts">
  import { api, biliToTrack, biliCover } from '../lib/api';
  import type { Track, MvItem, AlbumItem, PlaylistItem, ChartItem, BiliVideoItem } from '../lib/api';
  import TrackRow from '../components/media/TrackRow.svelte';
  import MvCard from '../components/media/MvCard.svelte';
  import Tile from '../components/media/Tile.svelte';
  import { linkClick } from '../lib/router.svelte';
  import { player } from '../stores/player.svelte';
  import { didHeaders } from '../lib/did';

  let data = $state<{ newsongs: Track[]; playlists: PlaylistItem[]; albums: AlbumItem[]; charts: ChartItem[]; mvs: MvItem[] } | null>(null);
  let error = $state('');
  let daily = $state<{ basis: string; tracks: Track[] } | null>(null);
  let kg = $state<Track[]>([]);

  // M24：B站三种流（热门 / 以歌推歌 / 分区信息流）共用一块紧凑区域
  let biliTab = $state<'hot' | 'foryou' | 'feed'>('hot');
  let biliHot = $state<Track[]>([]);
  let biliForYou = $state<{ basis: string; tracks: Track[] } | null>(null);
  let biliFeed = $state<BiliVideoItem[]>([]);
  let feedPage = $state(1);
  let biliBusy = $state(false);

  async function loadForYou(refresh = false) {
    biliBusy = true;
    try { biliForYou = await api.biliForYou(refresh); } catch { /* 留空态 */ }
    finally { biliBusy = false; }
  }
  async function loadFeed(page: number) {
    biliBusy = true;
    try {
      const d = await api.biliFeed(page);
      if (d.items.length) { biliFeed = d.items; feedPage = page; }
    } catch { /* 留空态 */ }
    finally { biliBusy = false; }
  }

  $effect(() => {
    api.biliChart().then((d) => (biliHot = d.items.map(biliToTrack))).catch(() => {});
    void loadForYou();
    void loadFeed(1);
  });

  $effect(() => {
    api.home().then((d) => (data = d)).catch((e) => (error = e instanceof Error ? e.message : '加载失败'));
    fetch('/api/charts/kugou?limit=8')
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          kg = j.data.items.map((x: any) => ({
            trackId: 'kg:' + x.hash, origin: 'kugou', title: x.title, artist: x.artist,
            album: '', durationMs: x.durationMs, cover: '', fee: 0,
          }));
        }
      })
      .catch(() => {});

    fetch('/api/recommend/daily', { headers: didHeaders() })
      .then((r) => r.json())
      .then((j) => { if (j.ok) daily = j.data; })
      .catch(() => {});
  });
</script>

{#if error}
  <div class="banner bad">{error}</div>
{/if}

{#if !data}
  <div class="skeleton">加载中…</div>
{:else}
  {#if data.playlists[0]}
    {@const hero = data.playlists[0]}
    <a class="hero" href={'/playlist/' + hero.id} onclick={(e) => linkClick(e, '/playlist/' + hero.id)}>
      <img src={hero.cover} alt="" />
      <div class="heroText">
        <span class="kicker">为你推荐</span>
        <span class="heroTitle">{hero.name}</span>
        <span class="heroSub">{hero.playCount ? Math.round(hero.playCount / 10000) + ' 万次播放' : ''}</span>
      </div>
    </a>
  {/if}

  {#if daily?.tracks?.length}
    <section>
      <div class="head">
        <h2>{daily.basis === 'history' ? '猜你喜欢' : '每日推荐'}</h2>
        <span class="muted tiny">{daily.basis === 'history' ? '基于最近播放' : '新歌上架'}</span>
      </div>
      <div class="rows">
        {#each daily.tracks.slice(0, 6) as t, i (t.trackId)}
          <TrackRow track={t} index={i} rows={daily.tracks} section="home:daily" />
        {/each}
      </div>
    </section>
  {/if}

  <section>
    <div class="head"><h2>推荐歌单</h2><a href="/charts" onclick={(e) => linkClick(e, '/charts')}>换一批</a></div>
    <div class="rail">
      {#each data.playlists.slice(data.playlists.length > 8 ? 1 : 0) as p (p.id)}
        <div class="railItem">
          <Tile href={'/playlist/' + p.id} cover={p.cover} title={p.name} sub={p.playCount ? Math.round(p.playCount / 10000) + ' 万次播放' : ''} />
        </div>
      {/each}
    </div>
  </section>

  <section>
    <div class="head"><h2>新碟上架</h2></div>
    <div class="scroll">
      {#each data.albums as a (a.id)}
        <Tile href={'/album/' + a.id} cover={a.cover} title={a.name} sub={a.artist} />
      {/each}
    </div>
  </section>

  <section>
    <div class="head"><h2>榜单</h2><a href="/charts" onclick={(e) => linkClick(e, '/charts')}>全部</a></div>
    <div class="charts">
      {#each data.charts as c (c.id)}
        <a class="chart" href={'/charts/' + c.id} onclick={(e) => linkClick(e, '/charts/' + c.id)}>
          <img src={c.cover} alt="" loading="lazy" />
          <span><b>{c.name}</b><em>{c.updateFrequency}</em></span>
        </a>
      {/each}
    </div>
  </section>

  <section>
    <div class="head"><h2>新歌</h2><a href="/search" onclick={(e) => linkClick(e, '/search')}>去搜索</a></div>
    <div class="rows">
      {#each data.newsongs.slice(0, 4) as t, i (t.trackId)}
        <TrackRow track={t} index={i} rows={data.newsongs} section="home:newsongs" />
      {/each}
    </div>
  </section>

  {#if kg.length}
    <section>
      <div class="head">
        <h2>酷狗热歌</h2>
        <a href="/charts?source=kugou" onclick={(e) => linkClick(e, '/charts?source=kugou')}>查看全部</a>
      </div>
      <div class="rows">
        {#each kg.slice(0, 5) as t, i (t.trackId)}
          <TrackRow track={t} index={i} rows={kg} section="home:kugou-hot" />
        {/each}
      </div>
    </section>
  {/if}

  <section class="biliSection">
    <div class="head">
      <h2>B站音乐</h2>
      <div class="biliTools">
        <button class:on={biliTab === 'hot'} onclick={() => (biliTab = 'hot')}>热门</button>
        <button class:on={biliTab === 'foryou'} onclick={() => (biliTab = 'foryou')}>为你推荐</button>
        <button class:on={biliTab === 'feed'} onclick={() => (biliTab = 'feed')}>分区流</button>
        {#if biliTab === 'foryou'}
          <button onclick={() => void loadForYou(true)} disabled={biliBusy}>换一批</button>
        {:else if biliTab === 'feed'}
          <button onclick={() => void loadFeed(feedPage + 1)} disabled={biliBusy}>下一页</button>
        {:else}
          <a href="/charts?source=bilibili" onclick={(e) => linkClick(e, '/charts?source=bilibili')}>全部</a>
        {/if}
      </div>
    </div>
    {#if biliTab === 'feed'}
      {#if biliFeed.length}
        <div class="feedRail">
          {#each biliFeed as x, i (x.bvid + i)}
            <button class="feedCard" onclick={() => player.setQueue(biliFeed.map(biliToTrack), i, "home:bili-feed")}>
              <img src={biliCover(x.cover)} alt="" loading="lazy" />
              <span class="feedTitle">{x.title}</span>
              <span class="feedUp">{x.up}</span>
            </button>
          {/each}
        </div>
        <a class="feedMore" href="/bili" onclick={(e) => linkClick(e, '/bili')}>进入双列瀑布流 · 慢慢刷 ›</a>
      {:else}
        <div class="muted tiny">分区流加载中…</div>
      {/if}
    {:else}
      {@const biliRows = biliTab === 'hot' ? biliHot : (biliForYou?.tracks ?? [])}
      {#if biliRows.length}
        <div class="rows">
          {#each biliRows.slice(0, 6) as t, i (t.trackId)}
            <TrackRow track={t} index={i} rows={biliRows} section={"home:bili-" + biliTab} />
          {/each}
        </div>
        {#if biliTab === 'foryou'}
          <div class="hint muted tiny">{biliForYou?.basis === 'history' ? '基于你的最近播放' : '冷启动：来自音乐区热榜'} · 1–10 分钟 · 同 UP 最多 2 首</div>
        {/if}
      {:else}
        <div class="muted tiny">{biliBusy ? '加载中…' : '暂无数据'}</div>
      {/if}
    {/if}
  </section>

  <section>
    <div class="head"><h2>MV 精选</h2><a href="/mv" onclick={(e) => linkClick(e, '/mv')}>MV 分类墙</a></div>
    <div class="grid">
      {#each data.mvs as m (m.id)}
        <MvCard mv={m} />
      {/each}
    </div>
  </section>
{/if}

<style>
  section { margin-bottom: 18px; }
  .hero { position: relative; display: block; border-radius: 10px; overflow: hidden; margin-bottom: 14px; text-decoration: none; color: #fff; aspect-ratio: 16 / 9; }
  .hero img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .hero::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0) 32%, rgba(0,0,0,.62) 100%); }
  .heroText { position: absolute; left: 14px; right: 14px; bottom: 12px; display: grid; gap: 2px; z-index: 1; }
  .kicker { font-size: 10px; letter-spacing: .08em; opacity: .84; text-transform: uppercase; }
  .heroTitle { font-size: 18px; font-weight: 680; line-height: 1.25; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .heroSub { font-size: 11px; opacity: .82; }
  .rail { display: grid; grid-auto-flow: column; grid-auto-columns: 136px; gap: 10px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: none; }
  .rail::-webkit-scrollbar { display: none; }
  .railItem { min-width: 0; }
  .head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 8px; }
  h2 { font-size: 16px; margin: 0; letter-spacing: -0.01em; }
  .head a { font-size: 12px; color: var(--muted); text-decoration: none; }
  .rows { display: grid; gap: 1px; }
  .scroll { display: grid; grid-auto-flow: column; grid-auto-columns: 128px; gap: 10px; overflow-x: auto; padding-bottom: 4px; }
  .charts { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
  .chart { display: flex; gap: 8px; align-items: center; padding: 8px; border-radius: 8px; background: var(--surface); text-decoration: none; color: inherit; border: 1px solid var(--line); }
  .chart img { width: 44px; height: 44px; border-radius: 6px; object-fit: cover; }
  .chart span { display: grid; }
  .chart b { font-size: 13px; font-weight: 550; }
  .chart em { font-size: 11px; color: var(--muted); font-style: normal; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .skeleton { color: var(--muted); font-size: 13px; padding: 24px 0; }
  .tiny { font-size: 11px; }
  .biliTools { display: flex; align-items: center; gap: 3px; flex-wrap: nowrap; white-space: nowrap; }
  .biliTools button, .biliTools a, .biliSection .head h2 { flex: 0 0 auto; white-space: nowrap; }
  .biliTools button { font-size: 11px; padding: 3px 7px; border-radius: 999px; color: var(--muted); background: transparent; }
  .biliTools button.on { color: var(--text); background: var(--surface); box-shadow: var(--shadow); }
  .feedRail { display: grid; grid-auto-flow: column; grid-auto-columns: 180px; gap: 10px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: none; }
  .feedRail::-webkit-scrollbar { display: none; }
  .feedCard { display: grid; gap: 3px; min-width: 0; padding: 0; border: 0; background: transparent; text-align: left; border-radius: 8px; }
  .feedCard img { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 8px; background: var(--surface-2); }
  .feedMore { display: inline-block; margin-top: 8px; font-size: 12px; color: var(--accent); text-decoration: none; }
  .feedTitle { font-size: 12px; line-height: 1.3; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .feedUp { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hint { margin-top: 6px; }
  .banner { padding: 8px 12px; border-radius: 8px; font-size: 13px; margin-bottom: 8px; }
  .banner.bad { background: #fdecea; color: #a02718; }
  @media (min-width: 640px) { .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (min-width: 900px) { .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
</style>