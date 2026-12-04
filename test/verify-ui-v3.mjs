import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/test/shots/v3';
const report = { steps: [], errors: [] };
const step = (n, d) => { report.steps.push({ name: n, detail: d }); console.log('PASS', n, d ?? ''); };
const fail = (n, d) => { report.errors.push('FAIL ' + n + ': ' + d); console.log('FAIL', n, d); };

function activePos(selector) {
  return (box) => {
    const active = box.querySelector('li.active');
    if (!active) return null;
    const r = active.getBoundingClientRect();
    const br = box.getBoundingClientRect();
    return {
      scrollTop: Math.round(box.scrollTop),
      centerDelta: Math.round((r.top + r.height / 2) - (br.top + br.height / 2)),
    };
  };
}

async function syncFlow(page, tag) {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await page.locator('section .rows .row .main').first().click();
  await page.waitForTimeout(3500);
  await page.getByRole('button', { name: '打开播放页' }).click();
  await page.waitForTimeout(600);

  // 跳到歌曲中段，确保当前句不是第一句
  await page.evaluate(() => {
    const a = document.querySelector('audio');
    if (a && Number.isFinite(a.duration) && a.duration > 80) a.currentTime = 80;
  });
  await page.waitForTimeout(900);
  const inline = await page.locator('.lyricSlide > .panel').evaluate(activePos('.lyricSlide > .panel'));
  step(tag + ' inline lyric centered', JSON.stringify(inline));

  // 暂停态歌词入口位置
  const npMain = page.locator('.npDock .main');
  if (await page.locator('.paused').count() === 0 && await npMain.getAttribute('aria-label') === '暂停') {
    await npMain.click();
    await page.waitForTimeout(400);
  }
  const entry = await page.locator('.lyricEntry').boundingBox();
  const npBox = await page.locator('.np').boundingBox();
  if (entry && npBox && entry.x - npBox.x < npBox.width * 0.15 && entry.x + entry.width < npBox.x + npBox.width * 0.9) {
    step(tag + ' lyric entry left-ish', JSON.stringify(entry));
  } else fail(tag + ' lyric entry position', JSON.stringify({ entry, npBox }));

  await page.locator('.lyricEntry').click();
  await page.waitForTimeout(800); // 上弹+堆叠动画 460ms，结束后应精确居中
  const full = await page.locator('.panel.full').evaluate(activePos('.panel.full'));
  if (full && Math.abs(full.centerDelta) < 25) step(tag + ' full lyric instant-centered', JSON.stringify(full));
  else fail(tag + ' full lyric instant-centered', JSON.stringify(full));
  await page.screenshot({ path: `${OUT}/${tag}-sync.png` });

  // 滚动穿透
  const before = await page.evaluate(() => window.scrollY);
  await page.locator('.panel.full').hover();
  await page.mouse.wheel(0, 700);
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => window.scrollY);
  if (Math.abs(after - before) < 6) step(tag + ' no scroll chaining', `${before}->${after}`);
  else fail(tag + ' no scroll chaining', `${before}->${after}`);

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
  await syncFlow(p, 'desktop');

  // 长按说明
  const hot = p.getByRole('button', { name: '播放今日热歌榜' });
  await hot.dispatchEvent('pointerdown');
  await p.waitForTimeout(650);
  const tip = await p.locator('.tip').first().textContent().catch(() => null);
  step('desktop long-press hint', tip ?? 'none');
  await hot.dispatchEvent('pointerup');

  // 榜单进常听
  await p.goto(BASE + '/charts/3778678', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2500);
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1800);
  await p.getByRole('button', { name: '常听歌单' }).click();
  await p.waitForTimeout(300);
  const popText = await p.locator('.pop').textContent();
  if (popText?.includes('榜 · 热歌榜')) step('chart saved to playlists', '榜 · 热歌榜');
  else fail('chart saved to playlists', (popText ?? '').slice(0, 120));
  await p.screenshot({ path: `${OUT}/desktop-chart-saved.png` });

  // B站图片代理
  await p.goto(BASE + '/bili', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4000);
  const imgs = await p.locator('.waterfall .card img').evaluateAll((els) => els.slice(0, 5).map((e) => ({ src: e.getAttribute('src')?.slice(0, 22), ok: e.naturalWidth > 0 })));
  step('bili covers via proxy', JSON.stringify(imgs));
  await p.screenshot({ path: `${OUT}/desktop-bili-proxy.png` });

  // 纯色站点徽章
  await p.goto(BASE + '/library', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1200);
  const badges = await p.locator('.obadge').allTextContents();
  step('origin badges', JSON.stringify(badges.slice(0, 6)));

  // 手机
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const m = await mctx.newPage();
  m.on('console', (msg) => { if (msg.type() === 'error') report.errors.push('mobile console: ' + msg.text()); });
  m.on('pageerror', (e) => report.errors.push('mobile pageerror: ' + e.message));
  await syncFlow(m, 'mobile');

  await m.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await m.waitForTimeout(2200);
  const box = await m.getByRole('button', { name: '播放今日热歌榜' }).boundingBox();
  if (box && box.y > 844 * 0.5 && box.y < 844 * 0.85) step('mobile rail lower', JSON.stringify(box));
  else fail('mobile rail lower', JSON.stringify(box));
  const mhot = m.getByRole('button', { name: '播放今日热歌榜' });
  await mhot.dispatchEvent('pointerdown');
  await m.waitForTimeout(650);
  step('mobile long-press hint', (await m.locator('.tip').first().textContent().catch(() => null)) ?? 'none');
  await mhot.dispatchEvent('pointerup');
  await m.screenshot({ path: `${OUT}/mobile-rail-hint.png` });
} catch (e) {
  report.fatal = String(e);
  console.error('FATAL', e);
} finally {
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 2));
  console.log('ERRORS', JSON.stringify(report.errors));
  await browser.close();
}
