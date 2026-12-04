import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const out = {};

// 桌面
{
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await c.newPage();
  await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
  await p.waitForSelector('.row .main', { timeout: 25000 });
  out.desktopRowTitle = await p.locator('.row .title').first().evaluate((el) => getComputedStyle(el).fontSize);
  await p.locator('.row .main').first().click();
  await p.waitForFunction(() => { const a = document.querySelector('audio'); return a && a.readyState >= 2; }, { timeout: 45000 }).catch(() => {});
  await p.locator('.bar .info').click();
  await p.waitForSelector('.lockBtn', { timeout: 15000 });
  await p.waitForTimeout(700);
  out.desktop = await p.evaluate(() => {
    const btn = document.querySelector('.expandBtn');
    const r = btn ? btn.getBoundingClientRect() : null;
    return {
      expandVisible: !!r && r.width > 0 && r.height > 0,
      expandText: btn ? btn.textContent.trim() : '',
      titleSize: getComputedStyle(document.querySelector('.np .title')).fontSize,
      lyricSize: getComputedStyle(document.querySelector('.panel li button')).fontSize,
      sheetH: Math.round(document.querySelector('.overlay .sheet').getBoundingClientRect().height),
    };
  });
  await p.locator('.expandBtn').click();
  await p.waitForTimeout(600);
  out.desktopAfterExpand = await p.evaluate(() => ({ h: Math.round(document.querySelector('.overlay .sheet').getBoundingClientRect().height), label: document.querySelector('.expandBtn').textContent.trim(), coverHidden: getComputedStyle(document.querySelector('.coverRow')).display === 'none' }));
  await p.screenshot({ path: 'test/e2e/shots/m16-desktop-np.png' });
  await c.close();
}

// 手机：上滑不再改变高度（无抽动）
{
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
  await p.waitForSelector('.row .main', { timeout: 25000 });
  await p.locator('.row .main').first().click();
  await p.waitForTimeout(2200);
  await p.locator('.bar .info').click();
  await p.waitForSelector('.lockBtn', { timeout: 15000 });
  await p.waitForTimeout(600);
  const h0 = await p.evaluate(() => Math.round(document.querySelector('.overlay .sheet').getBoundingClientRect().height));
  const cover = await p.locator('.coverRow').boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: cover.y + 60 }] });
  for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: cover.y + 60 - i * 15 }] }); await new Promise(r => setTimeout(r, 16)); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(500);
  const h1 = await p.evaluate(() => Math.round(document.querySelector('.overlay .sheet').getBoundingClientRect().height));
  await p.locator('.expandBtn').click();
  await p.waitForTimeout(500);
  const h2 = await p.evaluate(() => Math.round(document.querySelector('.overlay .sheet').getBoundingClientRect().height));
  out.mobile = { h0, afterSwipeUp: h1, afterButton: h2 };
  await p.screenshot({ path: 'test/e2e/shots/m16-mobile-np.png' });
  await c.close();
}

await b.close();
console.log(JSON.stringify(out, null, 1));
