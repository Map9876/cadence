<script lang="ts">
  import { library } from '../../stores/library.svelte';
  import type { PlaylistLite } from '../../stores/library.svelte';
  import { playPlaylist } from '../../lib/playlist';
  import { linkClick, navigate, route } from '../../lib/router.svelte';
  import { downloads } from '../../lib/download/manager.svelte';
  import Icon from '../ui/Icon.svelte';

  /** 网易官方热歌榜：榜内歌曲每天变，榜 ID 固定，所以只存 ID 即可 */
  const HOT_ID = 3778678;
  let open = $state(false);
  let busy = $state(false);
  let toast = $state('');
  // 每个按钮自己的提示状态，避免一个按钮的长按把说明弹到另一个按钮上
  let hint: 'hot' | 'list' | 'dl' | '' = $state('');
  let hintTimer: ReturnType<typeof setTimeout> | null = null;

  function showHint(key: 'hot' | 'list' | 'dl') {
    if (hintTimer) clearTimeout(hintTimer);
    hint = '';
    hintTimer = setTimeout(() => { hint = key; }, 420);
  }
  function hideHint() {
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = null;
    hint = '';
  }

  function flash(msg: string) {
    toast = msg;
    setTimeout(() => { if (toast === msg) toast = ''; }, 2000);
  }

  async function playHot() {
    hideHint();
    if (busy) return;
    busy = true;
    const ok = await playPlaylist({ id: HOT_ID, name: '热歌榜' }, 'shortcut:hot-chart');
    busy = false;
    flash(ok ? '热歌榜已开始播放' : '热歌榜加载失败');
  }

  async function playOne(p: PlaylistLite) {
    hideHint();
    const ok = await playPlaylist(p, 'shortcut:recent-playlist');
    if (ok) { open = false; flash('已播放：' + p.name); }
  }

  function toggleList() {
    hideHint();
    open = !open;
  }
</script>

{#if route.name !== 'bili' && route.name !== 'settings'}
<div class="rail" oncontextmenu={(e) => e.preventDefault()} role="presentation">
  <div class="dotWrap">
    <button class="dot hot" onclick={() => void playHot()} aria-label="播放今日热歌榜" title="今日热榜"
      onpointerdown={(e) => { e.stopPropagation(); showHint('hot'); }}
      onpointerup={hideHint} onpointerleave={hideHint} onpointercancel={hideHint}>
      <Icon name="hotTrend" size={19} />
    </button>
    {#if hint === 'hot'}<div class="tip">今日热榜</div>{/if}
  </div>
  <div class="dotWrap">
    <button class="dot" class:on={open} onclick={toggleList} aria-label="常听歌单" title="常听歌单"
      onpointerdown={(e) => { e.stopPropagation(); showHint('list'); }}
      onpointerup={hideHint} onpointerleave={hideHint} onpointercancel={hideHint}>
      <Icon name="library" size={18} />
    </button>
    {#if hint === 'list'}<div class="tip">常听歌单</div>{/if}
  </div>

  <div class="dotWrap">
    <button class="dot dl" onclick={() => navigate('/downloads')} aria-label="下载队列" title="下载队列"
      onpointerdown={(e) => { e.stopPropagation(); showHint('dl'); }}
      onpointerup={hideHint} onpointerleave={hideHint} onpointercancel={hideHint}>
      <Icon name="download" size={18} />
      {#if downloads.pending}<span class="badge">{downloads.pending}</span>{/if}
    </button>
    {#if hint === 'dl'}<div class="tip">下载队列</div>{/if}
  </div>

  {#if open}
    <div class="pop" role="dialog" aria-label="常听歌单">
      <div class="ph"><b>常听歌单</b><button onclick={() => (open = false)} aria-label="收起">×</button></div>
      {#each library.recentPlaylists.slice(0, 8) as p (p.id)}
        <button class="pi" onclick={() => void playOne(p)} title={'播放 ' + p.name}>
          <span>{p.name}</span><small>▶</small>
        </button>
      {:else}
        <div class="empty muted">还没有听过的歌单</div>
      {/each}
      <a href="/library" onclick={(e) => { linkClick(e, '/library'); open = false; }}>去「我的」看全部 ›</a>
    </div>
  {/if}
</div>
{/if}

{#if toast}<div class="toast">{toast}</div>{/if}
{#if downloads.notice}<div class="dlNotice">{downloads.notice}</div>{/if}

<style>
  /* 垂直位置落在单手大拇指自然弧线内，水平位置保持不变 */
  .rail {
    position: fixed; right: 8px; bottom: 22%; z-index: 44; display: grid; gap: 8px;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
    touch-action: manipulation;
  }
  .dotWrap { position: relative; display: grid; }
  /* Ant Design 风格浅色提示：白底、浅描边、柔和阴影，不用黑底 */
  .tip {
    position: absolute; right: 52px; top: 50%; transform: translateY(-50%);
    white-space: nowrap; font-size: 12px; line-height: 20px; padding: 5px 10px;
    border-radius: 6px; background: #fff; color: rgba(0, 0, 0, .88);
    border: 1px solid #f0f0f0; box-shadow: 0 6px 16px rgba(0, 0, 0, .08), 0 1px 2px rgba(0, 0, 0, .04);
    pointer-events: none;
  }
  .tip::after {
    content: ''; position: absolute; right: -4px; top: 50%; width: 7px; height: 7px;
    background: #fff; border-top: 1px solid #f0f0f0; border-right: 1px solid #f0f0f0;
    transform: translateY(-50%) rotate(45deg);
  }
  .dot {
    width: 44px; height: 44px; padding: 0; border-radius: 50%; display: grid; place-items: center;
    background: var(--surface); border: 1px solid var(--line); color: var(--text);
    box-shadow: 0 4px 14px rgba(0, 0, 0, .12);
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  }
  .dot.hot { background: #fb7299; border-color: #fb7299; color: #fff; }
  .dot.on { border-color: var(--accent); color: var(--accent); }
  .dot.dl { position: relative; }
  .badge { position: absolute; top: -5px; right: -5px; min-width: 17px; height: 17px; padding: 0 4px;
           border-radius: 999px; background: var(--accent); color: #fff; font-size: 10px;
           display: grid; place-items: center; }
  .dlNotice { position: fixed; left: 50%; bottom: 108px; transform: translateX(-50%); z-index: 90;
              max-width: 88vw; text-align: center; font-size: 12px; padding: 8px 14px; border-radius: 6px;
              background: rgba(0,0,0,.82); color: #fff; }
  .pop {
    position: absolute; right: 52px; top: 0; width: 196px; max-height: 62vh; overflow: auto;
    background: #fff; border: 1px solid #f0f0f0; border-radius: 8px;
    box-shadow: 0 6px 16px rgba(0, 0, 0, .08), 0 1px 2px rgba(0, 0, 0, .04); padding: 8px; display: grid; gap: 3px;
  }
  .ph { display: flex; align-items: center; justify-content: space-between; font-size: 12px; padding: 2px 4px 6px; }
  .ph button { background: transparent; border: 0; color: var(--muted); font-size: 17px; padding: 0 4px; }
  .pi { display: flex; align-items: center; gap: 6px; width: 100%; padding: 7px 8px; border-radius: 6px;
        background: transparent; border: 0; text-align: left; font-size: 12px; }
  .pi:hover { background: #f5f5f5; }
  .pi span { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pi small { color: #fb7299; flex: 0 0 auto; }
  .empty { font-size: 12px; padding: 12px 4px; }
  .pop > a { font-size: 11px; color: var(--muted); text-decoration: none; padding: 6px 4px 2px; }
  .toast { position: fixed; right: 12px; bottom: 120px; z-index: 90; background: rgba(0, 0, 0, .82); color: #fff;
           font-size: 12px; padding: 8px 14px; border-radius: 6px; }
  @media (min-width: 1120px) {
    .rail { right: 380px; bottom: 26%; }
  }
</style>
