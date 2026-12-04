import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
const p = await c.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
const out = {};
await p.goto(BASE + '/search', { waitUntil: 'networkidle' });
async function waitRows() {
  for (let i = 0; i < 3; i++) {
    const ok = await p.waitForSelector('.row .main', { timeout: 12000 }).then(() => true).catch(() => false);
    if (ok) return true;
    await p.reload({ waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
  }
  return false;
}
await waitRows();
await p.locator('.row .main').first().click();
await p.waitForFunction(() => { const a = document.querySelector('audio'); return a && a.readyState >= 2; }, { timeout: 45000 }).catch(() => {});
await p.waitForTimeout(800);
await p.locator('.bar .info').click();
await p.waitForSelector('.npDock', { timeout: 15000 });
await p.waitForTimeout(500);

// 暂停：封面完整（先确保在播放，再暂停）
const wasPaused = await p.evaluate(() => document.querySelector('audio').paused);
if (wasPaused) { await p.locator('.npDock .row .main').click(); await p.waitForTimeout(800); }
await p.locator('.npDock .row .main').click();
await p.waitForTimeout(700);
out.pausedCover = await p.evaluate(() => {
  const pz = document.querySelector('.paused').getBoundingClientRect();
  const cv = document.querySelector('.bigCover').getBoundingClientRect();
  return { w: Math.round(cv.width), h: Math.round(cv.height), square: Math.abs(cv.width - cv.height) < 1,
           inside: cv.left >= pz.left - 1 && cv.right <= pz.right + 1 && cv.top >= pz.top - 1 && cv.bottom <= pz.bottom + 1 };
});
await p.screenshot({ path: 'test/e2e/shots/m20-paused.png' });

// 恢复播放
await p.locator('.paused').click({ position: { x: 20, y: 20 } });
await p.waitForTimeout(600);

// 更多：浮层不推挤
const before = await p.locator('.npDock .row .main').boundingBox();
await p.locator('.npDock .moreBtn').click();
await p.waitForTimeout(400);
const after = await p.locator('.npDock .row .main').boundingBox();
out.popover = await p.evaluate(() => {
  const t = document.querySelector('.tools');
  return { exists: !!t, shadow: t ? getComputedStyle(t).boxShadow !== 'none' : false, radius: t ? getComputedStyle(t).borderRadius : '' };
});
out.popover.mainShift = Math.round(Math.abs(before.y - after.y));
await p.screenshot({ path: 'test/e2e/shots/m20-popover.png' });

// 锁定
await p.locator('.npDock .moreBtn').click();
await p.waitForTimeout(200);
await p.locator('.topline .iconBtn').nth(1).click();
await p.waitForTimeout(500);
out.lock = await p.evaluate(() => ({
  toast: document.querySelector('.toast')?.textContent ?? '',
  overlay: !!document.querySelector('.lockOverlay'),
  pill: !!document.querySelector('.unlockPill'),
  stored: localStorage.getItem('cadence.lock'),
}));

// 关闭播放页后：列表仍不可点，胶囊仍在
await p.keyboard.press('Escape');
await p.waitForTimeout(600);
const urlBefore = p.url();
await p.locator('.row .main').first().click({ force: true }).catch(() => {});
await p.waitForTimeout(600);
out.afterCloseLocked = { overlay: await p.locator('.lockOverlay').count(), pill: await p.locator('.unlockPill').count(), urlSame: p.url() === urlBefore };

// 解锁
await p.locator('.unlockPill').click();
await p.waitForTimeout(400);
out.unlocked = { overlay: await p.locator('.lockOverlay').count(), stored: await p.evaluate(() => localStorage.getItem('cadence.lock')) };
out.errors = errs.slice(0, 3);
await b.close();
console.log(JSON.stringify(out, null, 1));