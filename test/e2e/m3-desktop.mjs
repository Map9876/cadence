import { chromium } from 'playwright';
const OUT = new URL('./shots/', import.meta.url).pathname;
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await c.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
const out = {};
const paths = ['/', '/search', '/mv', '/charts', '/library'];
for (const path of paths) {
  await p.goto('http://127.0.0.1:5180' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  out[path] = {
    overflow: await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    nav: await p.locator('.nav a').count(),
    sections: await p.locator('section').count(),
  };
  const safe = path === '/' ? 'home' : path.slice(1);
  await p.screenshot({ path: OUT + 'm3-desktop-' + safe + '.png' });
}
out.errors = errs.slice(0, 3);
await b.close();
console.log(JSON.stringify(out));
