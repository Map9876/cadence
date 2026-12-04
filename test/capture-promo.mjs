import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/docs/assets';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });

// 桌面多页面截图
const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const d = await dctx.newPage();
const shots = [
  ['/', 'promo-home.png', 5000],
  ['/charts/3778678', 'promo-charts.png', 5000],
  ['/mv', 'promo-mv.png', 5000],
  ['/bili', 'promo-bili.png', 6000],
  ['/downloads', 'promo-downloads.png', 1500],
];
for (const [path, name, wait] of shots) {
  await d.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  await d.waitForTimeout(wait);
  await d.screenshot({ path: `${OUT}/${name}` });
  console.log('shot', name);
}

// 手机：播放页歌词 + 底部导航
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const m = await mctx.newPage();
await m.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await m.waitForTimeout(3500);
await m.locator('section .rows .row .main').first().click();
await m.waitForTimeout(4000);
await m.getByRole('button', { name: '打开播放页' }).click();
await m.waitForTimeout(1200);
await m.screenshot({ path: `${OUT}/promo-player-lyrics.png` });
console.log('shot promo-player-lyrics.png');

// 演示录屏：播放首页 → 打开播放页 → 全屏歌词 → 返回
const vctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 1, isMobile: true, hasTouch: true, recordVideo: { dir: '/tmp/cadence-video', size: { width: 390, height: 844 } } });
const v = await vctx.newPage();
await v.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await v.waitForTimeout(2500);
await v.locator('section .rows .row .main').first().click();
await v.waitForTimeout(3200);
await v.getByRole('button', { name: '打开播放页' }).click();
await v.waitForTimeout(1500);
const npMain = v.locator('.npDock .main');
if (await v.locator('.paused').count() === 0 && await npMain.getAttribute('aria-label') === '暂停') {
  await npMain.click(); await v.waitForTimeout(500);
}
await v.locator('.lyricEntry').click();
await v.waitForTimeout(2000);
const backdrop = v.locator('[aria-label="正在播放"] .backdrop');
if (await backdrop.count()) await backdrop.evaluate((el) => el.click());
await v.waitForTimeout(1000);
const video = v.video();
await vctx.close();
await video.saveAs(`${OUT}/demo.webm`);
console.log('video demo.webm saved');

await browser.close();
