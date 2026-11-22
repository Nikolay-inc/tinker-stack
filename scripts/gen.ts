// npm run gen -- <параметры> — подбирает случайные раскладки полок под заданный заказ
// и печатает кандидатов с минимальным числом ходов в нужном диапазоне. Инструмент дизайнера:
// подходящую раскладку копируем в JSON уровня, затем npm run verify.
//
// Пример: npm run gen -- --pieces r1x4,b1x4 --shelves 4 --empty 1 --order r2:1 --min 2 --max 3

import { initialState } from '../src/core/game';
import { parsePiece, pieceName } from '../src/core/pieces';
import { solve } from '../src/core/solver';
import { CAPACITY, type Level } from '../src/core/types';
import { validateLevel } from '../src/core/level';
import { safetyReport } from '../src/core/safety';

const args = new Map<string, string>();
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) args.set(argv[i].replace(/^--/, ''), argv[i + 1]);

const pieces: string[] = [];
for (const part of (args.get('pieces') ?? '').split(',')) {
  const [p, n] = part.split('x');
  for (let i = 0; i < Number(n ?? 1); i++) pieces.push(parsePiece(p));
}
const shelves = Number(args.get('shelves') ?? 4);
const empty = Number(args.get('empty') ?? 0);
const order = (args.get('order') ?? '').split(',').map((s) => {
  const [p, n] = s.split(':');
  return { piece: parsePiece(p), count: Number(n ?? 1) };
});
const min = Number(args.get('min') ?? 1);
const max = Number(args.get('max') ?? 99);
const tries = Number(args.get('tries') ?? 300);
const show = Number(args.get('show') ?? 5);
// Безопасность начала: --safe D — никакие D первых ходов не ведут в тупик/проигрыш;
// --first N — не меньше N разных ходов на старте; --reserve R — лимит = минимум + R (иначе без лимита).
const safe = Number(args.get('safe') ?? 0);
const first = Number(args.get('first') ?? 0);
const reserve = args.has('reserve') ? Number(args.get('reserve')) : null;
let seed = Number(args.get('seed') ?? 1);
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

const found: { min: number; magnet: number; first: number; shelves: string[][] }[] = [];
const seen = new Set<string>();
for (let t = 0; t < tries; t++) {
  const deal: string[][] = Array.from({ length: shelves }, () => []);
  const usable = deal.map((_, i) => i).slice(empty);
  const bag = pieces.slice().sort(() => rnd() - 0.5);
  let ok = true;
  for (const p of bag) {
    const free = usable.filter((i) => deal[i].length < CAPACITY);
    if (!free.length) {
      ok = false;
      break;
    }
    deal[free[Math.floor(rnd() * free.length)]].push(p);
  }
  if (!ok) continue;
  const level: Level = { id: 0, name: '', shelves: deal, order, moves: null, stars: null, tutorial: null, magnet: true };
  if (validateLevel(level).length) continue;
  const key = deal.map((s) => s.join('')).sort().join('|');
  if (seen.has(key)) continue;
  seen.add(key);
  const r = solve(initialState(level), { magnet: false, maxStates: 1_500_000 });
  if (!r.solvable || r.minMoves < min || r.minMoves > max) continue;
  const lv = { ...level, moves: reserve === null ? null : r.minMoves + reserve };
  const sr = safetyReport(lv, safe);
  if (sr.safeMoves < safe || sr.firstMoves < first) continue;
  const m = solve(initialState(level), { magnet: true, maxStates: 1_500_000 });
  found.push({ min: r.minMoves, magnet: m.minMoves, first: sr.firstMoves, shelves: deal });
}
found.sort((a, b) => b.min - a.min || b.first - a.first || a.magnet - b.magnet);
console.log(`Найдено ${found.length} раскладок с минимумом ${min}–${max} ходов`);
for (const f of found.slice(0, show)) {
  console.log(`\nмин. ${f.min}, с магнитом ${f.magnet}, ходов на старте ${f.first}`);
  console.log(JSON.stringify(f.shelves.map((s) => s.map(pieceName))));
}
