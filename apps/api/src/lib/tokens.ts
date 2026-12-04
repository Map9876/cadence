import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync, chmodSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const FILE = resolve(process.env.TOKENS_FILE ?? './data/tokens.json');
const SECRET_FILE = resolve('./data/.secret');

function masterKey(): Buffer {
  const env = process.env.SECRET_KEY;
  if (env && env.length >= 16) return createHash('sha256').update(env).digest();
  try {
    if (existsSync(SECRET_FILE)) return createHash('sha256').update(readFileSync(SECRET_FILE)).digest();
    const raw = randomBytes(32);
    mkdirSync(dirname(SECRET_FILE), { recursive: true });
    writeFileSync(SECRET_FILE, raw, { mode: 0o600 });
    chmodSync(SECRET_FILE, 0o600);
    return createHash('sha256').update(raw).digest();
  } catch {
    return createHash('sha256').update('cadence-fallback-secret').digest();
  }
}

interface Stored { iv: string; tag: string; ct: string; updatedAt: number }
type Store = Record<string, Record<string, Stored>>;

function load(): Store {
  try { return existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) as Store : {}; } catch { return {}; }
}

function save(s: Store) {
  try {
    mkdirSync(dirname(FILE), { recursive: true });
    writeFileSync(FILE, JSON.stringify(s), { mode: 0o600 });
    chmodSync(FILE, 0o600);
  } catch (e) { console.error('[tokens] save failed', e); }
}

export type Provider = 'qq' | 'kugou' | 'bilibili' | 'netease';

export function setToken(provider: Provider, fields: Record<string, string>): void {
  const key = masterKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const plain = Buffer.from(JSON.stringify(fields), 'utf8');
  const ct = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  const store = load();
  store[provider] = {
    __data: { iv: iv.toString('base64'), tag: tag.toString('base64'), ct: ct.toString('base64'), updatedAt: Date.now() },
  };
  save(store);
}

export function getToken(provider: Provider): Record<string, string> | null {
  const row = load()[provider]?.__data;
  if (!row) return null;
  try {
    const key = masterKey();
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(row.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(row.tag, 'base64'));
    const plain = Buffer.concat([decipher.update(Buffer.from(row.ct, 'base64')), decipher.final()]);
    return JSON.parse(plain.toString('utf8'));
  } catch {
    return null;
  }
}

export function clearToken(provider: Provider): void {
  const store = load();
  delete store[provider];
  save(store);
}

export function tokenStatus(): { provider: Provider; bound: boolean; updatedAt: number }[] {
  const store = load();
  return (['qq', 'kugou', 'bilibili', 'netease'] as Provider[]).map((p) => ({
    provider: p,
    bound: !!store[p]?.__data,
    updatedAt: store[p]?.__data?.updatedAt ?? 0,
  }));
}

export function cookieOf(provider: Provider): string | undefined {
  const t = getToken(provider);
  return t?.cookie || undefined;
}
