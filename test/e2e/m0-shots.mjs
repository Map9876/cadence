import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const OUT = new URL('./shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE ?? 'http://127.0.0.1:5180';
const MP3 = process.env.MP3_URL ?? '';

const sizes = [
  { name: 'desktop-1440x900', viewport: { width: 1440, height: 900 }, ua: undefined },
  { name: 'tablet-768x1024', viewport: { width: 768, height: 1024 }, ua: undefined },
  {
    name: 'mobile-390x844',
    viewport: { width: 390, height: 844 },
    ua: 'Mozilla/5.0 (Linux; Android 13; REALME) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36',
  },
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
  await page.waitForTimeout(600);

  const pill = await page.locator('.pill').first().innerText().catch(() => '');
  const bodyText = await page.locator('body').innerText();
  const hasUnmOk = bodyText.includes('unm ok');

  if (MP3) {
    await page.fill('input[type="url"]', MP3);
    await page.click('button.primary');
    await page.waitForFunction(() => document.querySelector('.result') !== null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(400);
  }

  const result = await page.locator('.result').innerText().catch(() => '');
  await page.screenshot({ path: OUT + s.name + '.png', fullPage: false });

  // 横向溢出检查
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  report.push({ size: s.name, pill, hasUnmOk, result, overflowX: overflow, consoleErrors: errors.slice(0, 3) });
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
