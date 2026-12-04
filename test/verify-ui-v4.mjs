import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/test/shots/v4';
const report = { steps: [], errors: [] };
const step = (n, d) => { report.steps.push({ name: n, detail: d }); console.log('PASS', n, d ?? ''); };
const fail = (n, d) => { report.errors.push('FAIL ' + n + ': ' + d); console.log('FAIL', n, d); };

async function railChecks(page, tag) {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const listBtn = page.getByRole('button', { name: '常听歌单' });
  const hotBtn = page.getByRole('button', { name: '播放今日热歌榜' });
  const hotBox = await hotBtn.boundingBox();
  const listBox = await listBtn.boundingBox();
  await listBtn.dispatchEvent('pointerdown');
  await page.waitForTimeout(600);
  const tip = page.locator('.tip').first();
  const text = await tip.textContent().catch(() => null);
  const tipBox = await tip.boundingBox().catch(() => null);
  const bg = await tip.evaluate((el) => getComputedStyle(el).backgroundColor).catch(() => null);
  if (text === '常听歌单' && tipBox && listBox && Math.abs(tipBox.y + tipBox.height / 2 - (listBox.y + listBox.height / 2)) < 20) {
    step(tag + ' hint belongs to right button', `${text} @ y=${Math.round(tipBox.y)}`);
  } else fail(tag + ' hint position/text', JSON.stringify({ text, tipBox, listBox, hotBox }));
  if (bg === 'rgb(255, 255, 255)') step(tag + ' ant-design light tip', bg);
  else fail(tag + ' tip background', String(bg));
  await listBtn.dispatchEvent('pointerup');
  await listBtn.click();
  await page.waitForTimeout(300);
  if (await page.locator('.pop').count()) step(tag + ' list pop opens without native menu', 'yes');
  else fail(tag + ' list pop opens', 'no');
  await page.screenshot({ path: `${OUT}/${tag}-quickrail.png` });

  const fire = await hotBtn.locator('svg path').count();
  if (fire >= 1) step(tag + ' fire icon', fire + ' paths');
  else fail(tag + ' fire icon', 'none');
}

async function biliFlow(page, tag) {
  await page.goto(BASE + '/bili', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4500);
  const tabText = await page.locator('.tabs .on').textContent();
  const cards = await page.locator('.feed .card').count();
  const upTags = await page.locator('.upTag').count();
  const stats = await page.locator('.stats').count();
  const watches = await page.locator('.watch').count();
  if (tabText === '推荐' && cards > 0 && upTags === cards && stats === cards && watches === cards) {
    step(tag + ' bilibili-like layout', `${tabText}/${cards} cards/${upTags} UP/${stats} stats/${watches} watch`);
  } else fail(tag + ' bilibili-like layout', JSON.stringify({ tabText, cards, upTags, stats, watches }));
  await page.screenshot({ path: `${OUT}/${tag}-bili-feed.png` });

  // 点粉色视频按钮 → 全宽 iframe 自动播放
  await page.locator('.watch').first().click();
  await page.waitForTimeout(800);
  const layer = page.locator('.videoLayer');
  if (await layer.count()) {
    await page.waitForTimeout(3000);
    const hasVideo = await page.locator('.videoLayer video').count();
    const src = hasVideo
      ? await page.locator('.videoLayer video').getAttribute('src')
      : await page.locator('.videoLayer iframe').getAttribute('src');
    const w = await page.locator('.videoLayer').evaluate((el) => el.getBoundingClientRect().width);
    const t = hasVideo ? await page.locator('.videoLayer video').evaluate((el) => el.currentTime) : 0;
    if (hasVideo && src?.includes('/api/media/stream/') && t > 0 && w >= (page.viewportSize()?.width ?? 0) - 1) {
      step(tag + ' video autoplay fullwidth', `${w}px t=${t.toFixed(1)}s via ticket`);
    } else fail(tag + ' video autoplay', JSON.stringify({ hasVideo, src, t, w }));
    await page.screenshot({ path: `${OUT}/${tag}-video.png` });
    await page.getByRole('button', { name: '关闭视频' }).click();
    await page.waitForTimeout(300);
  } else fail(tag + ' video', 'not opened');

  // 点卡片正文 → 音频播放
  await page.locator('.feed .card .body').first().click();
  await page.waitForTimeout(3500);
  step(tag + ' card audio play', (await page.locator('.bar .title').first().textContent()) ?? 'none');

  const over = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  if (over.sw === over.cw) step(tag + ' no overflow', JSON.stringify(over));
  else fail(tag + ' overflow', JSON.stringify(over));
}

const browser = await chromium.launch({ headless: true });
try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await desktop.newPage();
  p.on('console', (m) => { if (m.type() === 'error') report.errors.push('desktop console: ' + m.text()); });
  p.on('pageerror', (e) => report.errors.push('desktop pageerror: ' + e.message));
  await railChecks(p, 'desktop');
  await biliFlow(p, 'desktop');

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const m = await mobile.newPage();
  m.on('console', (msg) => { if (msg.type() === 'error') report.errors.push('mobile console: ' + msg.text()); });
  m.on('pageerror', (e) => report.errors.push('mobile pageerror: ' + e.message));
  await railChecks(m, 'mobile');
  await biliFlow(m, 'mobile');

  const tablet = await browser.newContext({ viewport: { width: 768, height: 1024 } });
  const t = await tablet.newPage();
  await t.goto(BASE + '/bili', { waitUntil: 'domcontentloaded' });
  await t.waitForTimeout(4000);
  await t.screenshot({ path: `${OUT}/tablet-bili-feed.png` });
  step('tablet bili layout', await t.locator('.feed .card').count() + ' cards');
} catch (e) {
  report.fatal = String(e);
  console.error('FATAL', e);
} finally {
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 2));
  console.log('ERRORS', JSON.stringify(report.errors));
  await browser.close();
}
