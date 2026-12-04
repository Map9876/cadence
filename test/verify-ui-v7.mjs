import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/test/shots/v7';
const report = { steps: [], errors: [] };
const step = (n, d) => { report.steps.push({ name: n, detail: d }); console.log('PASS', n, d ?? ''); };
const fail = (n, d) => { report.errors.push('FAIL ' + n + ': ' + d); console.log('FAIL', n, d); };

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') report.errors.push('console: ' + m.text()); });
  p.on('pageerror', (e) => report.errors.push('pageerror: ' + e.message));
  p.on('response', (r) => { if (r.status() >= 400) report.errors.push('HTTP ' + r.status() + ' ' + r.url().slice(0, 120)); });

  // 手机：只有底部播放条时点开，进度必须等于 audio 的真实时间
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3000);
  let audioT = 0;
  for (let i = 0; i < 4 && audioT < 2; i++) {
    await p.locator('section .rows .row .main').nth(i).click();
    await p.waitForTimeout(5500);
    audioT = await p.evaluate(() => document.querySelector('audio')?.currentTime ?? 0);
  }
  if (audioT < 2) fail('audio never started', String(audioT));
  await p.getByRole('button', { name: '打开播放页' }).click();
  await p.waitForTimeout(600);
  const shown = await p.locator('.npDock .times span').first().textContent();
  const shownSec = shown ? Number(shown.split(':')[0]) * 60 + Number(shown.split(':')[1]) : 0;
  if (Math.abs(shownSec - audioT) <= 2) step('progress synced on open', `audio=${audioT.toFixed(1)}s shown=${shown}`);
  else fail('progress stale on open', `audio=${audioT.toFixed(1)}s shown=${shown}`);

  // 歌词跟随：手动滑开后，下一次切句应重新居中（程序化滚动不再算作用户滚动）
  const activeBefore = await p.locator('.lyricSlide > .panel li.active').first().textContent().catch(() => null);
  await p.locator('.lyricSlide > .panel').evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }));
  await p.waitForTimeout(400);
  await p.evaluate(() => { const a = document.querySelector('audio'); if (a && Number.isFinite(a.duration)) a.currentTime = Math.min(120, a.duration - 5); });
  await p.waitForTimeout(4500);
  const pos = await p.locator('.lyricSlide > .panel').evaluate((box) => {
    const a = box.querySelector('li.active');
    if (!a) return null;
    const br = box.getBoundingClientRect(); const ar = a.getBoundingClientRect();
    return { delta: Math.round((ar.top + ar.height / 2) - (br.top + br.height / 2)), text: a.textContent };
  });
  if (pos && Math.abs(pos.delta) < 60 && pos.text !== activeBefore) {
    step('lyric follows after user scroll', JSON.stringify(pos));
  } else fail('lyric follow stuck', JSON.stringify({ activeBefore, pos }));
  await p.screenshot({ path: `${OUT}/lyric-follow.png` });

  // 设置页单顶栏（AppShell 抬头隐藏，页面自带顶栏 + 完成按钮）
  await p.goto(BASE + '/settings', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(600);
  const shellHeader = await p.locator('.top').isVisible();
  const pageHeader = await p.locator('.pageHead').isVisible();
  const done = await p.getByRole('button', { name: '完成' }).count();
  if (!shellHeader && pageHeader && done === 1) step('settings single header', `shell=${shellHeader} page=${pageHeader}`);
  else fail('settings headers', JSON.stringify({ shellHeader, pageHeader, done }));
  await p.screenshot({ path: `${OUT}/settings-single-header.png` });
} catch (e) {
  report.fatal = String(e);
  console.error('FATAL', e);
} finally {
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 2));
  console.log('ERRORS', JSON.stringify(report.errors));
  await browser.close();
}
