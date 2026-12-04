import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const OUT = new URL('./shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE ?? 'http://127.0.0.1:5180';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
const log = {};

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('section', { timeout: 20000 });
log.homeSections = await page.locator('section').count();
log.homeTitles = await page.locator('section h2').allInnerTexts();
log.homeMvCards = await page.locator('a.card').count();
await page.screenshot({ path: OUT + 'm2-home-mobile.png' });

await page.locator('.tabbar a[href="/mv"]').click();
await page.waitForURL('**/mv', { timeout: 10000 });
await page.waitForSelector('a.card', { timeout: 20000 });
log.mvCountBefore = await page.locator('a.card').count();
await page.locator('.group button', { hasText: '港台' }).first().click();
await page.waitForTimeout(2500);
log.mvCountAfterFilter = await page.locator('a.card').count();
log.mvFilterLabel = await page.locator('.group button.on').first().innerText();
await page.screenshot({ path: OUT + 'm2-mvwall-mobile.png' });

await page.locator('a.card').first().click();
await page.waitForURL('**/mv/*', { timeout: 10000 });
await page.waitForSelector('video', { timeout: 25000 });
await page.locator('video').evaluate((v) => v.play().catch(() => {}));
await page.waitForTimeout(3500);
log.mvVideo = await page.locator('video').evaluate((v) => ({ readyState: v.readyState, currentTime: +v.currentTime.toFixed(2), videoWidth: v.videoWidth, duration: +v.duration.toFixed(1) }));
await page.screenshot({ path: OUT + 'm2-mvdetail-mobile.png' });

await page.goto(BASE + '/charts', { waitUntil: 'networkidle' });
await page.waitForSelector('a.tile', { timeout: 20000 });
log.chartsCount = await page.locator('a.tile').count();
await page.locator('a.tile').first().click();
await page.waitForURL('**/charts/*', { timeout: 10000 });
await page.waitForSelector('.row', { timeout: 25000 });
log.chartTracks = await page.locator('.row').count();
await page.screenshot({ path: OUT + 'm2-chart-mobile.png' });

await page.goto(BASE + '/search', { waitUntil: 'networkidle' });
await page.waitForSelector('.row', { timeout: 25000 });
log.searchRows = await page.locator('.row').count();
const moreBtns = page.locator('button.more');
log.versionButtons = await moreBtns.count();
if (log.versionButtons > 0) {
  log.versionLabel = await moreBtns.first().innerText();
  await moreBtns.first().click();
  await page.waitForTimeout(700);
  log.searchRowsAfterExpand = await page.locator('.row').count();
}
await page.locator('.row .main').first().click();
await page.waitForFunction(() => { const a = document.querySelector('audio'); return a && a.readyState >= 2 && !a.paused; }, { timeout: 45000 }).catch(() => {});
await page.waitForTimeout(2200);
const before = await page.evaluate(() => { const a = document.querySelector('audio'); return a ? +a.currentTime.toFixed(2) : -1; });

await page.locator('.tabbar a[href="/charts"]').click();
await page.waitForURL('**/charts', { timeout: 10000 });
await page.waitForTimeout(2500);
const after = await page.evaluate(() => { const a = document.querySelector('audio'); return a ? { t: +a.currentTime.toFixed(2), paused: a.paused, src: (a.getAttribute('src') || '').slice(0, 22) } : null; });
log.playbackAcrossPages = { before, after };

await page.goto(BASE + '/library', { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
log.librarySections = await page.locator('section').count();
log.consoleErrors = errors.slice(0, 6);
await page.screenshot({ path: OUT + 'm2-library-mobile.png' });

await browser.close();
console.log(JSON.stringify(log, null, 2));
