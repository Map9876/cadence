<script lang="ts">
  import type { Track } from '../../lib/api';
  import { player, sectionOf } from '../../stores/player.svelte';
  import { versionTag } from '../../lib/group';
  import { library } from '../../stores/library.svelte';
  import { listenStats } from '../../stores/listenStats.svelte';
  import Icon from '../ui/Icon.svelte';

  let { track, index, rows, showIndex = true, section = '' }: { track: Track; index?: number; rows?: Track[]; showIndex?: boolean; section?: string } = $props();

  const active = $derived(player.current?.trackId === track.trackId);
  const tag = $derived(versionTag(track.title));
  const isVip = $derived(track.fee === 1 || track.fee === 8);
  const fav = $derived(library.isFavorite(track.trackId));
  // 纯色单字徽章：可分辨来源又不引入彩色 CDN logo，避免列表花哨
  const ORIGIN: Record<string, string> = {
    netease: '网', ne: '网', qq: 'Q', kugou: '酷', kg: '酷', bilibili: 'B', bili: 'B',
  };
  const originLabel = $derived(ORIGIN[track.origin] ?? '·');

  const fmt = (ms: number) => {
    const s = Math.max(0, Math.round(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };

  function play() {
    if (rows?.length) player.setQueue(rows, index ?? 0, section);
    else { listenStats.setSection(sectionOf(section)); void player.playTrack(track); }
  }
</script>

<div class="row" class:active>
  <button class="main" onclick={play} aria-label={'播放 ' + track.title}>
    {#if track.cover}
      <img class="cover" src={track.cover} alt="" loading="lazy" />
    {:else if showIndex && index !== undefined}
      <span class="idx">{String(index + 1).padStart(2, '0')}</span>
    {/if}
    <span class="meta">
      <span class="title">{track.title}{#if tag}<span class="tag">{tag}</span>{/if}</span>
      <span class="sub"><span class="obadge" title={track.origin}>{originLabel}</span>{track.artist}{track.album ? ' · ' + track.album : ''}</span>
    </span>
  </button>
  <span class="tail">
    {#if active && player.state === 'ready' && player.unlock}
      <span class="pill ok">{player.unlock.strategy === 'unm' ? '已解锁' : '官方'}</span>
    {:else if active && player.state === 'resolving'}
      <span class="pill">寻找音源…</span>
    {:else if active && player.state === 'failed'}
      <span class="pill bad">无音源</span>
    {/if}
    {#if isVip}<span class="pill warn">VIP</span>{/if}
    <button class="heart" class:on={fav} onclick={(e) => { e.stopPropagation(); library.toggleFavorite(track); }} aria-label={fav ? '取消收藏' : '收藏'}>
      <Icon name={fav ? 'heartFill' : 'heart'} size={15} />
    </button>
    <span class="dur">{fmt(track.durationMs)}</span>
  </span>
</div>

<style>
  .row { display: flex; align-items: center; gap: 8px; border-radius: 8px; padding: 0 6px; }
  /* 列表行：大封面 + 小缝（用户要求） */
  .row:hover { background: var(--surface); }
  .row.active { background: var(--surface); box-shadow: var(--shadow); }
  .main { display: flex; align-items: center; gap: 8px; flex: 1 1 auto; min-width: 0; background: transparent; border: 0; border-radius: 8px; padding: 5px 4px; text-align: left; cursor: pointer; }
  .idx { width: 56px; flex: 0 0 auto; text-align: center; font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .cover { width: 56px; height: 56px; border-radius: 8px; object-fit: cover; flex: 0 0 auto; background: var(--surface-2); }
  .meta { display: grid; min-width: 0; }
  .title { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: flex; align-items: center; gap: 6px; }
  .tag { font-size: 10px; color: var(--warn); border: 1px solid color-mix(in srgb, var(--warn) 35%, transparent); border-radius: 4px; padding: 0 4px; }
  .sub { font-size: 12px; line-height: 1.25; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .obadge { display: inline-grid; place-items: center; width: 14px; height: 14px; margin-right: 5px;
            border-radius: 50%; background: var(--surface-2); color: var(--muted);
            font-size: 9px; line-height: 1; vertical-align: middle; }
  .tail { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
  .dur { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .heart { background: transparent; border: 0; padding: 2px 4px; line-height: 1; color: var(--muted); cursor: pointer; display: grid; place-items: center; }
  .heart.on { color: var(--accent); }
  @media (min-width: 768px) {
    .cover { width: 64px; height: 64px; }
    .idx { width: 64px; }
    .main { padding: 6px 6px; }
  }
</style>