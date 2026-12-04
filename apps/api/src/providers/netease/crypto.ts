import {
  createCipheriv, createDecipheriv, createHash, publicEncrypt, constants,
} from 'node:crypto';

const PRESET_KEY = Buffer.from('0CoJUm6Qyw8W8jud', 'utf8');
const IV = Buffer.from('0102030405060708', 'utf8');
const EAPI_KEY = Buffer.from('e82ckenh8dichen8', 'utf8');
const EAPI_SEPARATOR = '-36cd479b6b5-';
const BASE62 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

const WEAPI_PUBLIC_KEY_B64 =
  'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDgtQn2JZ34ZC28NWYpAUd98iZ37BUrX/aKzmFbt7clFSs6sXqHauqKWqdtLkF2KexO40H1YTX8z2lSgBBOAxLsvaklV8k4cBFK9snQXE9/DDaFt6Rr7iVZMldczhC0JNgTz+SHXT6CBHuX3e9SdB1Ua44oncaTWz7OBGLbCiK45wIDAQAB';

const PEM = `-----BEGIN PUBLIC KEY-----\n${WEAPI_PUBLIC_KEY_B64.match(/.{1,64}/g)!.join('\n')}\n-----END PUBLIC KEY-----`;

function aesCbc(key: Buffer, iv: Buffer, data: Buffer): Buffer {
  const c = createCipheriv('aes-128-cbc', key, iv);
  return Buffer.concat([c.update(data), c.final()]);
}

function aesEcb(key: Buffer, data: Buffer, encrypt = true): Buffer {
  const c = encrypt ? createCipheriv('aes-128-ecb', key, null) : createDecipheriv('aes-128-ecb', key, null);
  return Buffer.concat([c.update(data), c.final()]);
}

const md5 = (b: Buffer | string) => createHash('md5').update(b).digest();

/** 会话密钥：逐字复刻 NeteaseCloudMusicApi 的 base62 取字符方式（可能只有 15 位） */
function randomSecretKey(): string {
  let key = '';
  for (let i = 0; i < 16; i++) key += BASE62.charAt(Math.round(Math.random() * 61));
  return key;
}

/** 裸 RSA（无填充）：数据左补零到 128 字节后 publicEncrypt(NONE) */
function rsaRaw(secret: string): Buffer {
  const reversed = Buffer.from(secret.split('').reverse().join(''), 'utf8');
  const buf = Buffer.alloc(128);
  reversed.copy(buf, 128 - reversed.length);
  return publicEncrypt({ key: PEM, padding: constants.RSA_NO_PADDING }, buf);
}

export function weapiEncrypt(payload: Record<string, unknown>): { params: string; encSecKey: string } {
  const text = JSON.stringify(payload);
  const secret = randomSecretKey();
  const inner = aesCbc(PRESET_KEY, IV, Buffer.from(text, 'utf8')).toString('base64');
  const params = aesCbc(Buffer.from(secret, 'utf8'), IV, Buffer.from(inner, 'utf8')).toString('base64');
  const encSecKey = rsaRaw(secret).toString('hex');
  return { params, encSecKey };
}

export function eapiEncrypt(path: string, payload: Record<string, unknown> | string): { params: string } {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const digest = md5(Buffer.from(`nobody${path}use${text}md5forencrypt`, 'utf8')).toString('hex');
  const data = `${path}${EAPI_SEPARATOR}${text}${EAPI_SEPARATOR}${digest}`;
  return { params: aesEcb(EAPI_KEY, Buffer.from(data, 'utf8')).toString('hex').toUpperCase() };
}

export function eapiDecrypt(hex: string): unknown {
  try {
    const plain = aesEcb(EAPI_KEY, Buffer.from(hex, 'hex'), false).toString('utf8');
    const at = plain.indexOf(EAPI_SEPARATOR);
    const end = plain.lastIndexOf(EAPI_SEPARATOR);
    return JSON.parse(plain.slice(at + EAPI_SEPARATOR.length, end));
  } catch { return null; }
}
