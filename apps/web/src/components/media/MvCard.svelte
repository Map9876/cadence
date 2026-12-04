<script lang="ts">
  import type { MvItem } from '../../lib/api';
  import { linkClick } from '../../lib/router.svelte';

  let { mv }: { mv: MvItem } = $props();

  const fmtDur = (ms: number) => {
    const s = Math.round(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  const fmtPlay = (n: number) => (n >= 10000 ? (n / 10000).toFixed(1) + '万' : String(n));
</script>

<a class="card" href={'/mv/' + mv.id} onclick={(e) => linkClick(e, '/mv/' + mv.id)}>
  <div class="thumb">
    {#if mv.cover}<img src={mv.cover} alt="" loading="lazy" />{/if}
    <span class="dur">{fmtDur(mv.durationMs)}</span>
  </div>
  <div class="name">{mv.name}</div>
  <div class="metaRow">
    <span class="grow">{mv.artist}</span>
    <span class="sep">·</span>
    <span class="play">{fmtPlay(mv.playCount)}</span>
  </div>
</a>

<style>
  .card { display: grid; gap: 3px; text-decoration: none; color: inherit; min-width: 0; }
  .thumb { position: relative; aspect-ratio: 16 / 9; border-radius: 8px; overflow: hidden; background: var(--surface-2); }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .dur { position: absolute; right: 6px; bottom: 6px; font-size: 11px; color: #fff; background: rgba(0,0,0,0.55); border-radius: 4px; padding: 1px 5px; }
  .name { font-size: 13px; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .metaRow { font-size: 11px; color: var(--muted); }
  .sep { flex: 0 0 auto; opacity: 0.5; }
  .play { flex: 0 0 auto; white-space: nowrap; }
</style>
