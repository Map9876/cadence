<script lang="ts">
  import { downloads } from '../lib/download/manager.svelte';

  let error = $state('');

  const fmt = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB');
  const pct = (j: { received: number; bytes: number | null }) => (j.bytes ? Math.min(100, Math.round((j.received / j.bytes) * 100)) : 0);

  $effect(() => { void downloads.init(); });
</script>

<div class="titleRow">
  <h1>下载</h1>
  <span class="pill ok">系统目录</span>
</div>

<div class="howto">
  <b>可以分多次添加</b>
  <span>在歌单 / 榜单 / MV 页点「下载」会加入这里，不会打断浏览；最后点一次「合并下载」得到一个 zip，把它拷到 U 盘即可。</span>
</div>

{#if error}<div class="banner bad">{error}</div>{/if}

<div class="card">
  <div class="row">
    <span class="label">队列 {downloads.jobs.length} · 待下载 {downloads.pending} · 完成 {downloads.doneCount}</span>
    <button class="primary" onclick={() => downloads.start()} disabled={downloads.running || !downloads.pending}>
      {downloads.running ? '下载中…' : '合并下载（zip）'}
    </button>
    <button onclick={() => downloads.clearFinished()} disabled={!downloads.doneCount}>清理已完成</button>
  </div>

  {#if !downloads.jobs.length}
    <div class="muted empty">还没有任务。去榜单 / 歌单 / MV 页点「下载」加入队列，可反复添加。</div>
  {:else}
    <ul>
      {#each downloads.jobs as j (j.key)}
        <li class="job" class:done={j.status === 'done'} class:failed={j.status === 'failed'} title={j.filename}>
          <div class="jinfo">
            <div class="jtitle">{j.title}<span class="sub muted"> · {j.artist}</span></div>
          </div>
          <div class="jstatus">
            {#if j.status === 'running'}
              <div class="bar"><div class="fill" style={'width:' + pct(j) + '%'}></div></div>
              <span class="tiny muted">{pct(j)}% · {fmt(j.received)}{j.bytes ? ' / ' + fmt(j.bytes) : ''}</span>
            {:else if j.status === 'done'}
              <span class="pill ok">完成</span>
            {:else if j.status === 'failed'}
              <span class="pill bad">{j.error ?? '失败'}</span>
              <button class="tiny-btn" onclick={() => downloads.retry(j.key)}>重试</button>
            {:else if j.status === 'skipped'}
              <span class="pill warn">{j.error ?? '已交给浏览器'}</span>
            {:else}
              <span class="pill">排队</span>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  h1 { font-size: 18px; margin: 0; letter-spacing: -0.02em; }
  .titleRow { display: flex; align-items: center; gap: 8px; margin: 4px 0 10px; }
  .howto { display: grid; gap: 3px; padding: 10px 12px; margin-bottom: 10px; border-radius: 10px;
           background: color-mix(in srgb, var(--accent) 5%, var(--surface)); border: 1px solid var(--line); }
  .howto b { font-size: 12px; }
  .howto span { font-size: 11px; line-height: 1.55; color: var(--muted); }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 10px; margin-bottom: 10px; display: grid; gap: 6px; box-shadow: var(--shadow); }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .label { font-size: 12px; color: var(--muted); }
  .empty { padding: 18px 0; text-align: center; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .job { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; padding: 7px 8px; border-radius: 10px; background: var(--surface-2); }
  .job.done { opacity: 0.72; }
  .jinfo { min-width: 0; }
  .jtitle { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .jstatus { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
  .bar { width: 90px; height: 4px; background: var(--line); border-radius: 2px; overflow: hidden; }
  .fill { height: 100%; background: var(--accent); transition: width 0.2s linear; }
  .tiny { font-size: 10px; }
  .tiny-btn { font-size: 11px; padding: 2px 8px; }
  .banner.bad { background: #fdecea; color: #a02718; padding: 8px 12px; border-radius: 10px; font-size: 12px; }
</style>
