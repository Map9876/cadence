import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const OUT = new URL('./shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE ?? 'http://127.0.0.1:5180';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const p = await c.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const log = {};

// 搜索五 tab
await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
await p.waitForSelector('.row', { timeout: 25000 });
log.tabSong = await p.locator('.row').count();
for (const [label, sel] of [['歌手', 'a.tile'], ['专辑', 'a.tile'], ['歌单', 'a.tile'], ['MV', 'a.card']]) {
  await p.locator('.tabs button', { hasText: label }).first().click();
  await p.waitForTimeout(2200);
  log['tab' + label] = await p.locator(sel).count();
}
await p.screenshot({ path: OUT + 'm3-search-mv.png' });

// 收藏
await p.locator('.tabs button', { hasText: '单曲' }).first().click();
await p.waitForTimeout(2000);
await p.waitForSelector('.row', { timeout: 20000 });
const heart = p.locator('.row .heart').first();
const beforeFav = await heart.getAttribute('class');
await heart.click();
await p.waitForTimeout(700);
log.favBefore = beforeFav; log.favAfter = await heart.getAttribute('class');
await p.reload({ waitUntil: 'networkidle' });
await p.waitForSelector('.row .heart', { timeout: 20000 });
log.favAfterReload = await p.locator('.row .heart').first().getAttribute('class');

// 播放 + 全屏 Now Playing + 歌词
await p.locator('.row .main').first().click();
await p.waitForFunction(() => { const a = document.querySelector('audio'); return a && a.readyState >= 2 && !a.paused; }, { timeout: 45000 }).catch(() => {});
await p.waitForTimeout(1500);
await p.locator('.player .info, .bar .info').first().click();
await p.waitForTimeout(1200);
log.nowPlaying = await p.locator('.overlay .sheet').count();
log.lyricLines = await p.locator('.overlay li').count();
log.lyricActive = await p.locator('.overlay li.active').count();
await p.screenshot({ path: OUT + 'm3-nowplaying.png' });
const tBefore = await p.evaluate(() => { const a = document.querySelector('audio'); return a ? +a.currentTime.toFixed(1) : -1; });
if (log.lyricLines > 6) {
  await p.locator('.overlay li button').nth(6).click();
  await p.waitForTimeout(900);
}
const tAfter = await p.evaluate(() => { const a = document.querySelector('audio'); return a ? +a.currentTime.toFixed(1) : -1; });
log.lyricSeek = { tBefore, tAfter };

// 队列
await p.locator('.overlay .tabs button', { hasText: '队列' }).first().click();
await p.waitForTimeout(500);
log.queueCount = await p.locator('.overlay li').count();
log.queueBefore = await p.locator('.overlay li .pick b').first().innerText();
if (log.queueCount > 1) {
  await p.locator('.overlay li .del').nth(1).click();
  await p.waitForTimeout(500);
}
log.queueAfterRemove = await p.locator('.overlay li').count();
await p.screenshot({ path: OUT + 'm3-queue.png' });

// 首页猜你喜欢
await p.goto(BASE + '/', { waitUntil: 'networkidle' });
await p.waitForSelector('section', { timeout: 20000 });
log.homeSections = await p.locator('section h2').allInnerTexts();
await p.screenshot({ path: OUT + 'm3-home.png' });

log.errors = errs.slice(0, 5);
await b.close();
console.log(JSON.stringify(log, null, 2));
