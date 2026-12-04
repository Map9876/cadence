import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/test/shots/v9';
const report = { steps: [], errors: [] };
const step = (n, d) => { report.steps.push({ name: n, detail: d }); console.log('PASS', n, d ?? ''); };
const fail = (n, d) => { report.errors.push('FAIL ' + n + ': ' + d); console.log('FAIL', n, d); };

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') report.errors.push('console: ' + m.text()); });
  p.on('pageerror', (e) => report.errors.push('pageerror: ' + e.message));
  await p.goto(BASE + '/bili', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4000);
  await p.locator('.watch').first().click();
  await p.waitForTimeout(2500);

  // 大按钮与左上角热区
  const big = await p.locator('.bigClose').boundingBox();
  const corner = await p.locator('.vhead button').first().boundingBox();
  if (big && big.height >= 48 && corner && corner.width >= 44 && corner.height >= 44) {
    step('close targets sized', `big=${big.height}px corner=${corner.width}x${corner.height}`);
  } else fail('close targets', JSON.stringify({ big, corner }));
  await p.screenshot({ path: `${OUT}/video-close-targets.png` });

  // 触摸滑动视频下方空白：背景不能动
  const cdp = await ctx.newCDPSession(p);
  const before = await p.evaluate(() => window.scrollY);
  const y = Math.round((big?.y ?? 650) + 10);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: y + i * 25 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(600);
  const after = await p.evaluate(() => window.scrollY);
  if (Math.abs(after - before) < 4) step('background does not scroll', `${before}->${after}`);
  else fail('background scrolled', `${before}->${after}`);

  // 若拖拽已关闭就重开，再点大按钮验证点击关闭
  if (await p.locator('.videoLayer').count()) {
    await p.locator('.bigClose').click();
  } else {
    await p.locator('.watch').first().click();
    await p.waitForTimeout(1800);
    await p.locator('.bigClose').click();
  }
  await p.waitForTimeout(600);
  const gone = await p.locator('.videoLayer').count();
  const stillBili = p.url().endsWith('/bili');
  if (gone === 0 && stillBili) step('big close works', 'layer closed, stays on /bili');
  else fail('big close', `layer=${gone} url=${p.url()}`);
} catch (e) {
  report.fatal = String(e);
  console.error('FATAL', e);
} finally {
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 2));
  console.log('ERRORS', JSON.stringify(report.errors));
  await browser.close();
}
