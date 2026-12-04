import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/test/shots';
const report = { steps: [], errors: [], layout: {} };
const step = (name, detail) => { report.steps.push({ name, detail }); console.log('PASS', name, detail ?? ''); };

const browser = await chromium.launch({ headless: true });
try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await desktop.newPage();
  p.on('console', (m) => { if (m.type() === 'error') report.errors.push('desktop console: ' + m.text()); });
  p.on('pageerror', (e) => report.errors.push('desktop pageerror: ' + e.message));
  p.on('response', (r) => { if (r.status() >= 400) report.errors.push('desktop HTTP ' + r.status() + ' ' + r.url().slice(0, 120)); });

  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4500);
  await p.screenshot({ path: OUT + '/m24-home-desktop.png', fullPage: true });
  step('home desktop loaded', await p.locator('section').count() + ' sections');

  // B站三页签
  await p.getByRole('button', { name: '为你推荐', exact: true }).click();
  await p.waitForTimeout(2500);
  const fyRows = await p.locator('section.biliSection .rows .row').count();
  await p.locator('section.biliSection').scrollIntoViewIfNeeded();
  await p.waitForTimeout(600);
  await p.screenshot({ path: OUT + '/m24-home-foryou.png', fullPage: false });
  step('home for-you tab', fyRows + ' rows');

  await p.getByRole('button', { name: '分区流', exact: true }).click();
  await p.waitForTimeout(1200);
  const feedCards = await p.locator('.feedCard').count();
  await p.locator('section.biliSection').scrollIntoViewIfNeeded();
  await p.waitForTimeout(600);
  await p.screenshot({ path: OUT + '/m24-home-feed.png', fullPage: false });
  step('home feed tab', feedCards + ' cards');

  await p.getByRole('button', { name: '热门', exact: true }).click();
  await p.waitForTimeout(800);
  step('home hot tab', await p.locator('section.biliSection .rows .row').count() + ' rows');

  // 点一首 B站歌，让右栏出现播放控件
  await p.locator('section.biliSection .rows .row .main').first().click();
  await p.waitForTimeout(5000);
  await p.screenshot({ path: OUT + '/m24-playing-desktop.png', fullPage: false });
  step('play bilibili track', (await p.locator('.bar .title').first().textContent()) ?? 'none');

  // 随机播放按钮（桌面右栏）
  const sh = p.getByRole('button', { name: '开启随机播放' });
  await sh.click();
  step('shuffle toggled on', await p.getByRole('button', { name: '关闭随机播放' }).getAttribute('aria-pressed'));
  await p.getByRole('button', { name: '关闭随机播放' }).click();

  // 全屏播放页的队列面板也有随机按钮
  await p.getByRole('button', { name: '打开播放页' }).click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: '队列', exact: true }).click();
  await p.waitForTimeout(400);
  await p.locator('.panel .shuffle').click();
  step('queue shuffle toggled', await p.locator('.panel .shuffle').getAttribute('aria-pressed'));
  await p.screenshot({ path: OUT + '/m24-queue-shuffle.png', fullPage: false });

  // 榜单 B站
  await p.goto(BASE + '/charts?source=bilibili', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3500);
  const biliRows = await p.locator('.rows .row').count();
  await p.screenshot({ path: OUT + '/m24-charts-bili-desktop.png', fullPage: false });
  step('charts bilibili tab', biliRows + ' rows');

  // 搜索 B站
  await p.goto(BASE + '/search', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1200);
  await p.getByRole('button', { name: 'B站', exact: true }).click();
  await p.waitForTimeout(3000);
  const searchRows = await p.locator('.list .row').count();
  await p.screenshot({ path: OUT + '/m24-search-bili-desktop.png', fullPage: false });
  step('search bilibili chip', searchRows + ' rows');

  // 手机视口
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const m = await mobile.newPage();
  m.on('console', (msg) => { if (msg.type() === 'error') report.errors.push('mobile console: ' + msg.text()); });
  m.on('pageerror', (e) => report.errors.push('mobile pageerror: ' + e.message));
  await m.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await m.waitForTimeout(4500);
  await m.screenshot({ path: OUT + '/m24-home-mobile.png', fullPage: true });
  report.layout.mobileHome = await m.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
    heroRadius: getComputedStyle(document.querySelector('.hero')).borderTopLeftRadius,
    tileRadius: getComputedStyle(document.querySelector('.tile .cover')).borderTopLeftRadius,
    rowCoverRadius: getComputedStyle(document.querySelector('.row .cover')).borderTopLeftRadius,
  }));
  step('home mobile', JSON.stringify(report.layout.mobileHome));

  await m.goto(BASE + '/charts?source=bilibili', { waitUntil: 'domcontentloaded' });
  await m.waitForTimeout(3000);
  await m.screenshot({ path: OUT + '/m24-charts-mobile.png', fullPage: false });
  report.layout.mobileCharts = await m.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
  step('charts mobile', JSON.stringify(report.layout.mobileCharts));

  await m.goto(BASE + '/search', { waitUntil: 'domcontentloaded' });
  await m.waitForTimeout(1500);
  await m.screenshot({ path: OUT + '/m24-search-mobile.png', fullPage: false });
  report.layout.mobileSearch = await m.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
  step('search mobile', JSON.stringify(report.layout.mobileSearch));

  // 平板
  const tablet = await browser.newContext({ viewport: { width: 768, height: 1024 } });
  const t = await tablet.newPage();
  await t.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await t.waitForTimeout(4000);
  await t.screenshot({ path: OUT + '/m24-home-tablet.png', fullPage: false });
  report.layout.tabletHome = await t.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
  step('home tablet', JSON.stringify(report.layout.tabletHome));
} catch (e) {
  report.fatal = String(e);
  console.error('FATAL', e);
} finally {
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 2));
  console.log('ERRORS', JSON.stringify(report.errors));
  await browser.close();
}
