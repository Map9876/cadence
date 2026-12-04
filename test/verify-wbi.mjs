import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push(e.message));
await p.goto('http://127.0.0.1:5180/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3000);
await p.locator('section .rows .row .main').first().click();
await p.waitForTimeout(6000);
// 手动触发心跳（不必等 20 秒）
const beat = await p.evaluate(async () => {
  const m = await import('/src/stores/listenStats.svelte.ts');
  await m.listenStats.flushBeat();
  return { sid: !!m.listenStats.sid };
});
const admin = await p.evaluate(async () => {
  const j = await fetch('/api/admin/usage?days=1').then(r => r.json());
  return { strict: j.data?.strict?.length, sections: j.data?.sections?.length };
});
await p.goto('http://127.0.0.1:5180/admin', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1200);
console.log('session', beat.sid, 'admin', admin, 'tables', await p.locator('table').count(), 'errors', errs.length);
await p.screenshot({ path: 'test/shots/v9/admin-wbi.png', fullPage: true });
await b.close();
