import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/test/shots/v5';
const report = { steps: [], errors: [] };
const step = (n, d) => { report.steps.push({ name: n, detail: d }); console.log('PASS', n, d ?? ''); };
const fail = (n, d) => { report.errors.push('FAIL ' + n + ': ' + d); console.log('FAIL', n, d); };

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') report.errors.push('console: ' + m.text()); });
  p.on('pageerror', (e) => report.errors.push('pageerror: ' + e.message));

  // 首页页签点击后仍单行
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3000);
  const fy = p.getByRole('button', { name: '为你推荐', exact: true });
  await fy.click();
  await p.waitForTimeout(600);
  const fyBox = await fy.boundingBox();
  if (fyBox && fyBox.height < 26) step('home tab no wrap', JSON.stringify(fyBox));
  else fail('home tab wrap', JSON.stringify(fyBox));
  await p.screenshot({ path: `${OUT}/home-tabs.png` });

  // 歌词入口靠左
  await p.locator('section .rows .row .main').first().click();
  await p.waitForTimeout(3500);
  await p.getByRole('button', { name: '打开播放页' }).click();
  await p.waitForTimeout(600);
  const npMain = p.locator('.npDock .main');
  if (await p.locator('.paused').count() === 0 && await npMain.getAttribute('aria-label') === '暂停') {
    await npMain.click(); await p.waitForTimeout(400);
  }
  const entry = await p.locator('.lyricEntry').boundingBox();
  const paused = await p.locator('.paused').boundingBox();
  if (entry && paused && entry.x - paused.x <= 2) step('lyric entry far left', JSON.stringify({ dx: entry.x - paused.x, w: entry.width }));
  else fail('lyric entry left', JSON.stringify({ entry, paused }));
  const backdrop = p.locator('[aria-label="正在播放"] .backdrop');
  if (await backdrop.count()) await backdrop.evaluate((el) => el.click());
  await p.waitForTimeout(300);

  // 音乐 → 视频互斥 → 关闭恢复（用 SPA 导航保持 audio 元素）
  await p.locator('section .rows .row .main').first().click();
  await p.waitForTimeout(3500);
  const before = await p.evaluate(() => document.querySelector('audio')?.paused);
  await p.locator('.tabbar a[href="/bili"]').click();
  await p.waitForTimeout(4500);
  await p.locator('.watch').first().click();
  await p.waitForTimeout(3000);
  const during = await p.evaluate(() => document.querySelector('audio')?.paused);
  const videoPlaying = await p.locator('.videoLayer video').count();
  const links = await p.locator('.vfoot .links a').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  if (before === false && during === true && videoPlaying === 1) step('audio pauses for video', `before=${before} during=${during} video=${videoPlaying}`);
  else fail('audio pauses for video', JSON.stringify({ before, during, videoPlaying }));
  if (links?.some((h) => h?.startsWith('bilibili://')) && links?.some((h) => h?.startsWith('https://www.bilibili.com/'))) {
    step('bilibili scheme + web fallback', JSON.stringify(links));
  } else fail('bilibili links', JSON.stringify(links));
  await p.screenshot({ path: `${OUT}/video-links.png` });

  await p.getByRole('button', { name: '关闭视频' }).click();
  await p.waitForTimeout(1200);
  const after = await p.evaluate(() => document.querySelector('audio')?.paused);
  if (after === false) step('audio resumes after video', String(after));
  else fail('audio resumes after video', String(after));

  // 热播图标（回到首页，/bili 页按设计隐藏快捷栏）
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1500);
  const paths = await p.locator('.dot.hot svg path').count();
  if (paths >= 4) step('hot-trend icon', paths + ' paths');
  else fail('hot-trend icon', String(paths));

  // B站卡片细化
  await p.goto(BASE + '/bili', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4000);
  const nameSize = await p.locator('.feed .name').first().evaluate((el) => getComputedStyle(el).fontSize);
  const cardRadius = await p.locator('.feed .card').first().evaluate((el) => getComputedStyle(el).borderRadius);
  if (nameSize === '14px' && cardRadius === '4px') step('bili card details', `${nameSize}/${cardRadius}`);
  else fail('bili card details', `${nameSize}/${cardRadius}`);
  await p.screenshot({ path: `${OUT}/bili-feed.png` });

  // 设置页视觉层级
  await p.goto(BASE + '/settings', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(800);
  const pageStyle = await p.locator('.page').evaluate((el) => {
    const s = getComputedStyle(el);
    return { border: s.borderTopWidth, shadow: s.boxShadow, bg: s.backgroundColor, animation: s.animationName };
  });
  if (pageStyle.border !== '0px' && pageStyle.shadow !== 'none' && pageStyle.animation.includes('pageIn')) {
    step('settings page layered', JSON.stringify(pageStyle));
  } else fail('settings page layered', JSON.stringify(pageStyle));
  await p.screenshot({ path: `${OUT}/settings.png` });
} catch (e) {
  report.fatal = String(e);
  console.error('FATAL', e);
} finally {
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 2));
  console.log('ERRORS', JSON.stringify(report.errors));
  await browser.close();
}
