import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const out = {};

async function newPage() {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  return { c, p, cdp };
}

async function drag(cdp, x, y0, dy) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (dy * i) / 8 }] });
    await new Promise((r) => setTimeout(r, 16));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function openPlayer(p) {
  await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
  await p.waitForSelector('.row .main', { timeout: 25000 });
  await p.locator('.row .main').first().click();
  await p.waitForFunction(() => { const a = document.querySelector('audio'); return a && a.readyState >= 2; }, { timeout: 45000 }).catch(() => {});
  await p.locator('.bar .info').click();
  await p.waitForSelector('.lockBtn', { timeout: 15000 });
  await p.waitForTimeout(500);
}

// ---- 简介抽屉：无模糊 / 整块可拖 / 关闭有动画 ----
{
  const { c, p, cdp } = await newPage();
  await p.goto(BASE + '/playlist/2065854146', { waitUntil: 'networkidle' });
  await p.waitForSelector('.body', { timeout: 25000 });
  await p.locator('button', { hasText: '展开' }).first().click();
  await p.waitForSelector('.sheetBody', { timeout: 10000 });
  out.descBlur = await p.evaluate(() => getComputedStyle(document.querySelector('.overlay .backdrop')).backdropFilter);
  const box = await p.locator('.sheetBody').boundingBox();
  await drag(cdp, 195, box.y + 80, 160);
  await p.waitForTimeout(90);
  out.descClosingMid = await p.evaluate(() => ({ overlay: document.querySelectorAll('.overlay').length, transform: document.querySelector('.overlay .sheet') ? getComputedStyle(document.querySelector('.overlay .sheet')).transform : 'gone' }));
  await p.waitForTimeout(420);
  out.descAfter = await p.locator('.overlay').count();
  await c.close();
}

// ---- 播放页：模糊 / 锁定 / 解锁后带动画关闭 ----
{
  const { c, p, cdp } = await newPage();
  await openPlayer(p);
  out.npBlur = await p.evaluate(() => getComputedStyle(document.querySelector('.overlay .backdrop')).backdropFilter);
  out.npSheet = await p.evaluate(() => { const s = document.querySelector('.overlay .sheet'); const r = s.getBoundingClientRect(); return { h: Math.round(r.height), top: Math.round(r.top), gapPct: Math.round((r.top / window.innerHeight) * 100), innerScroll: s.scrollHeight - s.clientHeight }; });
  const cover = await p.locator('.coverRow').boundingBox();
  await p.locator('.lockBtn').click();
  await p.waitForTimeout(250);
  await drag(cdp, 195, cover.y + 40, 220);
  await p.waitForTimeout(500);
  out.lock = { overlay: await p.locator('.overlay').count(), stored: await p.evaluate(() => localStorage.getItem('cadence.npLocked')) };
  await p.locator('.lockBtn').click();
  await p.waitForTimeout(250);
  await drag(cdp, 195, cover.y + 40, 150);
  await p.waitForTimeout(90);
  out.npClosingMid = await p.evaluate(() => ({ overlay: document.querySelectorAll('.overlay').length, transform: document.querySelector('.overlay .sheet') ? getComputedStyle(document.querySelector('.overlay .sheet')).transform : 'gone' }));
  await p.waitForTimeout(420);
  out.npAfter = await p.locator('.overlay').count();
  await c.close();
}

// ---- 锁持久化：新上下文需带同一 storage，用同一 page reload ----
{
  const { c, p } = await newPage();
  await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
  await p.evaluate(() => localStorage.setItem('cadence.npLocked', '1'));
  await openPlayer(p);
  out.lockPersist = await p.evaluate(() => ({ stored: localStorage.getItem('cadence.npLocked'), lockClass: document.querySelector('.lockBtn')?.className }));
  await c.close();
}

await b.close();
console.log(JSON.stringify(out, null, 1));
