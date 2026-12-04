import { chromium } from 'playwright';
const b = await chromium.launch();
async function probe(vp, mobile) {
  const c = await b.newContext({ viewport: vp, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 3 : 1 });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:5180/search', { waitUntil: 'networkidle' });
  await p.waitForSelector('.row .main', { timeout: 25000 });
  await p.locator('.row .main').first().click();
  await p.waitForTimeout(2500);
  const m = await p.evaluate(() => {
    const bar = document.querySelector('.playerBar');
    if (!bar) return { none: true };
    const r = bar.getBoundingClientRect();
    const cover = bar.querySelector('.thumb').getBoundingClientRect();
    const btn = bar.querySelector('.main').getBoundingClientRect();
    const tab = document.querySelector('.tabbar')?.getBoundingClientRect();
    return {
      barH: Math.round(r.height),
      coverH: Math.round(cover.height),
      coverAboveBar: Math.round(r.top - cover.top),
      btnW: Math.round(btn.width),
      btnCenterOffset: Math.round(Math.abs((r.right - 16) - (btn.left + btn.width / 2))),
      footHeight: tab ? Math.round(r.bottom - tab.top) : null,
      barBg: getComputedStyle(bar).backgroundColor,
    };
  });
  await p.screenshot({ path: 'test/e2e/shots/m18-' + (mobile ? 'mobile' : 'desktop') + '.png' });
  await c.close();
  return m;
}
console.log('MOBILE', JSON.stringify(await probe({ width: 390, height: 844 }, true)));
console.log('DESKTOP', JSON.stringify(await probe({ width: 1440, height: 900 }, false)));
await b.close();
