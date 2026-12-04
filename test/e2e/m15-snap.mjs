import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const p = await c.newPage();
const cdp = await c.newCDPSession(p);
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
const out = {};

async function swipe(x, y0, dy, steps = 8) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (dy * i) / steps }] });
    await new Promise((r) => setTimeout(r, 14));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
await p.waitForSelector('.row .main', { timeout: 25000 });
await p.locator('.row .main').first().click();
await p.waitForFunction(() => { const a = document.querySelector('audio'); return a && a.readyState >= 2; }, { timeout: 45000 }).catch(() => {});
await p.locator('.bar .info').click();
await p.waitForSelector('.lockBtn', { timeout: 15000 });
await p.waitForTimeout(600);

out.backdrop = await p.evaluate(() => {
  const bd = getComputedStyle(document.querySelector('.overlay .backdrop'));
  return { bg: bd.backgroundColor, filter: bd.backdropFilter };
});
const h0 = await p.evaluate(() => Math.round(document.querySelector('.overlay .sheet').getBoundingClientRect().height));

// 上滑 90px → 应吸附 full
const cover = await p.locator('.coverRow').boundingBox();
await swipe(195, cover.y + 60, -90);
await p.waitForTimeout(500);
out.afterSwipeUp = await p.evaluate(() => {
  const s = document.querySelector('.overlay .sheet').getBoundingClientRect();
  const panel = document.querySelector('.panelBox').getBoundingClientRect();
  const lines = [...document.querySelectorAll('.panelBox li')].filter((li) => li.getBoundingClientRect().top >= panel.top && li.getBoundingClientRect().bottom <= panel.bottom).length;
  return { h: Math.round(s.height), vh: window.innerHeight, panelH: Math.round(panel.height), panelPct: Math.round((panel.height / window.innerHeight) * 100), visibleLines: lines, coverHidden: !document.querySelector('.coverRow') || getComputedStyle(document.querySelector('.coverRow')).display === 'none' };
});

// full 下滑 80px → 回到 default，不关闭
const panelBox = await p.locator('.panelBox').boundingBox();
await p.evaluate(() => { const el = document.querySelector('.panelBox'); if (el) el.scrollTop = 0; });
await swipe(195, 300, 80);
await p.waitForTimeout(500);
out.fullSwipeDown = await p.evaluate(() => ({ overlay: document.querySelectorAll('.overlay').length, h: Math.round(document.querySelector('.overlay .sheet').getBoundingClientRect().height) }));

// default 下滑 160px → 关闭
await swipe(195, 300, 160);
await p.waitForTimeout(600);
out.defaultSwipeDown = { overlay: await p.locator('.overlay').count() };

// 下载页
await p.goto(BASE + '/downloads', { waitUntil: 'networkidle' });
await p.waitForTimeout(500);
out.downloads = await p.evaluate(() => {
  const hint = document.querySelector('.hint');
  const card = document.querySelector('.card');
  const tr = document.querySelector('.titleRow').getBoundingClientRect();
  return { hintVisible: !!hint, titleRowH: Math.round(tr.height), firstCardTop: Math.round(card.getBoundingClientRect().top), tabs: document.querySelectorAll('.tabbar a').length };
});
await p.screenshot({ path: 'test/e2e/shots/m15-downloads.png' });

out.errors = errs.slice(0, 3);
await b.close();
console.log(JSON.stringify({ h0, ...out }, null, 1));
