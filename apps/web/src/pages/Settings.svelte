<script lang="ts">
  import Icon from '../components/ui/Icon.svelte';
  import { navigate } from '../lib/router.svelte';

  interface Status { provider: string; bound: boolean; updatedAt: number }
  interface Field { key: string; label: string; hint?: string }

  const PROVIDERS: { id: string; name: string; fields: Field[]; note?: string }[] = [
    { id: 'qq', name: 'QQ 音乐', fields: [{ key: 'uin', label: 'uin' }, { key: 'qqmusic_key', label: 'qqmusic_key' }], note: '用于播放 QQ 付费曲目；不填也能搜索。' },
    { id: 'kugou', name: '酷狗音乐', fields: [{ key: 'token', label: 'token' }, { key: 'userid', label: 'userid' }, { key: 'mid', label: 'mid（可选）' }], note: '用于酷狗取流；不填也能搜索与歌词。' },
    { id: 'bilibili', name: '哔哩哔哩', fields: [{ key: 'SESSDATA', label: 'SESSDATA' }], note: '用于 MV 高清与大会员内容。' },
    { id: 'netease', name: '网易云音乐', fields: [{ key: 'MUSIC_U', label: 'MUSIC_U' }], note: '用于无损/Hi-Res 音质。' },
  ];

  let status = $state<Status[]>([]);
  let draft = $state<Record<string, Record<string, string>>>({});
  let busy = $state('');
  let toast = $state('');

  async function load() {
    const j = await fetch('/api/auth/status').then((r) => r.json()).catch(() => null);
    if (j?.ok) status = j.data;
  }

  const boundOf = (id: string) => status.find((s) => s.provider === id)?.bound ?? false;

  async function save(id: string) {
    busy = id; toast = '';
    try {
      const body = draft[id] ?? {};
      const res = await fetch('/api/auth/' + id, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const j = await res.json();
      if (!j.ok) throw new Error(j.message ?? '保存失败');
      draft = { ...draft, [id]: {} };
      toast = '已保存（只存密文，不会回显）';
      await load();
    } catch (e) {
      toast = e instanceof Error ? e.message : '保存失败';
    } finally { busy = ''; }
  }

  async function remove(id: string) {
    busy = id;
    await fetch('/api/auth/' + id, { method: 'DELETE' }).catch(() => {});
    await load();
    busy = '';
    toast = '已解除绑定';
  }

  $effect(() => { void load(); });
</script>

<div class="page">
  <header class="pageHead">
    <div class="headRow">
      <button class="back" onclick={() => navigate('/library')} aria-label="返回"><Icon name="chevronDown" size={16} /></button>
      <h1>账号与音源</h1>
      <button class="done" onclick={() => navigate('/library')}>完成</button>
    </div>
    <p class="sub">绑定后用于付费曲目与高音质；凭证加密保存在本机，接口不回显内容。</p>
  </header>

  <div class="notice">
    <span class="shield">✓</span>
    <div><b>只存密文</b><span>AES-256-GCM 加密，服务端只返回「是否已绑定」。</span></div>
  </div>

  <div class="groupTitle"><span>曲库绑定</span><span class="line"></span><span class="count">{status.filter((s) => s.bound).length}/{PROVIDERS.length}</span></div>

  {#each PROVIDERS as p (p.id)}
    <section class="card">
      <div class="cardHead">
        <span class="pIcon">{p.name.slice(0, 1)}</span>
        <span class="name">{p.name}</span>
        {#if boundOf(p.id)}<span class="pill ok">已绑定</span>{:else}<span class="pill">未绑定</span>{/if}
      </div>
      <div class="fields">
        {#each p.fields as f (f.key)}
          <label>
            <span>{f.label}</span>
            <input type="password" autocomplete="off" placeholder={f.label}
                   value={draft[p.id]?.[f.key] ?? ''}
                   oninput={(e) => {
                     const v = (e.target as HTMLInputElement).value;
                     draft = { ...draft, [p.id]: { ...(draft[p.id] ?? {}), [f.key]: v } };
                   }} />
          </label>
        {/each}
      </div>
      {#if p.note}<div class="note muted">{p.note}</div>{/if}
      <div class="acts">
        <button class="primary" onclick={() => save(p.id)} disabled={busy === p.id}>{busy === p.id ? '保存中…' : '保存凭证'}</button>
        {#if boundOf(p.id)}<button class="danger" onclick={() => remove(p.id)} disabled={busy === p.id}>解除绑定</button>{/if}
      </div>
    </section>
  {/each}
</div>

{#if toast}<div class="toast">{toast}</div>{/if}

<style>
  /* Apple Settings 式分组列表：靠色阶与细线分层，不用外框和阴影 */
  .page {
    animation: pageIn 260ms cubic-bezier(0.22, 0.61, 0.36, 1) both;
    background: #f2f2f7;
    margin: -10px -12px 0; padding: 0 12px 32px; min-height: calc(100dvh - 70px);
  }
  @keyframes pageIn { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: none; } }
  .pageHead {
    position: sticky; top: 0; z-index: 5; margin: 0 -12px 16px; padding: 12px 16px 14px;
    background: rgba(242, 242, 247, .82);
    backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%);
    border-bottom: 1px solid rgba(60, 60, 67, .12);
  }
  .headRow { display: flex; align-items: center; gap: 6px; }
  .back { display: grid; place-items: center; background: transparent; border: 0;
          color: var(--muted); padding: 6px 2px; }
  .back :global(svg) { transform: rotate(90deg); }
  .done { margin-left: auto; background: transparent; border: 0; color: var(--accent); font-size: 13px; padding: 6px 2px; }
  h1 { flex: 1 1 auto; font-size: 18px; font-weight: 660; margin: 0; letter-spacing: -0.02em; }
  .sub { font-size: 11px; color: #6e6e73; margin: 0; line-height: 1.5; }
  .notice { display: flex; gap: 10px; align-items: center; padding: 10px 12px; margin-bottom: 18px;
            background: rgba(47, 125, 93, .06);
            border: 1px solid rgba(47, 125, 93, .18);
            border-radius: 10px; }
  .shield { width: 26px; height: 26px; flex: 0 0 auto; border-radius: 50%; display: grid; place-items: center;
            background: var(--unlock); color: #fff; font-size: 14px; }
  .notice div { display: grid; gap: 1px; }
  .notice b { font-size: 12px; font-weight: 600; }
  .notice div span { font-size: 11px; color: var(--muted); }
  .groupTitle { display: flex; align-items: center; gap: 8px; font-size: 11px; color: var(--muted);
                letter-spacing: .06em; margin: 0 2px 8px; }
  .groupTitle .line { flex: 1 1 auto; height: 1px; background: var(--line); }
  .count { font-variant-numeric: tabular-nums; }
  .card { background: #fff; border: 1px solid rgba(60, 60, 67, .08); border-radius: 12px;
          margin-bottom: 16px; overflow: hidden; }
  .cardHead { display: flex; align-items: center; gap: 8px; padding: 12px 14px;
              border-bottom: 1px solid rgba(60, 60, 67, .1); }
  .pIcon { width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center;
           background: var(--surface-2); color: var(--muted); font-size: 13px; font-weight: 600; }
  .name { font-size: 14px; font-weight: 560; flex: 1 1 auto; }
  .fields { display: grid; gap: 8px; padding: 12px 14px 4px; }
  label { display: grid; gap: 2px; font-size: 11px; color: #6e6e73; }
  input { font-size: 13px; padding: 7px 10px; border-radius: 8px; border: 1px solid rgba(60,60,67,.14); background: #fafafa; }
  .note { font-size: 11px; line-height: 1.5; padding: 0 14px 10px; }
  .acts { display: flex; gap: 8px; padding: 10px 14px; border-top: 1px solid rgba(60, 60, 67, .1); }
  .acts button { height: 30px; font-size: 12px; }
  .acts .danger { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 30%, transparent); }
  .toast { position: fixed; left: 50%; bottom: 120px; transform: translateX(-50%); z-index: 90;
           background: rgba(0,0,0,.82); color: #fff; font-size: 12px; padding: 8px 14px; border-radius: 6px; }
  @media (min-width: 768px) { .page { margin: -12px -16px 0; padding: 0 16px 32px; } }
</style>
