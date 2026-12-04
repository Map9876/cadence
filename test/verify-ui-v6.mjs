import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/test/shots/v6';
const report = { steps: [], errors: [] };
const step = (n, d) => { report.steps.push({ name: n, detail: d }); console.log('PASS', n, d ?? ''); };
const fail = (n, d) => { report.errors.push('FAIL ' + n + ': ' + d); console.log('FAIL', n, d); };

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') report.errors.push('console: ' + m.text()); });
  p.on('pageerror', (e) => report.errors.push('pageerror: ' + e.message));

  // 简介展开不抽搐：折叠区高度与「展开」按钮数量在抽屉打开后保持稳定
  await p.goto(BASE + '/mv/14689667', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3000);
  const more = p.locator('.more');
  if (await more.count()) {
    const wrapBefore = await p.locator('.wrap').first().boundingBox();
    await more.first().click();
    await p.waitForTimeout(120);
    const mid = await p.locator('.wrap').first().boundingBox();
    await p.waitForTimeout(900);
    const after = await p.locator('.wrap').first().boundingBox();
    const moreCount = await more.count();
    if (mid && after && Math.abs(mid.height - wrapBefore.height) < 2 && Math.abs(after.height - mid.height) < 2 && moreCount >= 1) {
      step('intro no jitter', `${wrapBefore?.height}→${mid.height}→${after.height}, more=${moreCount}`);
    } else fail('intro jitter', JSON.stringify({ wrapBefore, mid, after, moreCount }));
    await p.screenshot({ path: `${OUT}/intro-drawer.png` });
  } else step('intro no expandable text', 'skip');

  // B站流：恢复本项目导航，去掉自造直播/会员购
  await p.goto(BASE + '/bili', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4000);
  const headerVisible = await p.locator('.top').isVisible();
  const tabbarVisible = await p.locator('.tabbar').isVisible();
  const fakeTop = await p.locator('.biliTop').count();
  const fakeBottom = await p.locator('.biliTabbar').count();
  const tabs = await p.locator('.tabs button').allTextContents();
  if (headerVisible && tabbarVisible && fakeTop === 0 && fakeBottom === 0 && tabs.includes('推荐流') && tabs.includes('热门榜')) {
    step('native nav + real tabs', JSON.stringify({ headerVisible, tabbarVisible, tabs }));
  } else fail('nav', JSON.stringify({ headerVisible, tabbarVisible, fakeTop, fakeBottom, tabs }));
  await p.screenshot({ path: `${OUT}/bili-native-nav.png` });

  // 分类切换
  await p.getByRole('button', { name: '热门榜' }).click();
  await p.waitForTimeout(4500);
  const rankCards = await p.locator('.feed .card').count();
  const url = p.url();
  if (rankCards > 20 && url.endsWith('/bili')) step('rank tab', rankCards + ' cards, url kept');
  else fail('rank tab', `${rankCards} cards ${url}`);
  await p.screenshot({ path: `${OUT}/bili-rank.png` });
  await p.getByRole('button', { name: '推荐流' }).click();
  await p.waitForTimeout(3500);

  // 视频页浅灰 + 物理返回关视频
  await p.locator('.watch').first().click();
  await p.waitForTimeout(2500);
  const bg = await p.locator('.videoLayer').evaluate((el) => getComputedStyle(el).backgroundColor);
  if (bg === 'rgb(243, 243, 243)') step('video light gray theme', bg);
  else fail('video theme', bg);
  await p.screenshot({ path: `${OUT}/video-light.png` });
  await p.goBack();
  await p.waitForTimeout(800);
  const layerGone = await p.locator('.videoLayer').count();
  const stillBili = p.url().endsWith('/bili');
  if (layerGone === 0 && stillBili) step('back closes video only', 'layer=0 url=/bili');
  else fail('back closes video', `layer=${layerGone} url=${p.url()}`);

  // 音视频互斥回归（简短）
  await p.locator('.feed .card .body').first().click();
  await p.waitForTimeout(3000);
  await p.locator('.watch').first().click();
  await p.waitForTimeout(2500);
  const paused = await p.evaluate(() => document.querySelector('audio')?.paused);
  if (paused === true) step('audio paused during video', String(paused));
  else fail('audio paused during video', String(paused));
} catch (e) {
  report.fatal = String(e);
  console.error('FATAL', e);
} finally {
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 2));
  console.log('ERRORS', JSON.stringify(report.errors));
  await browser.close();
}
