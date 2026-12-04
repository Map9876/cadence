import { chromium } from 'playwright';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const p = await c.newPage();
await p.goto('http://127.0.0.1:5180/playlist/2859214503', { waitUntil: 'networkidle' });
await p.waitForSelector('.body', { timeout: 25000 });
const res = await p.evaluate(() => {
  const el = document.querySelector('.body');
  const long = '这是一段很长的歌单简介，用来验证折叠是否真的生效，不应该全文铺开。'.repeat(10);
  el.textContent = long;
  const cs = getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight) || 21.45;
  return {
    height: Math.round(el.getBoundingClientRect().height),
    lines: Math.round(el.getBoundingClientRect().height / lh),
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    truncated: el.scrollHeight > el.clientHeight + 2,
    clamp: cs.webkitLineClamp,
    overflow: cs.overflow,
    moreBtn: [...document.querySelectorAll('button')].some((x) => x.textContent.trim() === '展开'),
  };
});
console.log(JSON.stringify(res));
await b.close();
