import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const out = {};
for (const v of [{ w: 1440, h: 900, n: 'desktop' }, { w: 1024, h: 768, n: 'mid' }, { w: 390, h: 844, n: 'mobile' }]) {
  const c = await b.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: v.n === 'mobile' ? 3 : 1 });
  const p = await c.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  await p.goto(BASE + '/', { waitUntil: 'networkidle' });
  await p.waitForSelector('main', { timeout: 20000 });
  await p.waitForTimeout(600);
  out[v.n] = await p.evaluate(() => {
    const rail = document.querySelector('.rail');
    const right = document.querySelector('.rightWrap');
    const tab = document.querySelector('.tabbar');
    const r = (el) => (el ? Math.round(el.getBoundingClientRect().width) : 0);
    const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    return {
      railW: r(rail), railVisible: vis(rail),
      rightW: r(right), rightVisible: vis(right),
      tabVisible: vis(tab),
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  out[v.n].errors = errs.length;
  await p.screenshot({ path: 'test/e2e/shots/m17-' + v.n + '.png' });
  await c.close();
}
await b.close();
console.log(JSON.stringify(out, null, 1));
