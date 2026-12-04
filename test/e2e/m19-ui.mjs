import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const p = await c.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
const out = {};
await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
await p.waitForSelector('.row .main', { timeout: 25000 });
await p.locator('.row .main').first().click();
await p.waitForFunction(() => { const a = document.querySelector('audio'); return a && a.readyState >= 2 && !a.paused; }, { timeout: 45000 }).catch(() => {});
await p.waitForTimeout(800);
await p.locator('.bar .info').click();
await p.waitForSelector('.npDock', { timeout: 15000 });
await p.waitForTimeout(600);
out.playing = await p.evaluate(() => ({
  pausedLayer: document.querySelectorAll('.paused').length,
  coverRow: document.querySelectorAll('.coverRow').length,
  panelPct: Math.round((document.querySelector('.panelBox').getBoundingClientRect().height / window.innerHeight) * 100),
  sheetH: Math.round(document.querySelector('.overlay .sheet').getBoundingClientRect().height),
  lyricLines: document.querySelectorAll('.panel li').length,
}));

// 暂停
await p.locator('.npDock .main').click();
await p.waitForTimeout(700);
out.paused = await p.evaluate(() => {
  const pz = document.querySelector('.paused');
  const cover = document.querySelector('.bigCover');
  const bg = document.querySelector('.blurBg');
  const a = document.querySelector('audio');
  return {
    layer: !!pz, coverW: cover ? Math.round(cover.getBoundingClientRect().width) : 0,
    bgFilter: bg ? getComputedStyle(bg).filter : '',
    audioPaused: a ? a.paused : null,
  };
});
await p.screenshot({ path: 'test/e2e/shots/m19-paused.png' });

// 点任意处继续
await p.locator('.paused').click({ position: { x: 30, y: 30 } });
await p.waitForTimeout(800);
out.resumed = await p.evaluate(() => ({ layer: document.querySelectorAll('.paused').length, audioPaused: document.querySelector('audio').paused }));
await p.screenshot({ path: 'test/e2e/shots/m19-playing.png' });
out.errors = errs.slice(0, 3);
await b.close();
console.log(JSON.stringify(out, null, 1));