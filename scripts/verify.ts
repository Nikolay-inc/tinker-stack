// npm run verify — решатель проверяет каждый уровень: решается ли он в лимит ходов, сходятся ли
// количества деталей, верны ли пороги звёзд и соответствует ли уровень плану обучения.
// Нарушение правил проекта роняет команду (её запускает CI перед деплоем); мягкие отклонения — предупреждения.

import { LEVELS } from '../src/levels/index';
import { initialState, magnetTargets, starThresholds, apply, magnetCount } from '../src/core/game';
import { validateLevel } from '../src/core/level';
import { colorOf, rankOf } from '../src/core/pieces';
import { solve } from '../src/core/solver';
import { safetyReport } from '../src/core/safety';
import type { Level } from '../src/core/types';

/** План обучающих уровней 1–10 (правила из CLAUDE.md). */
interface Target {
  shelves: [number, number];
  colors: number;
  /** Позиций в заказе. */
  positions: [number, number];
  /** Можно ли звёзды (ранг 3) — цепочка с уровня 4. */
  rank3: boolean;
  /** Запас ходов сверх минимума; null — без лимита. */
  reserve: [number, number] | null;
  tutorial: Level['tutorial'];
  magnet: boolean;
  note: string;
}

const T = (
  shelves: [number, number],
  colors: number,
  positions: [number, number],
  rank3: boolean,
  reserve: [number, number] | null,
  tutorial: Level['tutorial'],
  magnet: boolean,
  note: string,
): Target => ({ shelves, colors, positions, rank3, reserve, tutorial, magnet, note });

/**
 * Безопасность начала (правило проекта): на 1–5 никакие 3 первых хода, на 6–10 никакие 2
 * не приводят в тупик или в проигрыш; на старте не меньше 4 разных ходов.
 */
const SAFE_EARLY = 3;
const SAFE_LATE = 2;
const MIN_FIRST_MOVES = 4;

const CURVE: Target[] = [
  T([3, 4], 2, [1, 1], false, null, 'moves', false, 'только слияние 1→2, рука'),
  T([4, 5], 3, [2, 2], false, null, null, false, 'два заказа, третий цвет'),
  T([4, 5], 3, [2, 2], false, null, null, false, 'два заказа'),
  T([5, 5], 3, [1, 2], true, null, null, false, 'первая цепочка до звезды'),
  T([5, 6], 3, [1, 2], true, [5, 6], null, false, 'первый лимит ходов'),
  T([5, 6], 4, [2, 2], true, [5, 6], 'magnet', true, 'учим «Магнит»'),
  T([6, 6], 4, [2, 3], true, [5, 6], null, true, ''),
  T([6, 6], 4, [2, 3], true, [5, 6], null, true, ''),
  T([7, 7], 5, [2, 3], true, [4, 4], null, true, 'пять цветов, семь полок'),
  T([7, 7], 5, [2, 3], true, [4, 4], null, true, 'финал обучения'),
];

let errors = 0;
let warnings = 0;
const rows: string[][] = [];
const notes: string[] = [];
let prevMin = 0;

for (const [i, level] of LEVELS.entries()) {
  const t0 = performance.now();
  const err: string[] = validateLevel(level);
  const warn: string[] = [];
  const start = initialState(level);
  const plain = solve(start, { magnet: false });
  const withMagnet = level.magnet ? solve(start, { magnet: true }) : plain;
  // Незаметное облегчение после 2 поражений: +1 пустая полка (без лимита) или +3 хода (с лимитом).
  const eased = level.moves === null ? solve(initialState(level, { extraShelves: 1 }), { magnet: false }) : plain;
  const safeNeed = i < 5 ? SAFE_EARLY : SAFE_LATE;
  const safety = plain.solvable ? safetyReport(level, safeNeed) : { firstMoves: 0, safeMoves: 0, trap: null };
  const ms = Math.round(performance.now() - t0);

  const colors = new Set(level.shelves.flat().map(colorOf)).size;
  const pieces = level.shelves.flat().length;
  const slots = level.shelves.length * 4;
  const reserve = level.moves !== null && plain.solvable ? level.moves - plain.minMoves : null;

  if (!plain.solvable) err.push(plain.capped ? 'решатель упёрся в лимит перебора' : 'НЕ РЕШАЕТСЯ');
  if (level.moves !== null && plain.solvable && plain.minMoves > level.moves) err.push(`минимум ${plain.minMoves} ходов больше лимита ${level.moves}`);
  if (!eased.solvable) err.push('с лишней полкой не решается');
  if (level.moves !== null && level.stars && plain.solvable) {
    const want = starThresholds(level.moves - plain.minMoves);
    if (level.stars.two !== want.two || level.stars.three !== want.three) {
      err.push(`звёзды ${level.stars.two}/${level.stars.three}, по формуле нужно ${want.two}/${want.three}`);
    }
  }

  const t = CURVE[i];
  if (t) {
    const n = level.shelves.length;
    if (n < t.shelves[0] || n > t.shelves[1]) err.push(`полок ${n}, по плану ${t.shelves.join('–')}`);
    if (colors !== t.colors) err.push(`цветов ${colors}, по плану ${t.colors}`);
    const pos = level.order.length;
    if (pos < t.positions[0] || pos > t.positions[1]) err.push(`позиций заказа ${pos}, по плану ${t.positions.join('–')}`);
    const hasRank3 = level.order.some((o) => rankOf(o.piece) === 3);
    if (hasRank3 && !t.rank3) err.push('звезда в заказе раньше времени');
    if (i === 0 && level.shelves.flat().some((p) => rankOf(p) > 1)) err.push('на первом уровне только круги');
    if (t.reserve === null && level.moves !== null) err.push('по плану уровень без лимита ходов');
    if (t.reserve !== null) {
      if (level.moves === null) err.push(`по плану лимит = минимум + ${t.reserve.join('–')}`);
      else if (reserve !== null && (reserve < t.reserve[0] || reserve > t.reserve[1])) err.push(`запас ${reserve}, по плану ${t.reserve.join('–')}`);
    }
    if (level.tutorial !== t.tutorial) err.push(`обучение ${level.tutorial ?? 'нет'}, по плану ${t.tutorial ?? 'нет'}`);
    if (level.magnet !== t.magnet) err.push(t.magnet ? 'магнит должен быть доступен' : 'магнит ещё не открыт');
    if (t.tutorial === 'magnet') {
      // Рука показывает магнит в самом начале — он должен сразу дать слияние и сэкономить ходы.
      const best = magnetTargets(start).sort((a, b) => magnetCount(start, b) - magnetCount(start, a))[0];
      const r = best === undefined ? null : apply(start, { kind: 'magnet', shelf: best });
      if (!r?.fx.merge) err.push('магнит на старте не даёт слияния — нечему учить');
      if (withMagnet.minMoves >= plain.minMoves) err.push('магнит не экономит ходы');
    }
    if (plain.solvable && safety.safeMoves < safeNeed) {
      err.push(`за ${safety.trap!.moves} ${safety.trap!.moves === 1 ? 'ход' : 'хода'} можно попасть ${safety.trap!.deadEnd ? 'в тупик' : 'в проигрыш'}, нужно безопасно не меньше ${safeNeed}`);
    }
    if (plain.solvable && safety.firstMoves < MIN_FIRST_MOVES) err.push(`на старте ходов ${safety.firstMoves}, нужно не меньше ${MIN_FIRST_MOVES}`);
    if (plain.solvable && prevMin && plain.minMoves > prevMin + 2) warn.push(`скачок сложности: ${prevMin} → ${plain.minMoves} ходов`);
    if (plain.solvable && plain.minMoves < prevMin - 1) warn.push(`уровень легче предыдущего: ${prevMin} → ${plain.minMoves} ходов`);
  } else {
    warn.push('уровня нет в плане обучения');
  }
  if (plain.solvable) prevMin = plain.minMoves;
  errors += err.length ? 1 : 0;
  warnings += warn.length;

  const order = level.order.map((o) => `${o.count}×${colorOf(o.piece)}${rankOf(o.piece)}`).join(' ');
  rows.push([
    String(level.id),
    level.name,
    String(level.shelves.length),
    String(colors),
    `${pieces}/${slots}`,
    order,
    level.moves === null ? '∞' : String(level.moves),
    plain.solvable ? String(plain.minMoves) : '—',
    level.magnet ? (withMagnet.solvable ? String(withMagnet.minMoves) : '—') : '·',
    reserve === null ? '∞' : `+${reserve}`,
    level.stars ? `${level.stars.two}/${level.stars.three}` : 'отмены',
    String(safety.firstMoves),
    safety.trap ? String(safety.safeMoves) : `≥${safety.safeMoves}`,
    String(plain.states),
    `${ms} мс`,
    err.length ? '✗' : warn.length ? '!' : '✓',
  ]);
  for (const m of err) notes.push(`✗ ${level.id}. ${m}`);
  for (const m of warn) notes.push(`! ${level.id}. ${m}`);
}

const head = ['#', 'Уровень', 'Полок', 'Цветов', 'Деталей', 'Заказ', 'Лимит', 'Мин. ходов', 'С магнитом', 'Запас', 'Звёзды 2/3', 'Ходов на старте', 'Безопасно', 'Состояний', 'Время', ''];
const widths = head.map((h, c) => Math.max(h.length, ...rows.map((r) => r[c].length)));
const line = (r: string[]) => r.map((v, c) => (c === 1 || c === 5 ? v.padEnd(widths[c]) : v.padStart(widths[c]))).join(' | ');
console.log(line(head));
console.log(widths.map((w) => '-'.repeat(w)).join('-|-'));
for (const r of rows) console.log(line(r));
console.log('\nМин. ходов — минимум по решателю (BFS) без магнита; «С магнитом» — если магнит использовать (он ходом не считается).');
console.log('Ходов на старте — сколько разных ходов можно сделать первым. Безопасно — сколько первых ходов подряд нельзя проиграть, как ни ходи (1–5: ≥3, 6–10: ≥2).');
console.log('Запас — лимит минус минимум. Звёзды: с лимитом — по оставшимся ходам (3 — от запаса − 1, 2 — от половины); без лимита — по отменам.');
if (notes.length) console.log('\n' + notes.join('\n'));
if (errors) {
  console.error(`\nУровней с ошибками: ${errors}`);
  process.exit(1);
}
console.log(warnings ? `\nВсе уровни решаемы ✓, предупреждений: ${warnings}` : '\nВсе уровни решаемы в лимит ✓, план обучения соблюдён ✓');
