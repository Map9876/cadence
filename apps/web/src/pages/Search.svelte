<script lang="ts">
  import { api } from '../lib/api';
  import type { Track, MvItem, AlbumItem, PlaylistItem } from '../lib/api';
  import { groupVersions } from '../lib/group';
  import type { VersionGroup } from '../lib/group';
  import TrackRow from '../components/media/TrackRow.svelte';
  import MvCard from '../components/media/MvCard.svelte';
  import Tile from '../components/media/Tile.svelte';
  import Icon from '../components/ui/Icon.svelte';
  import { onMount } from 'svelte';

  type Tab = 'song' | 'artist' | 'album' | 'playlist' | 'mv';
  const SOURCES: [string, string][] = [['netease', '网易'], ['qq', 'QQ'], ['kugou', '酷狗'], ['bilibili', 'B站']];
  const TABS: { key: Tab; label: string }[] = [
    { key: 'song', label: '单曲' }, { key: 'artist', label: '歌手' },
    { key: 'album', label: '专辑' }, { key: 'playlist', label: '歌单' }, { key: 'mv', label: 'MV' },
  ];

  let q = $state('海阔天空 Beyond');
  let tab = $state<Tab>('song');
  let source = $state<'netease' | 'qq' | 'kugou' | 'bilibili'>('netease');
  const pickSource = (k: string) => {
    source = k as 'netease' | 'qq' | 'kugou' | 'bilibili';
    if (source === 'bilibili') tab = 'song';
    void run();
  };
  let loading = $state(false);
  let error = $state('');

  let tracks = $state<Track[]>([]);
  let artists = $state<{ id: number; name: string; avatar: string; albumSize: number }[]>([]);
  let albums = $state<AlbumItem[]>([]);
  let playlists = $state<PlaylistItem[]>([]);
  let mvs = $state<MvItem[]>([]);
  let expanded = $state<Record<string, boolean>>({});

  let history = $state<string[]>((() => { try { return JSON.parse(localStorage.getItem('cadence.searchHistory') ?? '[]'); } catch { return []; } })());
  const groups = $derived<VersionGroup<Track>[]>(groupVersions(tracks));

  // 输入建议：历史匹配 + 轻量联想（只取歌名/艺人，不做完整解析，避免限流）
  let suggestions = $state<{ title: string; artist: string }[]>([]);
  let suggestOpen = $state(false);
  let suggestTimer: ReturnType<typeof setTimeout> | null = null;
  let inputEl = $state<HTMLInputElement | null>(null);

  function closeSuggest() { suggestOpen = false; }

  function onInput() {
    if (suggestTimer) clearTimeout(suggestTimer);
    const k = q.trim();
    if (!k) { suggestions = []; suggestOpen = false; return; }
    const hist = history.filter((h) => h.toLowerCase().includes(k.toLowerCase())).slice(0, 4).map((h) => ({ title: h, artist: '历史搜索' }));
    suggestions = hist;
    suggestOpen = true;
    suggestTimer = setTimeout(async () => {
      try {
        const d = await fetch('/api/search?q=' + encodeURIComponent(k) + '&type=song&limit=6&source=' + source).then((r) => r.json());
        if (d.ok) {
          const rows = (d.data.tracks ?? []).map((t: Track) => ({ title: t.title, artist: t.artist }));
          // 保留历史项在前，联想去重
          const seen = new Set(hist.map((h) => h.title));
          suggestions = [...hist, ...rows.filter((r: { title: string }) => !seen.has(r.title))].slice(0, 8);
        }
      } catch { /* 建议失败不影响搜索 */ }
    }, 350);
  }

  function chooseSuggest(s: { title: string; artist: string }) {
    q = s.title;
    closeSuggest();
    void run(s.title);
  }

  async function run(keyword?: string, nextTab?: Tab) {
    const k = (keyword ?? q).trim();
    if (!k) return;
    q = k;
    if (nextTab) tab = nextTab;
    loading = true; error = '';
    try {
      const t = nextTab ?? tab;
      if (t === 'song') {
        const d = await fetch('/api/search?q=' + encodeURIComponent(k) + '&type=song&limit=40&source=' + source).then((r) => r.json());
        if (!d.ok) throw new Error(d.code); tracks = d.data.tracks;
      } else if (t === 'artist') {
        const d = await fetch('/api/search?q=' + encodeURIComponent(k) + '&type=artist').then((r) => r.json());
        artists = d.ok ? d.data.artists : [];
      } else if (t === 'album') {
        const d = await fetch('/api/search?q=' + encodeURIComponent(k) + '&type=album').then((r) => r.json());
        albums = d.ok ? d.data.albums : [];
      } else if (t === 'playlist') {
        const d = await fetch('/api/search?q=' + encodeURIComponent(k) + '&type=playlist').then((r) => r.json());
        playlists = d.ok ? d.data.playlists : [];
      } else {
        const d = await fetch('/api/search?q=' + encodeURIComponent(k) + '&type=mv').then((r) => r.json());
        mvs = d.ok ? d.data.mvs : [];
      }
      history = [k, ...history.filter((x) => x !== k)].slice(0, 8);
      localStorage.setItem('cadence.searchHistory', JSON.stringify(history));
    } catch (e) {
      error = e instanceof Error ? e.message : '搜索失败';
    } finally { loading = false; }
  }

  // 搜索历史只在用户真正发起搜索（回车 / 点按钮 / 点建议 / 点 tab）时写入，
  // 不能追踪 q——否则每删一个字都会触发一次 run 并把残留关键词存进历史。
  onMount(() => { void run(); });
</script>

<div class="searchBarWrap">
  <div class="searchbar">
    <input type="text" bind:this={inputEl} bind:value={q} oninput={onInput} onfocus={() => { if (suggestions.length) suggestOpen = true; }}
      onkeydown={(e) => { if (e.key === 'Enter') { closeSuggest(); run(); } if (e.key === 'Escape') closeSuggest(); }}
      placeholder="搜索歌曲 / 歌手 / 专辑 / 歌单 / MV" autocomplete="off" />
    <button class="primary" onclick={() => { closeSuggest(); void run(); }} disabled={loading}>{loading ? '…' : '搜索'}</button>
  </div>
  {#if suggestOpen && suggestions.length}
    <div class="suggest" role="listbox" aria-label="搜索建议">
      {#each suggestions as s (s.title + s.artist)}
        <button role="option" aria-selected="false" onclick={() => chooseSuggest(s)}>
          <Icon name="search" size={13} />
          <span class="sTitle">{s.title}</span><span class="sArtist">{s.artist}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>

{#if history.length}
  <div class="history">
    {#each history as h (h)}<button class="chip" onclick={() => run(h)}>{h}</button>{/each}
  </div>
{/if}

<div class="sources">
  {#each SOURCES as [k, label] (k)}
    <button class="src" class:on={source === k} onclick={() => pickSource(k)}>{label}</button>
  {/each}
</div>

<div class="tabs">
  {#each TABS as t (t.key)}
    <button
      class:on={tab === t.key}
      class:disabledTab={source === 'bilibili' && t.key !== 'song'}
      disabled={source === 'bilibili' && t.key !== 'song'}
      title={source === 'bilibili' && t.key !== 'song' ? 'B站音源仅支持单曲搜索' : ''}
      onclick={() => run(undefined, t.key)}
    >{t.label}</button>
  {/each}
</div>

{#if error}<div class="banner bad">{error}</div>{/if}

{#if tab === 'song'}
  <div class="list">
    {#each groups as g (g.key)}
      <TrackRow track={g.main} rows={tracks} index={tracks.findIndex((x) => x.trackId === g.main.trackId)} />
      {#if g.rest.length}
        <button class="more" onclick={() => (expanded = { ...expanded, [g.key]: !expanded[g.key] })}>
          {expanded[g.key] ? '收起' : '+' + g.rest.length + ' 个版本'}
        </button>
        {#if expanded[g.key]}
          <div class="subrows">
            {#each g.rest as t (t.trackId)}
              <TrackRow track={t} rows={tracks} index={tracks.findIndex((x) => x.trackId === t.trackId)} />
            {/each}
          </div>
        {/if}
      {/if}
    {/each}
  </div>
{:else if tab === 'artist'}
  <div class="grid">
    {#each artists as a (a.id)}<Tile href={'/artist/' + a.id} cover={a.avatar} title={a.name} sub={a.albumSize + ' 张专辑'} round />{/each}
  </div>
{:else if tab === 'album'}
  <div class="grid">
    {#each albums as a (a.id)}<Tile href={'/album/' + a.id} cover={a.cover} title={a.name} sub={a.artist} />{/each}
  </div>
{:else if tab === 'playlist'}
  <div class="grid">
    {#each playlists as p (p.id)}<Tile href={'/playlist/' + p.id} cover={p.cover} title={p.name} sub={p.creator} />{/each}
  </div>
{:else}
  <div class="grid mv">
    {#each mvs as m (m.id)}<MvCard mv={m} />{/each}
  </div>
{/if}

{#if !loading && !tracks.length && !artists.length && !albums.length && !playlists.length && !mvs.length}
  <div class="muted">没有结果</div>
{/if}

<style>
  .searchBarWrap { position: relative; margin-bottom: 10px; }
  .searchbar { display: flex; gap: 8px; margin: 4px 0; }
  .suggest { position: absolute; inset-inline: 0; top: 100%; z-index: 30; background: var(--surface);
             border: 1px solid var(--line); border-radius: 10px; box-shadow: var(--shadow);
             padding: 4px; display: grid; gap: 2px; max-block-size: 46vh; overflow-y: auto; overscroll-behavior: contain; }
  .suggest button { display: flex; align-items: center; gap: 8px; text-align: left; padding: 8px 10px;
                    border: 0; background: transparent; border-radius: 6px; font-size: 13px; color: var(--text); }
  .suggest button:hover { background: var(--surface-2); }
  .suggest .sTitle { min-width: 0; flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .suggest .sArtist { flex: 0 0 auto; max-width: 40%; font-size: 11px; color: var(--muted);
                      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .searchbar input { flex: 1 1 auto; min-width: 0; }
  .history { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
  .chip { font-size: 12px; padding: 4px 10px; border-radius: 999px; background: var(--surface); }
  .sources { display: flex; gap: 6px; margin-bottom: 6px; }
  .src { font-size: 11px; padding: 3px 10px; border-radius: 999px; background: transparent; color: var(--muted); }
  .src.on { background: var(--surface); color: var(--text); box-shadow: var(--shadow); }
  .tabs { display: flex; gap: 6px; margin-bottom: 10px; flex-wrap: wrap; }
  .tabs button { font-size: 12px; padding: 5px 12px; border-radius: 999px; }
  .tabs button.on { background: var(--text); color: #fff; border-color: var(--text); }
  .tabs button.disabledTab { opacity: .4; }
  .list { display: grid; gap: 1px; }
  .more { justify-self: start; margin: -2px 0 4px 44px; font-size: 11px; padding: 3px 9px; border-radius: 999px; color: var(--warn); border-color: color-mix(in srgb, var(--warn) 30%, transparent); background: transparent; }
  .subrows { display: grid; gap: 1px; padding-left: 12px; border-left: 2px solid var(--line); margin-left: 22px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .grid.mv { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .banner.bad { background: #fdecea; color: #a02718; padding: 8px 12px; border-radius: 10px; font-size: 13px; margin-bottom: 8px; }
  @media (min-width: 640px) { .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } .grid.mv { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (min-width: 900px) { .grid { grid-template-columns: repeat(6, minmax(0, 1fr)); } .grid.mv { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
</style>