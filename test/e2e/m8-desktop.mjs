import { chromium } from 'playwright';
const b = await chromium.launch();
for (const v of [{ w: 1440, h: 900, n: 'desktop' }, { w: 768, h: 1024, n: 'tablet' }]) {
  const c = await b.newContext({ viewport: { width: v.w, height: v.h } });
  const p = await c.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://127.0.0.1:5180/mv', { waitUntil: 'networkidle' });
  await p.waitForSelector('a.card');
  const mv = await p.evaluate(() => {
    const chips = document.querySelector('.chipRow');
    const cards = [...document.querySelectorAll('a.card')];
    return {
      chipsBottom: chips ? Math.round(chips.getBoundingClientRect().bottom) : 0,
      visible: cards.filter((el) => el.getBoundingClientRect().bottom <= window.innerHeight).length,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  await p.screenshot({ path: 'test/e2e/shots/m8-mv-' + v.n + '.png' });
  console.log(v.n, JSON.stringify(mv), 'errors=' + errs.length);
  await c.close();
}
await b.close();
