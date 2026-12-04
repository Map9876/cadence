/**
 * 匿名板块用量汇总（只记录板块 ID + 秒数，不记录曲目 / 用户身份）。
 * 与 library 共用 SQLite 文件，独立表 usage，避免混进个人库。
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const DB_PATH = resolve(process.env.DB_PATH ?? './data/cadence.db');
mkdirSync(dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL, section TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0, seconds REAL NOT NULL DEFAULT 0,
  PRIMARY KEY(day, section)
);`);
const qAdd = db.prepare(`INSERT INTO usage(day, section, clicks, seconds) VALUES(?, ?, ?, ?)
  ON CONFLICT(day, section) DO UPDATE SET clicks=clicks+excluded.clicks, seconds=seconds+excluded.seconds`);
const qSum = db.prepare(`SELECT section, SUM(clicks) AS clicks, SUM(seconds) AS seconds
  FROM usage WHERE day >= ? GROUP BY section ORDER BY seconds DESC`);
const qDaily = db.prepare(`SELECT day, section, clicks, seconds FROM usage WHERE day >= ? ORDER BY day DESC`);
// 严格去重管道：每个会话每个板块只记一行，有效时长达标才计数
db.exec(`CREATE TABLE IF NOT EXISTS usage_strict (
  sid TEXT NOT NULL, section TEXT NOT NULL, day TEXT NOT NULL,
  seconds REAL NOT NULL, beats INTEGER NOT NULL, PRIMARY KEY(sid, section)
);`);
const qStrict = db.prepare(`INSERT INTO usage_strict(sid, section, day, seconds, beats) VALUES(?, ?, ?, ?, ?)
  ON CONFLICT(sid, section) DO UPDATE SET seconds=seconds+excluded.seconds, beats=beats+excluded.beats`);
const qStrictSum = db.prepare(`SELECT section, SUM(seconds) AS seconds, SUM(beats) AS beats, COUNT(DISTINCT sid) AS sessions
  FROM usage_strict WHERE day >= ? GROUP BY section ORDER BY seconds DESC`);

export function recordUsage(rows: { section: string; clicks: number; seconds: number }[]) {
  const day = new Date().toISOString().slice(0, 10);
  for (const r of rows) {
    if (!r.section || !/^[\w:-]{1,64}$/.test(r.section)) continue;
    const clicks = Math.max(0, Math.min(1000, Math.round(r.clicks || 0)));
    const seconds = Math.max(0, Math.min(86400, Number(r.seconds) || 0));
    if (clicks || seconds) qAdd.run(day, r.section, clicks, seconds);
  }
}

/** 严格管道：一个会话一个板块只落一行；门槛 5 秒（借鉴 B站有效播放阈值） */
export function recordStrict(sid: string, section: string, validSeconds: number) {
  if (!sid || !/^[\w-]{8,64}$/.test(sid)) return;
  if (!section || !/^[\w:-]{1,64}$/.test(section)) return;
  if (validSeconds <= 0) return;
  const day = new Date().toISOString().slice(0, 10);
  qStrict.run(sid, section, day, validSeconds, 1);
}

export function readUsage(days = 30) {
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const sections = (qSum.all(since) as any[]).map((r) => ({
    section: r.section, clicks: r.clicks, seconds: Math.round(r.seconds),
  }));
  const daily = (qDaily.all(since) as any[]).map((r) => ({
    day: r.day, section: r.section, clicks: r.clicks, seconds: Math.round(r.seconds),
  }));
  const strict = (qStrictSum.all(since) as any[]).map((r) => ({
    section: r.section, seconds: Math.round(r.seconds), sessions: r.sessions, beats: r.beats,
  }));
  return { days, sections, daily, strict };
}
