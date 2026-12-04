<script lang="ts">
  import { ICONS } from '../../lib/icons';
  import type { IconName } from '../../lib/icons';

  let { name, size = 20, stroke = 1.8 }: { name: IconName; size?: number; stroke?: number } = $props();
  const items = $derived(ICONS[name] ?? []);
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={stroke}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#each items as it, i (i)}
    <path d={it.d} fill={it.fill ? 'currentColor' : 'none'} stroke={it.fill ? 'none' : 'currentColor'} />
  {/each}
</svg>
