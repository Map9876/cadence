import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const p = await c.newPage();
const out = {};
await p.goto(BASE + '/playlist/2859214503', { waitUntil: 'networkidle' });
await p.waitForSelector('.hero', { timeout: 25000 });
await p.waitForTimeout(800);
out.desc = await p.evaluate(() => {
  const body = document.querySelector('.body');
  if (!body) return { found: false };
  const cs = getComputedStyle(body);
  const lh = parseFloat(cs.lineHeight) || 21.45;
  const h = body.getBoundingClientRect().height;
  return { found: true, clampClass: body.classList.contains('clamp'), height: Math.round(h), lines: Math.round(h / lh), scrollHeight: body.scrollHeight, truncated: body.scrollHeight > body.clientHeight + 2, clampProp: cs.webkitLineClamp, overflow: cs.overflow };
});
const btn = await p.locator('button', { hasText: '播放全部' }).first().boundingBox();
out.playBtn = btn ? { top: Math.round(btn.y), bottom: Math.round(btn.y + btn.height) } : null;
await p.screenshot({ path: 'test/e2e/shots/m8-desc.png' });

await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
await p.waitForSelector('.row .main', { timeout: 25000 });
await p.locator('.row .main').first().click();
await p.waitForFunction(() => { const a = document.querySelector('audio'); return a && a.readyState >= 2 && !a.paused; }, { timeout: 45000 }).catch(() => {});
await p.locator('.bar .info').first().click();
await p.waitForTimeout(1500);
out.nowPlaying = await p.evaluate(() => {
  const sheet = document.querySelector('.overlay .sheet');
  const box = document.querySelector('.panelBox');
  return { sheetH: sheet ? Math.round(sheet.getBoundingClientRect().height) : 0, sheetScroll: sheet ? sheet.scrollHeight : 0, fitsNoScroll: sheet ? sheet.scrollHeight <= sheet.getBoundingClientRect().height + 2 : false, panelH: box ? Math.round(box.getBoundingClientRect().height) : 0 };
});
await p.screenshot({ path: 'test/e2e/shots/m8-nowplaying.png' });
await b.close();
console.log(JSON.stringify(out, null, 1));
