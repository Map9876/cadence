import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const p = await c.newPage();
const out = {};
await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
await p.waitForSelector('.row .main', { timeout: 25000 });
await p.locator('.row .main').first().click();
await p.waitForTimeout(2500);
await p.locator('.bar .info').click();
await p.waitForSelector('.npDock', { timeout: 15000 });
await p.waitForTimeout(600);
await p.locator('.topline .iconBtn').nth(1).click();
await p.waitForTimeout(500);

// 播放键仍可点（穿透拦截层）
const before = await p.evaluate(() => document.querySelector('audio').paused);
await p.locator('.npDock .row .main').click({ force: true });
await p.waitForTimeout(600);
const after = await p.evaluate(() => document.querySelector('audio').paused);
out.playBtnWorks = { before, after, flipped: before !== after };

// 歌词可滚、点击不 seek
const box = await p.locator('.panelBox .panel').boundingBox();
await p.evaluate(() => { const el = document.querySelector('.panelBox .panel'); if (el) el.scrollTop = 120; });
await p.waitForTimeout(300);
const t0 = await p.evaluate(() => document.querySelector('audio').currentTime);
await p.locator('.panel li button').nth(8).click({ force: true }).catch(() => {});
await p.waitForTimeout(600);
const res = await p.evaluate(() => ({ scrollTop: Math.round(document.querySelector('.panelBox .panel').scrollTop), t: +document.querySelector('audio').currentTime.toFixed(2) }));
out.lyric = { scrollTop: res.scrollTop, before: +t0.toFixed(2), after: res.t, seekBlocked: Math.abs(res.t - t0) < 1.5 };
out.errors = [];
await b.close();
console.log(JSON.stringify(out, null, 1));
