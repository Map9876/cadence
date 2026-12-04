import { chromium } from 'playwright';
const OUT = new URL('./shots/', import.meta.url).pathname;
const BASE = process.env.BASE ?? 'http://127.0.0.1:5180';
const b = await chromium.launch();
for (const v of [{ w: 1440, h: 900, n: 'desktop' }, { w: 768, h: 1024, n: 'tablet' }]) {
  const c = await b.newContext({ viewport: { width: v.w, height: v.h } });
  const p = await c.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.waitForSelector('section');
  await p.screenshot({ path: OUT + 'm2-home-' + v.n + '.png' });
  await p.goto(BASE + '/mv', { waitUntil: 'networkidle' });
  await p.waitForSelector('a.card');
  await p.screenshot({ path: OUT + 'm2-mvwall-' + v.n + '.png' });
  const navVisible = await p.locator('.nav a').first().isVisible();
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(v.n, JSON.stringify({ navVisible, overflow, errors: errs.length }));
  await c.close();
}
await b.close();
