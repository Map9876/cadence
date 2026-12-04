import { createHmac } from 'node:crypto';
const base = 'http://127.0.0.1:8788';
const s = await fetch(base + '/api/usage/session', { method: 'POST' }).then(r => r.json());
const { sid, secret } = s.data;
const ts = Date.now();
const post = async (body) => await fetch(base + '/api/usage/beat', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}).then(r => r.json());
const mk = (t, sec = 1) => {
  const c = sid + '|' + t + '|' + sec.toFixed(3) + '|' + sec.toFixed(3) + '|1';
  return createHmac('sha256', secret).update(c).digest('hex');
};
console.log('bad sig', JSON.stringify(await post({ sid, ts, sig: '0'.repeat(64), seconds: 1, progress: 1, seek: true, section: 'x:y' })).slice(0, 130));
console.log('ok', JSON.stringify(await post({ sid, ts, sig: mk(ts), seconds: 1, progress: 1, seek: true, section: 'x:y' })).slice(0, 130));
console.log('ts backward', JSON.stringify(await post({ sid, ts: ts - 100, sig: mk(ts - 100), seconds: 1, progress: 2, seek: false, section: 'x:y' })).slice(0, 130));
