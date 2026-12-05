<script lang="ts">
  // 无限封面墙：单一 world 容器用 transform 平移（GPU 合成），只渲染视口内的 lot。
  // 每个 lot 是 4x4 格的拼贴，点击某张 → 该张放大到 3x3，同 lot 其余按顺序重新装箱，
  // 位置变化交给 CSS transition，视觉上就是华容道式推挤。
  import { onMount } from 'svelte';
  import { api } from '../lib/api';
  import { navigate } from '../lib/router.svelte';

  let { onClose }: { onClose?: () => void } = $props();

  type Item = { key: string; title: string; sub: string; cover: string; href: string };
  type Cell = { x: number; y: number; w: number; h: number };
  type Tile = Item & Cell & { id: string; px: number; py: number; tag: string };

  const LOT = 4;
  const GAP = 0;
  let zoom = $state(1); // 缩放比例：1 = 默认最大，只能往小缩
  const PAD = 1;
  // 小屏（手机）缩到一屏约 3 列，桌面保持 176
  let cellPx = $state(176);
  const pitch = $derived(cellPx + GAP);
  const lotP = $derived(LOT * pitch);

  // 固定 4x4 模板，8 张铺满 16 格，保证零空洞
  const TEMPLATE: Cell[] = [
    { x: 0, y: 0, w: 2, h: 2 }, { x: 2, y: 0, w: 1, h: 2 }, { x: 3, y: 0, w: 1, h: 2 },
    { x: 0, y: 2, w: 1, h: 2 }, { x: 1, y: 2, w: 1, h: 1 }, { x: 2, y: 2, w: 2, h: 1 },
    { x: 1, y: 3, w: 1, h: 1 }, { x: 2, y: 3, w: 2, h: 1 },
  ];

  let failed = $state(false);
  let stageEl: HTMLDivElement | undefined;
  let worldEl: HTMLDivElement | undefined;

  let worldX = 0, worldY = 0;
  // 渲染范围用的锚点：拖拽中不动（靠 overscan），拖完/惯性停才更新，避免每帧重排 DOM
  let anchorX = $state(0), anchorY = $state(0);
  let grown = $state<{ lot: string; idx: number } | null>(null);
  let viewW = $state(1200), viewH = $state(800);

  // 多源合并 + 去重：三个榜单（约 300 首）+ 首页的歌单/专辑/MV/榜单/新歌。
  // 数据量足够铺很多屏，循环周期长到几乎看不到重复。
  let items = $state<Item[]>([]);

  async function loadAll() {
    const [home, rise, fresh, hot] = await Promise.all([
      api.home().catch(() => null),
      api.playlist('19723756').catch(() => null),
      api.playlist('3779629').catch(() => null),
      api.playlist('3778678').catch(() => null),
    ]);
    const seen = new Set<string>();
    const out: Item[] = [];
    const put = (it: Item) => { if (seen.has(it.key)) return; seen.add(it.key); out.push(it); };
    for (const chart of [rise, fresh, hot]) {
      for (const t of chart?.tracks ?? []) {
        put({ key: `s:${t.title}|${t.artist}`, title: t.title, sub: t.artist, cover: t.cover, href: `/search?q=${encodeURIComponent(t.title)}` });
      }
    }
    if (home) {
      for (const a of home.albums ?? []) put({ key: `al${a.id}`, title: a.name, sub: a.artist, cover: a.cover, href: `/album/${a.id}` });
      for (const p of home.playlists ?? []) put({ key: `pl${p.id}`, title: p.name, sub: p.creator || '歌单', cover: p.cover, href: `/playlist/${p.id}` });
      for (const m of home.mvs ?? []) put({ key: `mv${m.id}`, title: m.name, sub: m.artist, cover: m.cover, href: `/mv/${m.id}` });
      for (const c of home.charts ?? []) put({ key: `ch${c.id}`, title: c.name, sub: `${c.trackCount ?? ''} 首`, cover: c.cover, href: `/charts/${c.id}` });
      for (const t of home.newsongs ?? []) put({ key: `s:${t.title}|${t.artist}`, title: t.title, sub: t.artist, cover: t.cover, href: `/search?q=${encodeURIComponent(t.title)}` });
    }
    console.log('[wall] items', out.length, 'home', home ? Object.keys(home) : null, 'charts', [rise, fresh, hot].map(c => c?.tracks?.length ?? -1));
    if (!out.length) failed = true;
    items = out;
  }

  function layoutLot(seed: number, grownIdx: number | null): ((Cell & { item: Item }) | null)[] {
    const n = Math.max(1, items.length);
    const pickItem = (i: number) => items[(seed + i) % n];
    if (grownIdx === null) return TEMPLATE.map((c, i) => ({ ...c, item: pickItem(i) }));

    const base = TEMPLATE.map(c => ({ ...c }));
    const out: ((Cell & { item: Item }) | null)[] = base.map((c, i) => ({ ...c, item: pickItem(i) }));
    const grid = Array.from({ length: LOT }, () => new Array<boolean>(LOT).fill(false));
    const fits = (x: number, y: number, w: number, h: number) => {
      if (x < 0 || y < 0 || x + w > LOT || y + h > LOT) return false;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (grid[y + j][x + i]) return false;
      return true;
    };
    const mark = (x: number, y: number, w: number, h: number, v = true) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) grid[y + j][x + i] = v;
    };

    // 1) 放大块：左上角尽量不动，尺寸长到 3×3
    const g0 = base[grownIdx];
    const gw = Math.min(3, g0.w + 1), gh = Math.min(3, g0.h + 1);
    const gx = Math.max(0, Math.min(g0.x, LOT - gw));
    const gy = Math.max(0, Math.min(g0.y, LOT - gh));
    mark(gx, gy, gw, gh);
    out[grownIdx] = { x: gx, y: gy, w: gw, h: gh, item: out[grownIdx]!.item };

    // 2) 没被压到的原地占位；被压到的记为待挪
    const moved: number[] = [];
    base.forEach((c, i) => {
      if (i === grownIdx) return;
      const hit = !(c.x + c.w <= gx || gx + gw <= c.x || c.y + c.h <= gy || gy + gh <= c.y);
      if (!hit) { mark(c.x, c.y, c.w, c.h); return; }
      moved.push(i);
    });

    // 3) 被压到的：找离原位置最近的空位，尺寸放不下就降 1×1
    for (const i of moved) {
      const c = base[i];
      const sizes: [number, number][] = [[c.w, c.h], [1, Math.min(c.h, 2)], [Math.min(c.w, 2), 1], [1, 1]];
      let best: Cell | null = null, bestD = Infinity;
      for (const [w, h] of sizes) {
        for (let y = 0; y < LOT; y++) for (let x = 0; x < LOT; x++) {
          if (!fits(x, y, w, h)) continue;
          const d = Math.abs(x - c.x) + Math.abs(y - c.y);
          if (d < bestD) { bestD = d; best = { x, y, w, h }; }
        }
        if (best) break;
      }
      if (best) { mark(best.x, best.y, best.w, best.h); out[i] = { ...best, item: out[i]!.item }; }
      else out[i] = null;
    }
    return out;
  }

  // 视口覆盖的 lot + 每边 1 个缓冲；拖拽完 anchor 更新会补齐
  const lotCols = $derived(Math.ceil(viewW / (lotP * zoom)) + PAD * 2);
  const lotRows = $derived(Math.ceil(viewH / (lotP * zoom)) + PAD * 2);
  const baseCol = $derived(Math.floor(-anchorX / (lotP * zoom)) - PAD);
  const baseRow = $derived(Math.floor(-anchorY / (lotP * zoom)) - PAD);

  const tiles = $derived.by<Tile[]>(() => {
    if (!items.length) return [];
    const out: Tile[] = [];
    for (let r = 0; r < lotRows; r++) {
      for (let c = 0; c < lotCols; c++) {
        const col = baseCol + c, row = baseRow + r;
        const lotKey = `${col}:${row}`;
        // 每个 lot 连续吃 8 个 item，相邻 lot 不重叠，避免一屏内看到重复封面
        const lotIdx = row * 4096 + col;
        const seed = (((lotIdx * 8) % items.length) + items.length) % items.length;
        const gi = grown && grown.lot === lotKey ? grown.idx : null;
        const slots = layoutLot(seed, gi);
        slots.forEach((s, i) => {
          if (!s) return;
          out.push({
            ...s.item,
            id: `${lotKey}:${i}`,
            x: s.x, y: s.y, w: s.w, h: s.h,
            px: col * lotP + s.x * pitch,
            py: row * lotP + s.y * pitch,
            tag: `#${((col + row * 3) % 12) + 1}`,
          });
        });
      }
    }
    return out;
  });

  let scale = 1;
  const MIN_SCALE = .65;

  const visibleTiles = $derived.by(() => {
    const pad = 340 / zoom;
    const left = -anchorX / zoom - pad, top = -anchorY / zoom - pad;
    const right = (-anchorX + viewW) / zoom + pad, bottom = (-anchorY + viewH) / zoom + pad;
    return tiles.filter(t =>
      t.px + t.w * cellPx > left && t.px < right && t.py + t.h * cellPx > top && t.py < bottom);
  });

  function apply() {
    if (worldEl) worldEl.style.transform = `translate3d(${worldX}px,${worldY}px,0) scale(${scale})`;
  }

  let dragging = false, moved = 0, lastX = 0, lastY = 0, lastT = 0, vx = 0, vy = 0, raf = 0;
  let downEl: HTMLElement | null = null;
  let lastAnchorAt = 0;
  const nudgeAnchor = (force = false) => {
    const now = performance.now();
    if (!force && now - lastAnchorAt < 420) return;
    lastAnchorAt = now;
    anchorX = worldX; anchorY = worldY; zoom = scale;
  };
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: { d0: number; s0: number; cx: number; cy: number } | null = null;

  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  function onDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d0: Math.max(1, dist(a, b)), s0: scale, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      dragging = false; vx = vy = 0;
      cancelAnimationFrame(raf);
      stageEl?.classList.remove('dragging');
      return;
    }
    if (pointers.size > 2) return;
    dragging = true; moved = 0; vx = vy = 0;
    lastX = e.clientX; lastY = e.clientY; lastT = performance.now();
    downEl = e.target as HTMLElement;
    cancelAnimationFrame(raf);
    stageEl?.setPointerCapture(e.pointerId);
    stageEl?.classList.add('dragging');
  }

  function onMove(e: PointerEvent) {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const next = Math.min(1, Math.max(MIN_SCALE, pinch.s0 * (dist(a, b) / pinch.d0)));
      if (next !== scale) {
        // 以两指中点为锚：缩放前后中点下的世界坐标保持在同一屏幕位置
        worldX = pinch.cx - (pinch.cx - worldX) * (next / scale);
        worldY = pinch.cy - (pinch.cy - worldY) * (next / scale);
        scale = next;
        apply();
        nudgeAnchor();
      }
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    worldX += dx; worldY += dy;
    const now = performance.now(), dt = Math.max(1, now - lastT);
    vx = dx / dt * 16; vy = dy / dt * 16;
    lastT = now;
    apply();
    nudgeAnchor();
  }

  function onUp(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!dragging) {
      if (pointers.size === 0) { zoom = scale; anchorX = worldX; anchorY = worldY; }
      return;
    }
    dragging = false;
    if (moved <= 6 && downEl) {
      const el = downEl.closest('.tile') as HTMLElement | null;
      if (el?.dataset.id) toggle(el.dataset.id);
      downEl = null;
    }
    stageEl?.classList.remove('dragging');
    anchorX = worldX; anchorY = worldY;
    if (pointers.size === 0) zoom = scale;
    const step = () => {
      vx *= 0.93; vy *= 0.93;
      if (Math.abs(vx) < 0.12 && Math.abs(vy) < 0.12) { anchorX = worldX; anchorY = worldY; zoom = scale; return; }
      worldX += vx; worldY += vy;
      apply();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  function toggle(id: string) {
    const [col, row, idxRaw] = id.split(':');
    const lotKey = `${col}:${row}`;
    const idx = Number(idxRaw);
    if (grown && grown.lot === lotKey && grown.idx === idx) {
      const tile = tiles.find(x => x.id === id);
      if (tile) navigate(tile.href);
      return;
    }
    grown = { lot: lotKey, idx };
  }

  function open(t: Tile, e: MouseEvent) {
    if (moved > 6) return;
    if (grown) return;
    e.preventDefault();
    navigate(t.href);
  }

  onMount(() => {
    void loadAll();
    const measure = () => {
      if (!stageEl) return;
      viewW = stageEl.clientWidth; viewH = stageEl.clientHeight;
      cellPx = viewW < 520 ? Math.round(viewW / 3) : 176;
      worldX = viewW / 2 - LOT * (cellPx + GAP) * 1.5;
      worldY = viewH / 2 - lotP * 1.5;
      anchorX = worldX; anchorY = worldY;
      apply();
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (stageEl) ro.observe(stageEl);
    return () => ro.disconnect();
  });
</script>

<div class="wall" bind:this={stageEl}
  onpointerdown={onDown} onpointermove={onMove} onpointerup={onUp} onpointercancel={onUp}>
  <div class="world" bind:this={worldEl}>
    {#each visibleTiles as t (t.id)}
      {@const isGrown = grown && t.id.startsWith(`${grown.lot}:`) && Number(t.id.split(':')[2]) === grown.idx}
      <button
        class="tile" class:grown={isGrown}
        style:width="{t.w * cellPx + (t.w - 1) * GAP}px"
        style:height="{t.h * cellPx + (t.h - 1) * GAP}px"
        style:transform="translate3d({t.px}px,{t.py}px,0)"
        data-id={t.id}
        title={t.title}>
        {#if t.cover}
          <img src={t.cover} alt="" loading="lazy" decoding="async" draggable="false" />
        {:else}
          <span class="ph" style="--h:{(t.px * 7 + t.py) % 360}">{t.title.slice(0, 1)}</span>
        {/if}
        <span class="cap">
          <b>{t.title}</b>
          <em>{t.sub}</em>
        </span>
        <span class="tag">{t.tag}</span>
      </button>
    {/each}
  </div>
  {#if !items.length}
    {#if failed}
      <div class="hint">封面加载失败</div>
    {:else}
      <div class="loader"><span></span></div>
    {/if}
  {/if}
</div>
<button class="closeWall" aria-label="关闭封面墙" title="关闭"
  onclick={(e) => { e.stopPropagation(); onClose?.(); }}>
  <svg width="15" height="15" viewBox="0 0 15 15" aria-hidden="true">
    <path d="M2.3 2.3l10.4 10.4M12.7 2.3L2.3 12.7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
  </svg>
</button>

<style>
  .wall {
    position: fixed; inset: 0; width: 100%; height: 100dvh;
    overflow: hidden; background: #0b0d10; touch-action: none; cursor: grab;
    user-select: none; -webkit-user-select: none;
  }
  .wall.dragging { cursor: grabbing; }
  /* 拖拽中不做逐帧 transition / hover 重绘，只让 world 的 transform 走合成层 */
  .wall.dragging .tile { transition: none; }
  .wall.dragging .tile:hover { filter: none; }
  .wall.dragging .cap, .wall.dragging .tag { opacity: 0; }
  .world {
    position: absolute; left: 0; top: 0; will-change: transform;
    transform: translate3d(0, 0, 0);
  }
  .tile {
    position: absolute; left: 0; top: 0; padding: 0; border: 0; overflow: hidden;
    border-radius: 0; background: #16191f; cursor: pointer;
    transition: transform .42s cubic-bezier(.22,.9,.24,1), width .42s cubic-bezier(.22,.9,.24,1),
      height .42s cubic-bezier(.22,.9,.24,1), box-shadow .3s, filter .3s;
    contain: layout style paint;
  }
  .tile:hover { filter: brightness(1.12); }
  .tile.grown { z-index: 3; box-shadow: 0 18px 60px #000b; outline: 2px solid #e8e2d4; }
  .tile img { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }
  .ph {
    display: grid; place-items: center; width: 100%; height: 100%;
    background: #16191f; color: #5d626d; font-size: 13px;
  }
  .cap {
    position: absolute; left: 0; right: 0; bottom: 0; padding: 26px 12px 10px;
    display: flex; flex-direction: column; gap: 2px; text-align: left;
    background: linear-gradient(transparent, #000000c9 62%);
    opacity: 0; transform: translateY(6px); transition: opacity .25s, transform .25s;
  }
  .tile:hover .cap, .tile.grown .cap { opacity: 1; transform: none; }
  .cap b { color: #f4f1e8; font-size: 13px; font-weight: 600; line-height: 1.25;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cap em { color: #b9b4a6; font-size: 11px; font-style: normal;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tag {
    position: absolute; top: 8px; left: 8px; padding: 2px 7px; border-radius: 999px;
    background: #000000a8; color: #ded9ca; font-size: 10px; letter-spacing: .04em;
    opacity: 0; transition: opacity .25s;
  }
  .tile:hover .tag { opacity: 1; }
  .closeWall {
    position: fixed; z-index: 50; pointer-events: auto;
    top: calc(10px + env(safe-area-inset-top, 0px)); right: 12px;
    width: 38px; height: 38px; border-radius: 50%;
    display: grid; place-items: center;
    background: #fff; color: #111; font-size: 21px; font-weight: 700; line-height: 1;
    box-shadow: 0 2px 12px #0009; cursor: pointer;
    transition: background .15s, transform .15s;
  }
  .closeWall:hover { background: #d8ff3e; transform: scale(1.06); }
  .loader {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
    width: 120px; height: 2px; border-radius: 2px; overflow: hidden; background: #ffffff1a;
  }
  .loader span {
    display: block; width: 42%; height: 100%; border-radius: 2px;
    background: #ffffffd0; animation: sweep 1.15s ease-in-out infinite;
  }
  @keyframes sweep {
    0% { transform: translateX(-130%); }
    100% { transform: translateX(330%); }
  }
  .hint {
    position: absolute; left: 50%; top: 50%; transform: translateX(-50%);
    color: #8d887a; font-size: 12px; pointer-events: none;
  }
</style>
