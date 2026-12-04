<script lang="ts">
  import { player } from '../../stores/player.svelte';
  import Icon from '../ui/Icon.svelte';

  let dragFrom = -1;

  function onDrop(to: number) {
    if (dragFrom < 0 || dragFrom === to) return;
    const list = [...player.queue];
    const [item] = list.splice(dragFrom, 1);
    if (item) list.splice(to, 0, item);
    player.queue = list;
    player.index = to;
    dragFrom = -1;
  }

  function move(i: number, delta: number) {
    const to = i + delta;
    if (to < 0 || to >= player.queue.length) return;
    const list = [...player.queue];
    const [item] = list.splice(i, 1);
    if (item) list.splice(to, 0, item);
    player.queue = list;
    if (player.index === i) player.index = to;
  }

  function remove(i: number) {
    const list = [...player.queue];
    list.splice(i, 1);
    player.queue = list;
    if (player.index >= list.length) player.index = list.length - 1;
  }
</script>

<div class="panel">
  {#if !player.queue.length}
    <div class="muted">队列是空的</div>
  {:else}
    <div class="qhead">
      <span class="count muted">{player.queue.length} 首 · 拖拽排序</span>
      <button
        class="shuffle"
        class:on={player.shuffle}
        onclick={() => player.toggleShuffle()}
        aria-pressed={player.shuffle}
        aria-label={player.shuffle ? '关闭随机播放' : '开启随机播放'}
        title={player.shuffle ? '随机播放：开（不重复，可回溯）' : '随机播放：关'}
      >
        <Icon name="shuffle" size={13} />{player.shuffle ? '随机' : '顺序'}
      </button>
    </div>
    <ul>
      {#each player.queue as t, i (t.trackId + i)}
        <li
          class:active={i === player.index}
          draggable="true"
          ondragstart={() => (dragFrom = i)}
          ondragover={(e) => e.preventDefault()}
          ondrop={() => onDrop(i)}
        >
          <button class="pick" onclick={() => player.setQueue(player.queue, i)}>
            <span class="n">{i + 1}</span>
            <span class="text"><b>{t.title}</b><em>{t.artist}</em></span>
          </button>
          <button class="mv" onclick={() => move(i, -1)} aria-label="上移">↑</button>
          <button class="mv" onclick={() => move(i, 1)} aria-label="下移">↓</button>
          <button class="del" onclick={() => remove(i)} aria-label="移除">×</button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .panel { max-height: 46vh; overflow: auto; }
  .qhead { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
  .count { font-size: 11px; }
  .shuffle { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; padding: 3px 9px; color: var(--muted); }
  .shuffle.on { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 35%, transparent); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 1px; }
  li { display: flex; align-items: center; gap: 4px; border-radius: 8px; }
  li.active { background: var(--surface-2); }
  .pick { flex: 1 1 auto; display: flex; align-items: center; gap: 8px; background: transparent; border: 0; text-align: left; padding: 6px 4px; cursor: pointer; min-width: 0; }
  .n { width: 18px; font-size: 11px; color: var(--muted); flex: 0 0 auto; }
  .text { display: grid; min-width: 0; }
  b { font-size: 13px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  em { font-size: 11px; color: var(--muted); font-style: normal; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .del { background: transparent; border: 0; color: var(--muted); font-size: 16px; padding: 2px 8px; cursor: pointer; }
  .mv { background: transparent; border: 0; color: var(--muted); font-size: 13px; padding: 2px 4px; cursor: pointer; }
</style>