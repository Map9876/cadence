import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const OUT = new URL('./shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE ?? 'http://127.0.0.1:5180';

const sizes = [
  { name: 'm1-desktop-1440x900', viewport: { width: 1440, height: 900 } },
  { name: 'm1-tablet-768x1024', viewport: { width: 768, height: 1024 } },
  { name: 'm1-mobile-390x844', viewport: { width: 390, height: 844 }, ua: 'Mozilla/5.0 (Linux; Android 13; REALME) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36' },
];

const browser = await chromium.launch();
const report = [];
for (const s of sizes) {
  const ctx = await browser.newContext({ viewport: s.viewport, userAgent: s.ua, deviceScaleFactor: s.ua ? 3 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.list li', { timeout: 20000 });

  const rowCount = await page.locator('.list li').count();

  // 点第 1 首（VIP），等播放真正开始
  await page.locator('.list li .row').first().click();
  await page.waitForFunction(() => {
    const a = document.querySelector('audio');
    return a && a.readyState >= 2 && !a.paused;
  }, { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(2500);

  const audio = await page.evaluate(() => {
    const a = document.querySelector('audio');
    return a ? { readyState: a.readyState, currentTime: +a.currentTime.toFixed(2), duration: +a.duration.toFixed(1), paused: a.paused, src: a.getAttribute('src') } : null;
  });
  const badge = await page.locator('.player .psub').innerText().catch(() => '');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  await page.screenshot({ path: OUT + s.name + '.png' });
  report.push({ size: s.name, rowCount, audio, badge: badge.split(String.fromCharCode(10)).join(' '), overflowX: overflow, consoleErrors: errors.slice(0, 3) });
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
