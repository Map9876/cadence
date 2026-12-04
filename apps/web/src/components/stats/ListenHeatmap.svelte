<script lang="ts">
  import { listenStats } from '../../stores/listenStats.svelte';

  let weeks = $derived.by(() => {
    const days = listenStats.recentDays(91);
    const out: typeof days[] = [];
    for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
    return out;
  });
  const fmtDur = (s: number) => s < 60 ? Math.round(s) + '秒' : s < 3600 ? Math.round(s / 60) + '分钟' : (s / 3600).toFixed(1) + '小时';
  const SECTION_LABEL: Record<string, string> = {
    'home:daily': '首页 · 每日推荐', 'home:newsongs': '首页 · 新歌', 'home:kugou-hot': '首页 · 酷狗热歌',
    'home:bili-foryou': '首页 · B站为你推荐', 'home:bili-hot': '首页 · B站热门', 'home:bili-feed': '首页 · B站横滑',
    'bili:feed': 'B站流', 'charts:detail': '榜单详情', 'charts:kugou': '榜单 · 酷狗', 'charts:bilibili': '榜单 · B站',
    'entity:detail': '歌单 / 歌手详情',
  };
  const label = (id: string) => SECTION_LABEL[id] ?? id;
</script>

<section class="stats">
  <div class="head"><h2>我的听歌记录</h2><span class="muted tiny">只存在本机</span></div>
  <div class="summary">
    <span><b>{fmtDur(listenStats.totalSeconds)}</b><small>累计时长</small></span>
    <span><b>{listenStats.activeDays}</b><small>听歌天数</small></span>
    <span><b>{listenStats.sectionList.length}</b><small>来源板块</small></span>
  </div>
  <div class="heat" role="img" aria-label="最近 13 周听歌热力图">
    {#each weeks as week, wi (wi)}
      <div class="week">
        {#each week as d (d.date)}
          <span class="cell lv{d.level}" title={d.date + ' · ' + fmtDur(d.seconds)}></span>
        {/each}
      </div>
    {/each}
  </div>
  <div class="legend muted tiny"><span>少</span><i class="lv0"></i><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i><span>多</span></div>

  {#if listenStats.sectionList.length}
    <div class="sections">
      <div class="subhead muted tiny">板块来源</div>
      {#each listenStats.sectionList.slice(0, 8) as s (s.id)}
        <div class="srow">
          <span class="sname">{label(s.id)}</span>
          <span class="sbar"><i style={'width:' + Math.min(100, (s.seconds / Math.max(1, listenStats.sectionList[0]!.seconds)) * 100) + '%'}></i></span>
          <span class="sval muted tiny">{fmtDur(s.seconds)} · {s.clicks}次</span>
        </div>
      {/each}
    </div>
  {/if}
</section>

<style>
  .stats { display: grid; gap: 10px; padding: 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
  .head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  h2 { font-size: 15px; margin: 0; }
  .summary { display: flex; gap: 20px; flex-wrap: wrap; }
  .summary span { display: grid; gap: 1px; }
  .summary b { font-size: 16px; font-variant-numeric: tabular-nums; }
  .summary small { font-size: 10px; color: var(--muted); }
  .heat { display: flex; gap: 3px; overflow-x: auto; padding-bottom: 2px; }
  .week { display: grid; grid-template-rows: repeat(7, 10px); gap: 3px; }
  .cell { width: 10px; height: 10px; border-radius: 2px; background: var(--surface-2); }
  .lv0 { background: color-mix(in srgb, var(--surface-2) 80%, var(--line)); }
  .lv1 { background: color-mix(in srgb, var(--pink, #fb7299) 20%, var(--surface-2)); }
  .lv2 { background: color-mix(in srgb, var(--pink, #fb7299) 40%, var(--surface-2)); }
  .lv3 { background: color-mix(in srgb, var(--pink, #fb7299) 70%, var(--surface-2)); }
  .lv4 { background: var(--pink, #fb7299); }
  .legend { display: flex; align-items: center; gap: 3px; }
  .legend i { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
  .sections { display: grid; gap: 6px; margin-block-start: 4px; }
  .subhead { letter-spacing: .05em; }
  .srow { display: grid; grid-template-columns: minmax(0, 1fr) 60px auto; gap: 8px; align-items: center; font-size: 12px; }
  .sname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sbar { height: 5px; border-radius: 3px; background: var(--surface-2); overflow: hidden; }
  .sbar i { display: block; height: 100%; background: var(--pink, #fb7299); }
  .sval { white-space: nowrap; font-variant-numeric: tabular-nums; }
</style>
