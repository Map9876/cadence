import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const p = await c.newPage();
const cdp = await c.newCDPSession(p);
const out = {};
await p.goto(BASE + '/playlist/2065854146', { waitUntil: 'networkidle' });
await p.waitForSelector('.body', { timeout: 25000 });
await p.locator('button', { hasText: '展开' }).first().click();
await p.waitForSelector('.sheetBody', { timeout: 10000 });
await p.waitForTimeout(500);
out.bgScroll0 = await p.evaluate(() => window.scrollY);
const box = await p.locator('.sheetBody').boundingBox();

// 1) 在正文内向上滚（内容滚动，sheet 不动）
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: box.y + 200 }] });
for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: box.y + 200 - i * 20 }] }); await new Promise(r => setTimeout(r, 14)); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await p.waitForTimeout(400);
out.afterScroll = await p.evaluate(() => ({
  bodyTop: document.querySelector('.sheetBody').scrollTop,
  sheetY: Math.round(new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.overlay .sheet')).transform).m42),
  bgScroll: window.scrollY,
}));

// 2) 回到顶部后下拉 → 只动 sheet，且松手后从当前位置滑出
await p.evaluate(() => { document.querySelector('.sheetBody').scrollTop = 0; });
await p.waitForTimeout(200);
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: box.y + 60 }] });
for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: box.y + 60 + i * 20 }] }); await new Promise(r => setTimeout(r, 14)); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
const samples = [];
for (let i = 0; i < 5; i++) {
  samples.push(await p.evaluate(() => {
    const s = document.querySelector('.overlay .sheet');
    if (!s) return 'gone';
    return Math.round(new DOMMatrixReadOnly(getComputedStyle(s).transform).m42);
  }));
  await new Promise((r) => setTimeout(r, 70));
}
out.closeSamples = samples;
out.bgScrollEnd = await p.evaluate(() => window.scrollY);
await p.waitForTimeout(400);
out.closed = await p.locator('.overlay').count();
console.log(JSON.stringify(out, null, 1));
await b.close();
