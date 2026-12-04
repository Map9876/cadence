import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import process from 'node:process';

// 极简 .env 加载（不引第三方依赖）
function loadEnv(file = '.env') {
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const i = s.indexOf('=');
    if (i < 0) continue;
    const k = s.slice(0, i).trim();
    let v = s.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[k] = v;
  }
  return out;
}
const fileEnv = loadEnv();
Object.assign(process.env, Object.fromEntries(Object.entries(fileEnv).filter(([k]) => process.env[k] === undefined)));
const procs = new Map();
const MAX_BACKOFF = 5000;

function launch(name, cmd, args, extraEnv = {}) {
  const state = { backoff: 200, child: null, stopping: false };
  const start = () => {
    const child = spawn(cmd, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...extraEnv },
      shell: process.platform === 'win32',
    });
    state.child = child;
    child.stdout.on('data', (b) => process.stdout.write(`[${name}] ${b}`));
    child.stderr.on('data', (b) => process.stderr.write(`[${name}] ${b}`));
    child.on('exit', (code, signal) => {
      if (state.stopping) return;
      console.error(`[${name}] exited code=${code} signal=${signal}, restart in ${state.backoff}ms`);
      setTimeout(() => { state.backoff = Math.min(state.backoff * 2, MAX_BACKOFF); start(); }, state.backoff);
    });
  };
  procs.set(name, state);
  start();
}

launch('api', 'pnpm', ['--filter', '@cadence/api', 'dev']);
launch('web', 'pnpm', ['--filter', '@cadence/web', 'dev']);

if (process.env.UNM_ENABLED === '1') {
  launch('unm', 'pnpm', ['--filter', '@cadence/unm', 'start'], {
    UNM_SHARED_SECRET: process.env.UNM_SHARED_SECRET ?? 'change-me-local-only',
  });
} else {
  console.log('[dev] UNM_ENABLED != 1, sidecar not started');
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    console.log(`[dev] ${sig} → stopping`);
    for (const [, s] of procs) { s.stopping = true; s.child?.kill('SIGTERM'); }
    setTimeout(() => process.exit(0), 300);
  });
}