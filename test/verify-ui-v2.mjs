import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/test/shots/v2';
const report = { steps: [], errors: [], layout: {} };
const step = (n, d) => { report.steps.push({ name: n, detail: d }); console.log('PASS', n, d ?? ''); };
const fail = (n, d) => { report.errors.push('FAIL ' + n + ': ' + d); console.log('FAIL', n, d); };

async function lyricsFlow(page, tag) {
  // 播一首歌
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const row = page.locator('section .rows .row .main').first();
  await row.click();
  await page.waitForTimeout(3500);
  await page.getByRole('button', { name: '打开播放页' }).click();
  await page.waitForTimeout(700);

  // 确保处于暂停态（保留大封面）
  const npMain = page.locator('.npDock .main');
  if (await page.locator('.paused').count() === 0 && await npMain.getAttribute('aria-label') === '暂停') {
    await npMain.click();
    await page.waitForTimeout(500);
  }
  const paused = await page.locator('.paused').count();
  const blur = await page.locator('.paused .blurBg').count();
  const entry = await page.locator('.lyricEntry').count();
  await page.screenshot({ path: `${OUT}/${tag}-paused.png` });
  if (paused && blur && entry) step(tag + ' paused cover kept', 'blur+entry present');
  else fail(tag + ' paused cover', `paused=${paused} blur=${blur} entry=${entry}`);

  // 锁按钮热区
  const box = await page.locator('.topline .lockBtn').boundingBox();
  if (box && box.width >= 40 && box.height >= 40) step(tag + ' lock hit area', `${box.width}x${box.height}`);
  else fail(tag + ' lock hit area', JSON.stringify(box));

  // 上弹全屏字幕
  await page.locator('.lyricEntry').click();
  await page.waitForTimeout(900);
  if (await page.locator('.lyricsOverlay').count()) step(tag + ' lyrics overlay opened', 'yes');
  else { fail(tag + ' lyrics overlay', 'not opened'); return; }
  await page.screenshot({ path: `${OUT}/${tag}-lyrics.png` });

  // 字幕页暂停不退出：点播放再暂停
  const main = page.locator('.loDock .loMain');
  await main.click();
  await page.waitForTimeout(600);
  await main.click();
  await page.waitForTimeout(500);
  if (await page.locator('.lyricsOverlay').count()) step(tag + ' overlay survives pause', 'yes');
  else fail(tag + ' overlay survives pause', 'closed');

  await page.getByRole('button', { name: '收起字幕' }).click();
  await page.waitForTimeout(400);
  if (await page.locator('.lyricsOverlay').count() === 0) step(tag + ' overlay closed', 'yes');
  else fail(tag + ' overlay closed', 'still open');

  // 关掉播放页抽屉，后续才能点全局按钮
  const backdrop = page.locator('[aria-label="正在播放"] .backdrop');
  if (await backdrop.count()) await backdrop.evaluate((el) => el.click());
  await page.waitForTimeout(300);
}

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') report.errors.push('desktop console: ' + m.text()); });
  p.on('pageerror', (e) => report.errors.push('desktop pageerror: ' + e.message));
  p.on('response', (r) => { if (r.status() >= 400) report.errors.push('desktop HTTP ' + r.status() + ' ' + r.url().slice(0, 140)); });
  await lyricsFlow(p, 'desktop');

  // 桌面右上角设置齿轮
  await p.locator('.deskSetting').click();
  await p.waitForTimeout(700);
  step('desktop settings gear', p.url().includes('/settings') ? 'navigated' : p.url());

  // 右侧常驻：热歌榜一点播放
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2500);
  await p.getByRole('button', { name: '播放今日热歌榜' }).click();
  await p.waitForTimeout(4500);
  const hotTitle = await p.locator('.bar .title').first().textContent();
  step('quick hot chart play', hotTitle ?? 'none');
  await p.screenshot({ path: `${OUT}/desktop-quick-hot.png` });

  // 访问歌单页后快捷栏展开
  await p.goto(BASE + '/playlist/3778678', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2500);
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2000);
  await p.getByRole('button', { name: '常听歌单' }).click();
  await p.waitForTimeout(400);
  const popItems = await p.locator('.pop .pi').count();
  step('quick rail playlist pop', popItems + ' items');
  if (popItems) {
    await p.locator('.pop .pi').first().click();
    await p.waitForTimeout(3000);
    step('quick playlist plays', (await p.locator('.bar .title').first().textContent()) ?? 'none');
  }

  // B站双列页
  await p.goto(BASE + '/bili', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4000);
  const cols = await p.locator('.waterfall').evaluate((el) => getComputedStyle(el).columnCount);
  const cards = await p.locator('.waterfall .card').count();
  step('bili waterfall', cols + ' cols / ' + cards + ' cards');
  await p.screenshot({ path: `${OUT}/desktop-bili-feed.png` });
  await p.locator('.waterfall .card').first().click();
  await p.waitForTimeout(3500);
  step('bili feed card plays', (await p.locator('.bar .title').first().textContent()) ?? 'none');

  // 手机
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const m = await mctx.newPage();
  m.on('console', (msg) => { if (msg.type() === 'error') report.errors.push('mobile console: ' + msg.text()); });
  m.on('pageerror', (e) => report.errors.push('mobile pageerror: ' + e.message));
  await lyricsFlow(m, 'mobile');
  report.layout.mobilePaused = await m.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
  step('mobile overflow', JSON.stringify(report.layout.mobilePaused));

  await m.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await m.waitForTimeout(2500);
  const hotBox = await m.getByRole('button', { name: '播放今日热歌榜' }).boundingBox();
  step('mobile quick rail visible', JSON.stringify(hotBox));
  await m.locator('.topSetting').click();
  await m.waitForTimeout(700);
  step('mobile settings gear', m.url().includes('/settings') ? 'navigated' : m.url());
  await m.goto(BASE + '/bili', { waitUntil: 'domcontentloaded' });
  await m.waitForTimeout(4000);
  const mcols = await m.locator('.waterfall').evaluate((el) => getComputedStyle(el).columnCount);
  const mcards = await m.locator('.waterfall .card').count();
  step('mobile bili waterfall', mcols + ' cols / ' + mcards + ' cards');
  await m.screenshot({ path: `${OUT}/mobile-bili-feed.png` });

  // 平板
  const tctx = await browser.newContext({ viewport: { width: 768, height: 1024 } });
  const t = await tctx.newPage();
  await t.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await t.waitForTimeout(3000);
  await t.screenshot({ path: `${OUT}/tablet-home.png` });
  report.layout.tablet = await t.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
  step('tablet overflow', JSON.stringify(report.layout.tablet));
} catch (e) {
  report.fatal = String(e);
  console.error('FATAL', e);
} finally {
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 2));
  console.log('ERRORS', JSON.stringify(report.errors));
  await browser.close();
}
