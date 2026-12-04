import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:5180';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const p = await c.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));

// 1) 先拿两条真实计划（后端直连）
const planRes = await p.request.post(BASE + '/api/download/plan', { data: { trackIds: ['ne:1357375695', 'ne:347230'], quality: 'exhigh' } });
const plan = await planRes.json();
const items = plan.data.items.filter((x) => x.ok);
console.log('PLAN ok=' + items.length + ' failed=' + (plan.data.items.length - items.length));

// 2) 桩：把 showDirectoryPicker 换成内存实现，记录写入字节
await c.addInitScript(() => {
  const writes = [];
  const files = new Map();
  window.__fs = { writes, files };
  window.showDirectoryPicker = async () => ({
    name: 'FAKE_USB',
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
    getFileHandle: async (name) => ({
      name,
      createWritable: async () => ({
        write: async (chunk) => {
          const cur = files.get(name) || 0;
          const add = chunk && chunk.byteLength ? chunk.byteLength : 0;
          files.set(name, cur + add);
        },
        close: async () => { writes.push({ name, bytes: files.get(name) || 0 }); },
        abort: async () => { files.delete(name); },
      }),
    }),
    removeEntry: async (name) => { files.delete(name); writes.push({ name, removed: true }); },
    entries: async function* () {},
  });
});

// 3) 拦截计划接口，只下 2 首（省时间）
await p.route('**/api/download/plan', async (route) => {
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: { total: items.length, ok: items.length, failed: 0, items } }) });
});

await p.goto(BASE + '/downloads', { waitUntil: 'networkidle' });
await p.locator('button', { hasText: '选择 U 盘目录' }).click();
await p.waitForTimeout(800);
const dirPill = await p.locator('.pill').first().innerText();

await p.goto(BASE + '/charts/3778678', { waitUntil: 'networkidle' });
await p.locator('button', { hasText: '下载全部' }).click();
await p.waitForURL('**/downloads', { timeout: 30000 });
await p.waitForTimeout(1200);
const queued = await p.locator('.job').count();

await p.locator('button', { hasText: '开始下载' }).click();
await p.waitForTimeout(12000);
const status = await p.locator('.job .pill').allInnerTexts();
const fs = await p.evaluate(() => window.__fs);
await p.screenshot({ path: 'test/e2e/shots/m4-downloads.png' });

console.log(JSON.stringify({ dirPill, queued, status, writes: fs.writes, errors: errs.slice(0, 3) }, null, 1));
await b.close();
