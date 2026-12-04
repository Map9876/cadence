<script lang="ts">
  type Section = { section: string; clicks: number; seconds: number };
  type Daily = { day: string; section: string; clicks: number; seconds: number };
  let days = $state(30);
  type Strict = { section: string; seconds: number; sessions: number; beats: number };
  let data = $state<{ days: number; sections: Section[]; daily: Daily[]; strict: Strict[] }>({ days: 30, sections: [], daily: [], strict: [] });
  let error = $state('');
  let loading = $state(false);

  async function load() {
    loading = true; error = '';
    try {
      const r = await fetch('/api/admin/usage?days=' + days).then((x) => x.json());
      if (!r.ok) throw new Error(r.message ?? '加载失败');
      data = r.data;
    } catch (e) { error = e instanceof Error ? e.message : '加载失败'; }
    finally { loading = false; }
  }
  $effect(() => { void days; void load(); });

  const fmtDur = (s: number) => s < 60 ? Math.round(s) + '秒' : s < 3600 ? Math.round(s / 60) + '分' : (s / 3600).toFixed(1) + '时';
  const LABEL: Record<string, string> = {
    'home:daily': '首页 · 每日推荐', 'home:newsongs': '首页 · 新歌', 'home:kugou-hot': '首页 · 酷狗热歌',
    'home:bili-foryou': '首页 · B站为你推荐', 'home:bili-hot': '首页 · B站热门', 'home:bili-feed': '首页 · B站横滑',
    'bili:feed': 'B站流', 'charts:detail': '榜单详情', 'charts:kugou': '榜单 · 酷狗', 'charts:bilibili': '榜单 · B站',
    'entity:detail': '歌单 / 歌手详情',
  };
  const label = (s: string) => LABEL[s] ?? s;
  const max = $derived(Math.max(1, ...data.sections.map((s) => s.seconds)));
</script>

<h1>站点统计</h1>
<p class="muted tiny">双管道：实时近似（立即累加，展示用）＋ 严格去重（会话级 HMAC 校验后落账，结算用）。只有板块 ID 与播放秒数。</p>

<div class="range">
  {#each [7, 30, 90] as d (d)}<button class:on={days === d} onclick={() => (days = d)}>{d} 天</button>{/each}
  <span class="muted tiny">{loading ? '加载中…' : ''}</span>
</div>
{#if error}<div class="banner">{error}</div>{/if}

<div class="cards">
  <div><b>{data.sections.length}</b><small>板块数</small></div>
  <div><b>{data.sections.reduce((a, s) => a + s.clicks, 0)}</b><small>点击次数</small></div>
  <div><b>{fmtDur(data.sections.reduce((a, s) => a + s.seconds, 0))}</b><small>听歌时长</small></div>
</div>

<h3 class="subhead">严格去重（会话＋签名校验）</h3>
<table>
  <thead><tr><th>板块</th><th>有效会话</th><th>有效时长</th><th>心跳数</th></tr></thead>
  <tbody>
    {#each data.strict as s (s.section)}
      <tr><td>{label(s.section)}</td><td>{s.sessions}</td><td>{fmtDur(s.seconds)}</td><td>{s.beats}</td></tr>
    {:else}
      <tr><td colspan="4" class="muted">暂无通过校验的会话</td></tr>
    {/each}
  </tbody>
</table>

<h3 class="subhead">实时近似（可容忍误差）</h3>
<table>
  <thead><tr><th>板块</th><th>点击</th><th>时长</th><th>占比</th></tr></thead>
  <tbody>
    {#each data.sections as s (s.section)}
      <tr>
        <td>{label(s.section)}</td>
        <td>{s.clicks}</td>
        <td>{fmtDur(s.seconds)}</td>
        <td><span class="bar"><i style={'width:' + (s.seconds / max * 100) + '%'}></i></span></td>
      </tr>
    {:else}
      <tr><td colspan="4" class="muted">暂无上报数据</td></tr>
    {/each}
  </tbody>
</table>

<style>
  h1 { font-size: 18px; margin: 4px 0 2px; }
  .subhead { font-size: 13px; margin: 16px 0 6px; }
  .range { display: flex; gap: 6px; align-items: center; margin: 12px 0; }
  .range button { font-size: 12px; padding: 4px 12px; border-radius: 999px; }
  .range button.on { background: var(--text); color: #fff; }
  .banner { background: #fdecea; color: #a02718; padding: 8px 12px; border-radius: 8px; font-size: 12px; margin-bottom: 10px; }
  .cards { display: flex; gap: 20px; margin-bottom: 14px; }
  .cards div { display: grid; gap: 2px; }
  .cards b { font-size: 19px; font-variant-numeric: tabular-nums; }
  .cards small { font-size: 10px; color: var(--muted); }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--line); }
  th { font-size: 11px; color: var(--muted); font-weight: 500; }
  .bar { display: block; width: 100%; height: 6px; border-radius: 3px; background: var(--surface-2); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); }
  @media (max-width: 600px) { th:nth-child(2), td:nth-child(2) { display: none; } }
</style>
