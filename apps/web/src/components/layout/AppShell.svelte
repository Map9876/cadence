<script lang="ts">
  import { route, linkClick, navigate } from '../../lib/router.svelte';
  import type { Snippet } from 'svelte';
  import Icon from '../ui/Icon.svelte';
  import type { IconName } from '../../lib/icons';
  import RightPane from '../player/RightPane.svelte';

  let { children }: { children: Snippet } = $props();

  const nav: { name: string; href: string; label: string; icon: IconName }[] = [
    { name: 'home', href: '/', label: '首页', icon: 'home' },
    { name: 'charts', href: '/charts', label: '榜单', icon: 'chart' },
    { name: 'bili', href: '/bili', label: 'B站流', icon: 'mvTab' },
    { name: 'search', href: '/search', label: '搜索', icon: 'search' },
    { name: 'wall', href: '/wall', label: '封面墙', icon: 'grid' },
    { name: 'v3', href: '/v3', label: '三榜', icon: 'chart' },
    { name: 'mvwall', href: '/mv', label: 'MV', icon: 'mvTab' },
    { name: 'library', href: '/library', label: '我的', icon: 'library' },
    { name: 'downloads', href: '/downloads', label: '下载', icon: 'download' },
    { name: 'settings', href: '/settings', label: '设置', icon: 'lock' },
  ];

  const tabs = nav.filter((n) => ['home', 'wall', 'search', 'bili', 'mvwall', 'library'].includes(n.name));

  const isActive = (n: string) => {
    if (n === 'charts') return route.name === 'charts' || route.name === 'chart';
    if (n === 'mvwall') return route.name === 'mvwall' || route.name === 'mv';
    return route.name === n;
  };
</script>

<div class="layout" class:wide={route.name === 'v3'}>
  <aside class="rail">
    <a class="brand" href="/" onclick={(e) => linkClick(e, '/')}><img src="/favicon.svg" alt="" class="brandMark" />Cadence</a>
    <nav class="railNav">
      {#each nav as item (item.name)}
        <a class:active={isActive(item.name)} href={item.href} onclick={(e) => linkClick(e, item.href)}>
          <Icon name={item.icon} size={18} /><span>{item.label}</span>
        </a>
      {/each}
    </nav>
  </aside>

  <div class="col">
    <header class="top" class:soloPage={route.name === 'settings'}>
      <a class="brandMobile" href="/" onclick={(e) => linkClick(e, '/')}>Cadence</a>
      <nav class="nav">
        {#each nav.slice(0, 5) as item (item.name)}
          <a class:active={isActive(item.name)} href={item.href} onclick={(e) => linkClick(e, item.href)}>{item.label}</a>
        {/each}
      </nav>
      <button class="topSetting" onclick={() => navigate('/settings')} aria-label="设置" title="账号与音源">
        <Icon name="settings" size={18} />
      </button>
    </header>
    <main>{@render children()}</main>
  </div>

  <div class="rightWrap">
    <RightPane />
  </div>
</div>

<nav class="tabbar">
  {#each tabs as item (item.name)}
    <a class:active={isActive(item.name)} href={item.href} onclick={(e) => linkClick(e, item.href)}>
      <Icon name={item.icon} size={20} />
      <span>{item.label}</span>
    </a>
  {/each}
</nav>

<button class="deskSetting" onclick={() => navigate('/settings')} aria-label="设置" title="账号与音源">
  <Icon name="settings" size={18} />
</button>

<style>
  .layout { display: grid; grid-template-columns: 1fr; min-height: 100dvh; }
  .rail { display: none; }
  .rightWrap { display: none; }
  .col { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  .top {
    position: sticky; top: 0; z-index: 30; display: flex; align-items: center; gap: 12px;
    padding: 8px 12px; background: color-mix(in srgb, var(--bg) 88%, transparent);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    border-bottom: 1px solid var(--line);
  }
  .brandMobile { font-size: 17px; font-weight: 680; color: inherit; text-decoration: none; }
  .nav { display: none; }
  .topSetting { margin-left: auto; background: transparent; border: 0; color: var(--muted); padding: 6px; display: grid; place-items: center; }
  .top.soloPage { display: none; } /* 设置页自带顶栏，避免双层抬头 */
  .deskSetting { display: none; }
  main { flex: 1 1 auto; max-width: 1080px; width: 100%; margin: 0 auto; padding: 10px 12px 150px; }
  .tabbar {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 40;
    display: flex; justify-content: space-around; align-items: stretch;
    padding: 4px 4px calc(4px + env(safe-area-inset-bottom));
    background: rgba(255, 255, 255, 0.78);
    backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
  }
  .tabbar a { display: grid; justify-items: center; gap: 2px; flex: 1 1 0; padding: 5px 2px 3px;
              text-decoration: none; color: var(--muted); font-size: 10px; line-height: 1; border-radius: 10px; }
  .tabbar a.active { color: var(--accent); }

  @media (min-width: 768px) {
    .tabbar { display: none; }
    .nav { display: flex; gap: 2px; }
    .nav a { text-decoration: none; color: var(--muted); font-size: 13px; padding: 5px 10px; border-radius: 999px; }
    .nav a.active { color: var(--text); background: var(--surface); box-shadow: var(--shadow); }
    main { padding: 12px 16px 120px; }
  }

  /* 768–1120：图标侧栏 + 主区（不带右栏） */
  @media (min-width: 768px) and (max-width: 1119px) {
    .layout { grid-template-columns: 76px minmax(0, 1fr); }
    .rail { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 12px 6px;
            border-right: 1px solid var(--line); background: color-mix(in srgb, var(--surface) 55%, var(--bg)); }
    .brand { display: none; }
    .railNav { display: grid; gap: 4px; width: 100%; }
    .railNav a { display: grid; justify-items: center; gap: 2px; padding: 8px 2px; border-radius: 10px;
                 text-decoration: none; color: var(--muted); font-size: 10px; }
    .railNav a.active { background: var(--surface); color: var(--text); }
    .top { display: none; }
    main { max-width: none; padding: 14px 18px 120px; }
  }

  @media (min-width: 1120px) {
    .layout { grid-template-columns: 208px minmax(0, 1fr) 372px; height: 100dvh; overflow: hidden; }
    /* 三榜页收掉右侧播放栏，把整宽让给三列 */
    .layout.wide { grid-template-columns: 208px minmax(0, 1fr); }
    .layout.wide :global(.rightWrap) { display: none; }
    .rail {
      display: flex; flex-direction: column; gap: 6px; padding: 16px 12px;
      border-right: 1px solid var(--line); background: color-mix(in srgb, var(--surface) 55%, var(--bg));
      overflow: auto;
    }
    .brand { display: flex; align-items: center; gap: 8px; font-size: 19px; font-weight: 700; letter-spacing: -0.02em; color: inherit; text-decoration: none; padding: 2px 8px 2px; }
    .brandMark { width: 22px; height: 22px; border-radius: 6px; display: block; }
    .railNav { display: grid; gap: 2px; }
    .railNav a {
      display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 10px;
      text-decoration: none; color: var(--muted); font-size: 14px;
    }
    .railNav a.active { background: var(--surface); color: var(--text); box-shadow: var(--shadow); }
    .col { height: 100dvh; overflow: auto; }
    .top { display: none; } /* 桌面导航在左栏，避免顶部再占一行 */
    .brandMobile { display: none; }
    .nav { display: none; }
    main { max-width: none; padding: 16px 22px 140px; }
    .rightWrap {
      display: block; border-left: 1px solid var(--line);
      background: color-mix(in srgb, var(--surface) 45%, var(--bg));
      overflow: hidden;
    }
    .deskSetting {
      display: grid; place-items: center; position: fixed; top: 14px; right: 388px; z-index: 35;
      width: 36px; height: 36px; padding: 0; border-radius: 50%; color: var(--muted);
      background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow);
    }
  }
</style>
