<script lang="ts">
  import { ui } from '../../stores/ui.svelte';
  import Icon from './Icon.svelte';
</script>

{#if ui.locked}
  <div class="lockOverlay" aria-hidden="true"></div>
  <button class="unlockPill" onclick={() => ui.setLocked(false)} aria-label="解锁">
    <Icon name="lock" size={14} /><span>解锁</span>
  </button>
{/if}

{#if ui.toast}
  <div class="toast">{ui.toast}</div>
{/if}

<style>
  /* 拦截层：在内容之上、播放条（z-50）之下 */
  .lockOverlay { position: fixed; inset: 0; z-index: 45; background: rgba(0, 0, 0, 0.001); }

  .unlockPill {
    position: fixed; right: 10px; top: 50%; transform: translateY(-50%); z-index: 46;
    display: inline-flex; align-items: center; gap: 5px;
    padding: 8px 12px; border-radius: 999px; font-size: 12px;
    background: rgba(28, 28, 30, 0.82); color: #fff; border: 0;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
    backdrop-filter: blur(8px);
  }

  .toast {
    position: fixed; left: 50%; bottom: calc(116px + env(safe-area-inset-bottom)); transform: translateX(-50%);
    z-index: 90; background: rgba(28, 28, 30, 0.9); color: #fff; font-size: 12px;
    padding: 8px 14px; border-radius: 999px; animation: fadeIn 180ms ease;
  }
  @keyframes fadeIn { from { opacity: 0; transform: translate(-50%, 6px); } to { opacity: 1; transform: translate(-50%, 0); } }
</style>