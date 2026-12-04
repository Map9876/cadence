import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:5180';
const UA = 'Mozilla/5.0 (Linux; Android 14; REA-AN00; HMSCore 6.15.0.309; GMSCore 24.31.37) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.9.300 Mobile Safari/537.36';
const OUT = '/workspace/cadence/docs/assets';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage();

async function shot(name, wait) {
  await p.waitForTimeout(wait);
  await p.screenshot({ path: `${OUT}/m-${name}.png` });
  console.log('shot', `m-${name}.png`);
}

// 1 首页
await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await shot('home', 4500);

// 2 排行榜
await p.goto(BASE + '/charts/3778678', { waitUntil: 'domcontentloaded' });
await shot('charts', 4500);

// 3 MV 分类墙
await p.goto(BASE + '/mv', { waitUntil: 'domcontentloaded' });
await shot('mv', 4500);

// 4 B站音乐流
await p.goto(BASE + '/bili', { waitUntil: 'domcontentloaded' });
await shot('bili', 5500);

// 5 下载中心（先加几个任务再拍，避免空态）
await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3000);
await p.locator('section .rows .row .main').first().click();
await p.waitForTimeout(3500);
await p.goto(BASE + '/downloads', { waitUntil: 'domcontentloaded' });
await shot('downloads', 2000);

// 6 播放页（暂停态大封面）
await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3000);
await p.locator('section .rows .row .main').first().click();
await p.waitForTimeout(3500);
await p.getByRole('button', { name: '打开播放页' }).click();
await p.waitForTimeout(900);
await shot('player', 500);

// 7 全屏歌词
const npMain = p.locator('.npDock .main');
if (await p.locator('.paused').count() === 0 && await npMain.getAttribute('aria-label') === '暂停') {
  await npMain.click();
  await p.waitForTimeout(400);
}
await p.locator('.lyricEntry').click();
await shot('lyrics', 1500);

await browser.close();
