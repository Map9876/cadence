import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const p = await c.newPage();
const cdp = await c.newCDPSession(p);
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
const out = {};

const touchDrag = async (x, y0, dy) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (dy * i) / steps }] });
    await new Promise((r) => setTimeout(r, 16));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};

// ---------- 简介 ----------
await p.goto(BASE + '/playlist/2065854146', { waitUntil: 'networkidle' });
await p.waitForSelector('.body', { timeout: 25000 });
await p.locator('button', { hasText: '展开' }).first().click().catch(() => {});
await p.waitForTimeout(700);
out.descBlur = await p.evaluate(() => {
  const bd = document.querySelector('.overlay .backdrop');
  return bd ? getComputedStyle(bd).backdropFilter : 'no-overlay';
});

// 从正文中间下拉（scrollTop=0）
const bodyBox = await p.locator('.sheetBody').boundingBox();
await touchDrag(195, bodyBox.y + 60, 150);
await p.waitForTimeout(80);
const midClose = await p.evaluate(() => {
  const sheet = document.querySelector('.overlay .sheet');
  return { overlay: document.querySelectorAll('.overlay').length, transform: sheet ? getComputedStyle(sheet).transform : 'none' };
});
await p.waitForTimeout(400);
const afterClose = await p.locator('.overlay').count();
out.descDrag = { midOverlay: midClose.overlay, midTransform: midClose.transform, after400ms: afterClose };

// ---------- 播放页 ----------
await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
await p.waitForSelector('.row .main', { timeout: 25000 });
await p.locator('.row .main').first().click();
await p.waitForFunction(() => { const a = document.querySelector('audio'); return a && a.readyState >= 2 && !a.paused; }, { timeout: 45000 }).catch(() => {});
await p.waitForTimeout(800);
await p.locator('.bar .info').click();
await p.waitForTimeout(800);
out.npBlur = await p.evaluate(() => getComputedStyle(document.querySelector('.overlay .backdrop')).backdropFilter);

// 锁定 → 拖 220 不应关闭
await p.locator('.lockBtn').click();
await p.waitForTimeout(300);
const coverBox = await p.locator('.coverRow').boundingBox();
await touchDrag(195, coverBox.y + 40, 220);
await p.waitForTimeout(500);
out.locked = { overlay: await p.locator('.overlay').count(), stored: await p.evaluate(() => localStorage.getItem('cadence.npLocked')) };

// 解锁 → 拖 150 关闭（带动画）
await p.locator('.lockBtn').click();
await p.waitForTimeout(250);
await touchDrag(195, coverBox.y + 40, 150);
await p.waitForTimeout(80);
const npMid = await p.evaluate(() => ({
  overlay: document.querySelectorAll('.overlay').length,
  transform: document.querySelector('.overlay .sheet') ? getComputedStyle(document.querySelector('.overlay .sheet')).transform : 'none',
}));
await p.waitForTimeout(400);
out.npDrag = { midOverlay: npMid.overlay, midTransform: npMid.transform, after400ms: await p.locator('.overlay').count() };

out.errors = errs.slice(0, 3);
await b.close();
console.log(JSON.stringify(out, null, 1));