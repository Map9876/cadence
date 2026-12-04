<script lang="ts">
  import { linkClick } from '../../lib/router.svelte';

  let { href, cover, title, sub, round = false }: { href: string; cover: string; title: string; sub?: string; round?: boolean } = $props();
</script>

<a class="tile" {href} onclick={(e) => linkClick(e, href)}>
  <div class="cover" class:round>
    {#if cover}<img src={cover} alt="" loading="lazy" />{/if}
  </div>
  <div class="title">{title}</div>
  {#if sub}<div class="sub">{sub}</div>{/if}
</a>

<style>
  .tile { display: grid; gap: 6px; text-decoration: none; color: inherit; min-width: 0; }
  .cover { aspect-ratio: 1; border-radius: 8px; overflow: hidden; background: var(--surface-2); }
  .cover.round { border-radius: 50%; }
  .cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .title { font-size: 13px; line-height: 1.35; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .sub { font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
