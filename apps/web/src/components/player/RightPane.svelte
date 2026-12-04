<script lang="ts">
  import { player } from '../../stores/player.svelte';
  import { ui } from '../../stores/ui.svelte';
  import Icon from '../ui/Icon.svelte';
  import LyricsPanel from './LyricsPanel.svelte';

  const pct = $derived(player.duration > 0 ? (player.position / player.duration) * 100 : 0);
  const fmt = (s: number) => {
    if (!Number.isFinite(s) || s <= 0) return '0:00';
    return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  };
  function onBar(e: MouseEvent) {
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    player.seekTo((e.clientX - r.left) / r.width);
  }
</script>

<aside class="pane">
  {#if player.current}
    <div class="head">
      <span class="label">正在播放</span>
      <button class="icon" onclick={() => ui.openNowPlaying()} aria-label="全屏"><Icon name="chevronDown" size={14} /></button>
    </div>

    <div class="coverWrap">
      {#if player.current.cover}<img src={player.current.cover} alt="" />{:else}<div class="ph"></div>{/if}
    </div>

    <div class="titles">
      <div class="title">{player.current.title}</div>
      <div class="artist">{player.current.artist}</div>
      {#if player.unlock}
        <div class="badges metaRow">
          <span class="pill ok">{player.unlock.strategy === 'unm' ? '解锁 ' + player.unlock.provider : '官方音源'}</span>
          {#if player.unlock.actualBr}<span class="pill">{Math.round(player.unlock.actualBr / 1000)}k</span>{/if}
        </div>
      {/if}
    </div>

    <div class="seek" onclick={onBar} role="presentation">
      <div class="track"><div class="fill" style={'width:' + pct + '%'}></div></div>
      <div class="times"><span>{fmt(player.position)}</span><span>{fmt(player.duration)}</span></div>
    </div>

    <div class="lyric">
      <LyricsPanel />
    </div>

    <div class="controls">
      <button
        class="shuffle"
        class:on={player.shuffle}
        onclick={() => player.toggleShuffle()}
        aria-pressed={player.shuffle}
        aria-label={player.shuffle ? '关闭随机播放' : '开启随机播放'}
        title="随机播放：整轮不重复，可回溯"
      ><Icon name="shuffle" size={14} /></button>
      <div class="transport">
        <button onclick={() => player.prev()} aria-label="上一首"><Icon name="prev" size={20} /></button>
        <button class="main" onclick={() => player.toggle()} aria-label="播放/暂停">
          <Icon name={player.playing ? 'pause' : 'play'} size={20} />
        </button>
        <button onclick={() => player.next()} aria-label="下一首"><Icon name="next" size={20} /></button>
      </div>
    </div>
  {:else}
    <div class="empty">
      <div class="emptyTitle">还没有播放</div>
      <div class="muted">从首页或搜索挑一首开始</div>
    </div>
  {/if}
</aside>

<style>
  /* 底部给常驻播放条留位，否则两行控件会被 fixed 播放条盖住 */
  .pane { display: flex; flex-direction: column; gap: 10px; padding: 12px 12px 64px; height: 100%; min-height: 0; }
  .head { display: flex; align-items: center; justify-content: space-between; }
  .label { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
  .icon { background: transparent; border: 0; color: var(--muted); padding: 2px; transform: rotate(180deg); }
  .coverWrap { display: grid; place-items: center; }
  .coverWrap img { width: min(100%, 190px); aspect-ratio: 1; object-fit: cover; border-radius: 10px; box-shadow: var(--shadow); }
  .ph { width: min(100%, 190px); aspect-ratio: 1; border-radius: 10px; background: var(--surface-2); }
  .titles { display: grid; gap: 2px; }
  .title { font-size: 17px; font-weight: 640; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .artist { font-size: 13px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .seek { cursor: pointer; }
  .track { height: 4px; background: rgba(0,0,0,.1); border-radius: 2px; overflow: hidden; }
  .fill { height: 100%; background: var(--accent); }
  .times { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); margin-top: 2px; font-variant-numeric: tabular-nums; }
  .lyric { flex: 1 1 auto; min-height: 0; }
  .controls { display: grid; gap: 2px; }
  .shuffle { justify-self: center; background: transparent; border: 0; color: var(--muted); display: grid; place-items: center; padding: 3px 10px; }
  .shuffle.on { color: var(--accent); }
  .transport { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
  .transport button { background: transparent; border: 0; color: var(--text); display: grid; place-items: center; padding: 6px; }
  .transport button:first-child { grid-column: 1; justify-self: center; }
  .transport button:last-child { grid-column: 3; justify-self: center; }
  .transport .main { grid-column: 2; justify-self: center; width: 46px; height: 46px; border-radius: 50%; background: var(--accent); color: #fff; padding: 0; }
  .empty { margin: auto; text-align: center; display: grid; gap: 4px; }
  .emptyTitle { font-size: 14px; }
</style>