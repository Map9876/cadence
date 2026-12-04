import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/test/shots/v8';
const report = { steps: [], errors: [] };
const step = (n, d) => { report.steps.push({ name: n, detail: d }); console.log('PASS', n, d ?? ''); };
const fail = (n, d) => { report.errors.push('FAIL ' + n + ': ' + d); console.log('FAIL', n, d); };

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') report.errors.push('console: ' + m.text()); });
  p.on('pageerror', (e) => report.errors.push('pageerror: ' + e.message));

  // 榜单下载：加入队列后不跳走，有 toast 和角标
  await p.goto(BASE + '/charts/3778678', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3500);
  await p.getByRole('button', { name: '下载全部' }).click();
  await p.waitForTimeout(6000);
  const stayed = p.url().includes('/charts/3778678');
  const notice = await p.locator('.dlNotice').textContent().catch(() => null);
  const badge = await p.locator('.dot.dl .badge').textContent().catch(() => null);
  if (stayed && notice?.includes('已加入下载队列') && badge) step('download queued in place', `url kept, badge=${badge}, toast=${notice?.slice(0, 24)}`);
  else fail('download queue feedback', JSON.stringify({ stayed, notice, badge }));
  await p.screenshot({ path: `${OUT}/download-queued.png` });

  // 下载页说明与合并按钮
  await p.locator('.dot.dl').click();
  await p.waitForTimeout(800);
  const howto = await p.locator('.howto').textContent();
  const primary = await p.locator('.card .primary').textContent();
  const chooseBtn = await p.getByRole('button', { name: '选目录' }).count();
  if (howto?.includes('多次添加') && primary?.includes('合并下载') && chooseBtn === 0) step('download page simplified', primary ?? '');
  else fail('download page', JSON.stringify({ howto, primary, chooseBtn }));
  await p.screenshot({ path: `${OUT}/download-page.png` });

  // MV 近一年热门
  await p.goto(BASE + '/mv', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3000);
  await p.getByRole('button', { name: '近一年热门' }).click();
  await p.waitForTimeout(8000);
  const mvCount = await p.locator('.grid .card').count();
  if (mvCount > 0) step('hot-year MV', mvCount + ' cards');
  else fail('hot-year MV', '0 cards');
  await p.screenshot({ path: `${OUT}/mv-hot-year.png` });

  // 视频页下滑收起（保留左上角关闭）
  await p.goto(BASE + '/bili', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(4000);
  await p.locator('.watch').first().click();
  await p.waitForTimeout(2000);
  const grab = await p.locator('.grabZone').boundingBox();
  const closeBtn = await p.getByRole('button', { name: '关闭视频' }).count();
  if (grab && closeBtn === 1) {
    await p.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2);
    await p.mouse.down();
    await p.mouse.move(grab.x + grab.width / 2, grab.y + 140, { steps: 8 });
    await p.mouse.up();
    await p.waitForTimeout(600);
    const gone = await p.locator('.videoLayer').count();
    if (gone === 0) step('video swipe down closes', 'grab handle + close button kept');
    else fail('video swipe down closes', 'layer still open');
  } else fail('video grab UI', JSON.stringify({ grab, closeBtn }));
} catch (e) {
  report.fatal = String(e);
  console.error('FATAL', e);
} finally {
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 2));
  console.log('ERRORS', JSON.stringify(report.errors));
  await browser.close();
}
