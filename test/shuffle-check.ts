/**
 * 四态随机的离线自检：连续下一首不重复、上一首可回溯、snapshot 可恢复。
 * 运行：pnpm exec tsx test/shuffle-check.ts
 */
import { ShuffleDeck } from '../apps/web/src/lib/shuffle.ts';

const items = Array.from({ length: 10 }, (_, i) => ({ id: 't' + i, artist: 'a' + (i % 3) }));
let seed = 42;
const deck = new ShuffleDeck(() => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296));
let cur = 't0';
const seen: string[] = [];
for (let i = 0; i < items.length - 1; i++) {
  cur = deck.target(items, cur, 1)!;
  seen.push(cur);
}

const unique = new Set(seen).size;
const back = deck.target(items, cur, -1);
const restored = new ShuffleDeck(Math.random, deck.snapshot());
const pass = unique === seen.length && back === seen[seen.length - 2] && restored.snapshot().cursor === deck.snapshot().cursor;
console.log({ unique, count: seen.length, back, expected: seen[seen.length - 2], cursor: deck.snapshot().cursor, pass });
if (!pass) process.exit(1);
