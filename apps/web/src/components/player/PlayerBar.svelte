<script lang="ts">
  import { player } from '../../stores/player.svelte';
  import { ui } from '../../stores/ui.svelte';
  import Icon from '../ui/Icon.svelte';

  const pct = $derived(player.duration > 0 ? (player.position / player.duration) * 100 : 0);
  const fmt = (s: number) => {
    if (!Number.isFinite(s) || s <= 0) return '0:00';
    return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  };
  function onBarClick(e: MouseEvent) {
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    player.seekTo((e.clientX - r.left) / r.width);
  }
</script>

{#if player.current}
  <div class="bar playerBar">
    <button class="info" onclick={() => ui.openNowPlaying()} aria-label="打开播放页">
      {#if player.current.cover}
        <img class="thumb" src={player.current.cover} alt="" />
      {:else}
        <span class="thumb ph"></span>
      {/if}
      <span class="texts">
        <span class="title">{player.current.title}</span>
        <span class="sub metaRow">
          <span class="grow">{player.current.artist}</span>
          {#if ui.locked}<span class="lockMark" title="播放页已锁定"><Icon name="lock" size={10} /></span>{/if}
          {#if player.state === 'resolving'}
            <span class="pill">寻找音源…</span>
          {:else if player.state === 'ready' && player.unlock}
            <span class="pill ok">{player.unlock.strategy === 'unm' ? '解锁 ' + player.unlock.provider : '官方'}</span>
          {:else if player.state === 'failed'}
            <span class="pill bad">无音源</span>
          {/if}
        </span>
      </span>
    </button>

    <div class="dock">
      <button class="main" onclick={() => player.toggle()} aria-label={player.playing ? '暂停' : '播放'}>
        <span class="pp" class:play={!player.playing}><Icon name={player.playing ? 'pause' : 'play'} size={18} /></span>
      </button>
    </div>

    <div class="progress" onclick={onBarClick} role="presentation">
      <div class="track"><div class="fill" style={'width:' + pct + '%'}></div></div>
      <div class="times"><span>{fmt(player.position)}</span><span>{fmt(player.duration)}</span></div>
    </div>
  </div>
{/if}

<style>
  /* 凹形细条：左侧封面比条子高，中间/右侧压低 */
  .bar {
    position: fixed; left: 8px; right: 8px; bottom: calc(46px + env(safe-area-inset-bottom));
    z-index: 50; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center;
    column-gap: 8px; row-gap: 0;
    padding: 4px 8px 3px; min-height: 48px;
    background: var(--surface); border-radius: 12px;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.04);
    border: 1px solid var(--line);
    overflow: visible;
  }
  .info { display: flex; align-items: center; gap: 8px; background: transparent; border: 0; padding: 0; min-width: 0; text-align: left; cursor: pointer; }
  .thumb {
    width: 56px; height: 56px; border-radius: 10px; object-fit: cover; flex: 0 0 auto;
    background: var(--surface-2); margin: -12px 0 -10px -4px;   /* 凸出条顶，形成凹形 */
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  }
  .texts { display: grid; min-width: 0; gap: 1px; }
  .title { font-size: 13px; line-height: 1.15; font-weight: 560; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sub { font-size: 11px; line-height: 1.15; color: var(--muted); }
  .lockMark { display: inline-grid; place-items: center; color: var(--accent); flex: 0 0 auto; }

  .dock { width: 44px; display: grid; place-items: center; }
  .main { width: 38px; height: 38px; padding: 0; border-radius: 50%; background: var(--accent); color: #fff;
          border: 0; display: grid; place-items: center; line-height: 0; }
  .main .pp { display: grid; place-items: center; width: 18px; height: 18px; }
  .main .pp.play { transform: translateX(0.4px); }

  .progress { grid-column: 1 / -1; cursor: pointer; padding-top: 2px; }
  .track { height: 2px; background: rgba(0, 0, 0, 0.08); border-radius: 2px; overflow: hidden; }
  .fill { height: 100%; background: var(--accent); }
  .times { display: none; justify-content: space-between; font-size: 10px; color: var(--muted); margin-top: 2px; font-variant-numeric: tabular-nums; }

  @media (min-width: 768px) {
    .bar { left: 0; right: 0; bottom: 0; border-radius: 0; border: 0; border-top: 1px solid var(--line);
           padding: 6px 18px 4px; box-shadow: none; }
    .thumb { width: 52px; height: 52px; margin: 0; }
    .times { display: none; }
    .dock { width: 56px; }
    .main { width: 42px; height: 42px; }
  }
</style>