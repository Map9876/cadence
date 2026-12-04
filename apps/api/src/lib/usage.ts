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

export function recordUsage(rows: { section: string; clicks: number; seconds: number }[]) {
  const day = new Date().toISOString().slice(0, 10);
  for (const r of rows) {
    if (!r.section || !/^[\w:-]{1,64}$/.test(r.section)) continue;
    const clicks = Math.max(0, Math.min(1000, Math.round(r.clicks || 0)));
    const seconds = Math.max(0, Math.min(86400, Number(r.seconds) || 0));
    if (clicks || seconds) qAdd.run(day, r.section, clicks, seconds);
  }
}

export function readUsage(days = 30) {
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const sections = (qSum.all(since) as any[]).map((r) => ({
    section: r.section, clicks: r.clicks, seconds: Math.round(r.seconds),
  }));
  const daily = (qDaily.all(since) as any[]).map((r) => ({
    day: r.day, section: r.section, clicks: r.clicks, seconds: Math.round(r.seconds),
  }));
  return { days, sections, daily };
}
