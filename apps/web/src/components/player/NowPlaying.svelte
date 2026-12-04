<script lang="ts">
  import { player } from '../../stores/player.svelte';
  import { ui } from '../../stores/ui.svelte';
  import { library } from '../../stores/library.svelte';
  import LyricsPanel from './LyricsPanel.svelte';
  import QueuePanel from './QueuePanel.svelte';
  import Drawer from '../ui/Drawer.svelte';
  import Icon from '../ui/Icon.svelte';

  let tab = $state<'lyric' | 'queue'>('lyric');
  let more = $state(false);
  // 全屏字幕：看词/练唱模式，暂停时也能停在字幕页
  let lyricsOpen = $state(false);
  let fullLyrics: any = $state(null);
  function openLyrics() {
    lyricsOpen = true;
    requestAnimationFrame(() => {
      fullLyrics?.locateNow(true);
      requestAnimationFrame(() => fullLyrics?.locateNow(true));
    });
    setTimeout(() => fullLyrics?.locateNow(true), 520);
  }
  let slideEl = $state<HTMLElement | null>(null);
  const locked = $derived(ui.locked);

  let sleepUntil = $state(0);
  let sleepLabel = $state('');
  let sleepTimer: ReturnType<typeof setInterval> | null = null;

  const pct = $derived(player.duration > 0 ? (player.position / player.duration) * 100 : 0);
  const fav = $derived(player.current ? library.isFavorite(player.current.trackId) : false);
  const running = $derived(player.playing);

  const fmt = (s: number) => {
    if (!Number.isFinite(s) || s <= 0) return '0:00';
    return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  };



  // 切到歌词时，从上往下推入（连贯动画）
  $effect(() => {
    void tab; void running;
    const el = slideEl;
    if (!el) return;
    el.animate(
      [{ transform: 'translateY(24px)', opacity: 0.4 }, { transform: 'translateY(0px)', opacity: 1 }],
      { duration: 280, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' },
    );
  });

  // 打开播放页时用 audio 的真实时间校准进度与歌词，不再显示旧位置
  $effect(() => { if (ui.nowPlaying) player.syncNow(); });

  function setSleep(minutes: number) {
    if (sleepTimer) { clearInterval(sleepTimer); sleepTimer = null; }
    if (!minutes) { sleepUntil = 0; sleepLabel = ''; return; }
    sleepUntil = Date.now() + minutes * 60_000;
    const tick = () => {
      const left = sleepUntil - Date.now();
      if (left <= 0) {
        player.audio?.pause();
        sleepUntil = 0; sleepLabel = '';
        if (sleepTimer) { clearInterval(sleepTimer); sleepTimer = null; }
        return;
      }
      const s = Math.ceil(left / 1000);
      sleepLabel = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    };
    tick();
    sleepTimer = setInterval(tick, 1000);
  }
  $effect(() => () => { if (sleepTimer) clearInterval(sleepTimer); });

  function onBar(e: MouseEvent) {
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    player.seekTo((e.clientX - r.left) / r.width);
  }
</script>

<svelte:window onclick={(e) => {
  if (!more) return;
  const t = e.target as HTMLElement;
  if (t.closest('.tools') || t.closest('.moreBtn')) return;
  more = false;
}} />

<Drawer
  bind:open={ui.nowPlaying}
  onclose={() => (ui.nowPlaying = false)}
  label="正在播放"
  maxWidth={560}
  lockable
  locked={locked}
  scrollSelector=".panel"
  sheetHeight="100dvh"
>
  {#if player.current}
    <div class="np">
      <div class="topline">
        <span class="t">{player.current.title}</span>
        <div class="acts">
          <button class="textBtn" onclick={openLyrics} aria-label="展开全屏字幕">歌词 ↑</button>
          <button class="iconBtn" class:on={fav} onclick={() => library.toggleFavorite(player.current!)} aria-label="收藏">
            <Icon name={fav ? 'heartFill' : 'heart'} size={18} />
          </button>
          <button class="iconBtn lockBtn" class:on={locked} onclick={() => ui.setLocked(!ui.locked)} aria-label={locked ? '解锁' : '锁定'}>
            <Icon name={locked ? 'lock' : 'lockOpen'} size={20} />
          </button>
        </div>
      </div>

      <!-- 暂停态：保留大封面 + 高斯模糊；封面点继续，歌词条点上弹全屏字幕 -->
      {#if !running}
        <div class="paused">
          {#if player.current.cover}
            <span class="blurBg" style={'background-image:url(' + player.current.cover + ')'}></span>
          {/if}
          <button class="coverHit" onclick={() => player.toggle()} aria-label="继续播放">
            {#if player.current.cover}
              <img class="bigCover" src={player.current.cover} alt="" />
            {:else}
              <span class="bigCover ph"></span>
            {/if}
            <span class="pTitle">{player.current.title}</span>
            <span class="pArtist">{player.current.artist}</span>
            <span class="pHint">轻点封面继续播放</span>
          </button>
          <button class="lyricEntry" onclick={openLyrics} aria-label="展开全屏字幕看歌词">
            <span class="leIcon">↑</span>
            <span class="leText"><b>看歌词 · 练唱</b><em>展开全屏字幕，暂停也能对着唱</em></span>
            <span class="leArrow">›</span>
          </button>
        </div>
      {/if}

      <div class="panelBox" class:dim={!running} class:locked>
        <div class="lyricSlide" bind:this={slideEl}>
          {#if tab === 'lyric'}<LyricsPanel />{:else}<QueuePanel />{/if}
        </div>
      </div>

      <div class="npDock">
        <div class="progress" onclick={onBar} role="presentation">
          <div class="track"><div class="fill" style={'width:' + pct + '%'}></div></div>
          <div class="times"><span>{fmt(player.position)}</span><span>{fmt(player.duration)}</span></div>
        </div>

        <div class="row">
          <button class="side" onclick={() => (tab = tab === 'lyric' ? 'queue' : 'lyric')}>
            {tab === 'lyric' ? '队列' : '歌词'}
          </button>
          <button class="main" onclick={() => player.toggle()} aria-label={running ? '暂停' : '播放'}>
            <Icon name={running ? 'pause' : 'play'} size={22} />
          </button>
          <button class="side moreBtn" onclick={(e) => { e.stopPropagation(); more = !more; }} aria-label="更多">
            <Icon name="more" size={18} />
          </button>
        </div>

        {#if more}
          <div class="tools" role="dialog">
            <label class="tool">
              <span>倍速</span>
              <select value={String(player.rate)} onchange={(e) => player.setRate(Number((e.target as HTMLSelectElement).value))}>
                <option value="0.75">0.75×</option>
                <option value="1">1×</option>
                <option value="1.25">1.25×</option>
                <option value="1.5">1.5×</option>
              </select>
            </label>
            <label class="tool grow">
              <span>音量</span>
              <input type="range" min="0" max="1" step="0.05" value={player.volume}
                     oninput={(e) => player.setVolume(Number((e.target as HTMLInputElement).value))} />
            </label>
            {#if sleepLabel}
              <button class="chip" onclick={() => setSleep(0)}>定时 {sleepLabel} · 取消</button>
            {:else}
              <button class="chip" onclick={() => setSleep(15)}>15 分钟</button>
              <button class="chip" onclick={() => setSleep(30)}>30 分钟</button>
            {/if}
            <span class="src">
              {player.unlock ? (player.unlock.strategy === 'unm' ? '解锁 ' + player.unlock.provider : '官方音源') : '—'}
              {#if player.unlock?.actualBr} · {Math.round(player.unlock.actualBr / 1000)}k{/if}
            </span>
          </div>
        {/if}

        {#if player.state === 'failed'}
          <div class="failLine">这首暂时没有可用音源 · 点播放键重试</div>
        {/if}
      </div>
    </div>

    <!-- 全屏字幕：上弹堆叠动画；暂停时不关闭，方便看词/练唱 -->
    {#if lyricsOpen}
      <div class="lyricsOverlay" role="dialog" aria-label="全屏字幕">
        <div class="loHead">
          <button class="loClose" onclick={() => (lyricsOpen = false)} aria-label="收起字幕">↓ 收起</button>
          <span class="loTitle">{player.current.title} · {player.current.artist}</span>
          <button class="iconBtn lockBtn" class:on={locked} onclick={() => ui.setLocked(!ui.locked)} aria-label={locked ? '解锁' : '锁定'}>
            <Icon name={locked ? 'lock' : 'lockOpen'} size={20} />
          </button>
        </div>
        <div class="loBody"><LyricsPanel full bind:this={fullLyrics} /></div>
        <div class="loDock">
          <button class="loSide" onclick={() => player.prev()} aria-label="上一首"><Icon name="prev" size={20} /></button>
          <button class="loMain" onclick={() => player.toggle()} aria-label={running ? '暂停' : '播放'}>
            <Icon name={running ? 'pause' : 'play'} size={22} />
          </button>
          <button class="loSide" onclick={() => player.next()} aria-label="下一首"><Icon name="next" size={20} /></button>
        </div>
      </div>
    {/if}
  {/if}
</Drawer>

<style>
  .np { display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; padding: 10px 18px calc(10px + env(safe-area-inset-bottom)); gap: 6px; }

  .topline { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .t { flex: 1 1 auto; min-width: 0; font-size: 13px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .acts { display: flex; gap: 2px; flex: 0 0 auto; }
  .iconBtn { background: transparent; border: 0; color: var(--muted); padding: 4px; display: grid; place-items: center; }
  .iconBtn.on { color: var(--accent); }
  .textBtn { background: transparent; border: 0; color: var(--muted); font-size: 12px; padding: 6px 8px; }
  /* 锁按钮放大到 40px 热区，原来 4px padding + 16px 图标太小按不到 */
  .iconBtn.lockBtn { flex: 0 0 auto; min-width: 40px; min-height: 40px; padding: 9px; }

  /* 暂停态 */
  .paused {
    position: relative; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 10px;
    background: transparent; overflow: hidden; border-radius: 14px;
  }
  .coverHit {
    display: grid; place-items: center; gap: 4px; width: 100%;
    background: transparent; border: 0; padding: 0;
  }
  .blurBg {
    position: absolute; inset: -40px; background-size: cover; background-position: center;
    filter: blur(48px) brightness(0.62); transform: scale(1.15); z-index: 0;
  }
  .bigCover {
    position: relative; z-index: 1; width: min(62vw, 46vh, 320px); aspect-ratio: 1; object-fit: cover;
    border-radius: 16px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
    animation: pop 260ms cubic-bezier(0.22, 0.61, 0.36, 1);
  }
  .bigCover.ph { background: var(--surface-2); }
  @keyframes pop {
    from { transform: scale(0.94); opacity: 0; }
    to { transform: scale(1); opacity: 1; }
  }
  .pTitle { position: relative; z-index: 1; margin-top: 12px; font-size: 18px; font-weight: 640; color: #fff; max-width: 76vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pArtist { position: relative; z-index: 1; font-size: 13px; color: rgba(255,255,255,.78); }
  .pHint { position: relative; z-index: 1; margin-top: 6px; font-size: 11px; color: rgba(255,255,255,.6); }
  .lyricEntry {
    position: relative; z-index: 2; display: flex; align-items: center; gap: 10px;
    width: min(66%, 300px); align-self: flex-start; margin-left: 0; padding: 10px 14px; border-radius: 12px;
    background: rgba(255, 255, 255, .14); border: 1px solid rgba(255, 255, 255, .26);
    color: #fff; text-align: left; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  }
  .leIcon { font-size: 17px; line-height: 1; opacity: .9; }
  .leText { display: grid; min-width: 0; gap: 1px; }
  .leText b { font-size: 13px; font-weight: 600; }
  .leText em { font-size: 11px; font-style: normal; opacity: .72; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .leArrow { margin-left: auto; font-size: 18px; opacity: .8; }

  .panelBox { flex: 1 1 auto; min-height: 0; overflow: hidden; }
  .panelBox.dim { display: none; }
  .lyricSlide { height: 100%; will-change: transform, opacity; }
  .panelBox.locked :global(.panel li button) { pointer-events: none; }

  .npDock { position: relative; flex: 0 0 auto; display: grid; gap: 4px; padding-top: 2px; }
  .progress { cursor: pointer; }
  .track { height: 3px; background: rgba(0, 0, 0, 0.1); border-radius: 2px; overflow: hidden; }
  .fill { height: 100%; background: var(--accent); }
  .times { display: flex; justify-content: space-between; font-size: 10px; color: var(--muted); margin-top: 2px; font-variant-numeric: tabular-nums; }

  .row { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
  .row .side { background: transparent; border: 0; color: var(--muted); font-size: 12px; padding: 6px; display: grid; place-items: center; }
  .row .side:first-child { justify-self: start; }
  .row .side:last-child { justify-self: end; }
  .row .main { grid-column: 2; justify-self: center; width: 46px; height: 46px; padding: 0; border-radius: 50%;
               background: var(--accent); color: #fff; border: 0; display: grid; place-items: center; }

  .tools {
    position: absolute; right: 14px; bottom: 74px; width: min(260px, 78vw); z-index: 5;
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
    padding: 12px; border-radius: 14px; background: var(--surface);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18), 0 2px 6px rgba(0, 0, 0, 0.06);
    border: 1px solid var(--line);
    animation: popIn 180ms cubic-bezier(0.22, 0.61, 0.36, 1);
  }
  @keyframes popIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
  .tool { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--muted); }
  .tool.grow { flex: 1 1 110px; }
  .tool select { font-size: 11px; border: 1px solid var(--line); border-radius: 999px; padding: 2px 6px; background: var(--surface); }
  .tool input { width: 84px; }
  .chip { font-size: 11px; padding: 3px 9px; border-radius: 999px; background: transparent; color: var(--muted); }
  .src { font-size: 10px; color: var(--muted); margin-left: auto; }
  .failLine { font-size: 11px; color: var(--accent); }

  /* 全屏字幕浮层：整页上弹，暂停不关闭 */
  .lyricsOverlay {
    position: fixed; inset: 0; z-index: 85; display: flex; flex-direction: column;
    overscroll-behavior: contain; touch-action: pan-y;
    background: var(--surface); animation: sheetUp 360ms cubic-bezier(0.22, 0.61, 0.36, 1) both;
  }
  @keyframes sheetUp { from { transform: translateY(100%); } to { transform: none; } }
  .loHead { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--line); }
  .loClose { flex: 0 0 auto; white-space: nowrap; font-size: 12px; padding: 6px 10px; }
  .loTitle { flex: 1 1 auto; min-width: 0; font-size: 12px; color: var(--muted);
             overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .loBody { flex: 1 1 auto; min-height: 0; }
  .loDock { flex: 0 0 auto; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
            padding: 8px 18px calc(10px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); }
  .loSide { background: transparent; border: 0; color: var(--text); display: grid; place-items: center; padding: 8px; }
  .loSide:first-child { justify-self: start; }
  .loSide:last-child { justify-self: end; }
  .loMain { grid-column: 2; justify-self: center; width: 48px; height: 48px; padding: 0; border-radius: 50%;
            border: 0; background: var(--accent); color: #fff; display: grid; place-items: center; }

  @media (min-width: 768px) {
    .np { padding: 12px 22px calc(12px + env(safe-area-inset-bottom)); }
    .bigCover { width: min(46vh, 340px); }
    .pTitle { font-size: 22px; }
    .lyricsOverlay { inset: 0; width: min(560px, 100%); margin: 0 auto; }
  }
</style>