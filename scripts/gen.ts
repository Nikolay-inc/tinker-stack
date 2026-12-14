// npm run gen — массовый генератор кандидатов в уровни (по образцу Glowtrail). Кандидаты с метриками сложности
// (минимум ходов, с магнитом, ширина решений, ходы на старте, безопасное начало) пишутся в generated/
// (папка не в git, в игру не попадает). Из них уровни под план выбирает npm run pick.
//
//   npm run gen -- --slot 14 --count 40 --seed 1         — параметры из плана (src/levels/curve.ts) для места 14
//   npm run gen -- --count 50 --seed 2 --shelves 6-8 --colors 5 --positions 3 --wheels 0-1 --empty 1 --free 4-8 \
//                  --reserve 3-4 --min 10-16 --safe 2 --first 4 [--rust 1-3] [--box 2-4] [--lock 1 --lock-wheels 1-2] [--forms 2-3] [--grease 1-2] [--paint 1-2 --repaint 2-4] [--narrow 1-2] [--no-magnet] [--tries N]
//   Режим дизайнера (свой набор деталей): --pieces r1x4,b1x4 --order r2:1 --shelves 4 --empty 1 --min 2-3
// Диапазон — «a-b» или одно число. Найденное сохраняется по ходу: длинную генерацию можно прервать.

import { mkdirSync, writeFileSync } from 'node:fs';
import { fmtPaths } from '../src/core/difficulty';
import { GEN_MAX_STATES, generateOne, layoutKey, mulberry32, orderText, type Candidate, type GenParams, type Range, type Reject } from '../src/core/generator';
import { parsePiece } from '../src/core/pieces';
import { CURVE, MIN_FIRST_MOVES, TARGET_TOLERANCE, type Mechanic, type Slot } from '../src/levels/curve';
import { boxRange, formsRange, greaseRange, lockRange, narrowRange, paintRange, PICK_MAX_STATES, repaintRange } from '../src/levels/pickRules';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const range = (s: string | undefined, def: Range): Range => {
  if (!s) return def;
  const [a, b] = s.split('-').map(Number);
  return [a, b ?? a];
};

const count = Number(arg('count') ?? 30);
const seed = Number(arg('seed') ?? 1);
const tries = Number(arg('tries') ?? count * 400);
const slotNum = arg('slot') ? Number(arg('slot')) : null;
const slot = slotNum ? CURVE[slotNum - 1] : null;
if (slotNum && !slot) throw new Error(`Нет места ${slotNum} в плане (1–${CURVE.length})`);

/**
 * Какие разрешённые механики смешивания (`allows`) генератор кладёт на место: 58–60 («Свалка») — испытание ящики и
 * замок, сложный замок, остальные ящики; 88–90 (все механики) — испытание всё сразу, сложный замок и ящики,
 * передышка смазку (всё вместе на любом месте — перебор не влезает в предел подбора).
 */
function mixed(s: Slot): Set<Mechanic> {
  if (!s.allows.length) return new Set();
  const hard = s.role === 'harder';
  if (s.role === 'challenge') return new Set(s.allows);
  if (s.num >= 81) return new Set<Mechanic>(hard ? ['lock', 'box'] : ['grease']);
  return new Set<Mechanic>(hard ? ['lock'] : ['box']);
}
const uses = (s: Slot, m: Mechanic) => s.needs.includes(m) || mixed(s).has(m);
const only = (s: Slot, m: Mechanic, r: [number, number]): [number, number] => (uses(s, m) ? r : m === 'queue' ? [1, 1] : [0, 0]);

// Параметры: из плана места (если --slot), явные ключи — поверх.
const base: GenParams = slot
  ? {
      shelves: slot.shelves,
      colors: slot.colors,
      positions: slot.positions,
      // Замок открывают колёса — на уровнях с замком колесо в заказе обязательно.
      wheels: slot.rank3 ? [slot.intro.includes('chain') || uses(slot, 'lock') ? 1 : 0, Math.min(2, slot.positions[1])] : [0, 0],
      // Камера (этап 10.2) стоит на пустой полке — оставляем ещё одну свободную, иначе раскладки слишком плотные.
      empty: uses(slot, 'paint') ? [2, 2] : [1, 1],
      free: uses(slot, 'paint') ? [8, 12] : [4, 8],
      reserve: slot.reserve,
      minMoves: [slot.target - TARGET_TOLERANCE, slot.target + TARGET_TOLERANCE],
      safe: slot.safe,
      first: MIN_FIRST_MOVES,
      magnet: slot.needs.includes('magnet'),
      // Ржавчина в смешивании — 1 деталь.
      rust: slot.needs.includes('rust') ? (slot.role === 'easy' || slot.intro.length ? [1, 2] : [2, 4]) : uses(slot, 'rust') ? [1, 1] : [0, 0],
      box: only(slot, 'box', boxRange(slot)),
      lock: only(slot, 'lock', [1, 1]),
      lockWheels: lockRange(slot),
      forms: only(slot, 'queue', formsRange(slot)),
      grease: only(slot, 'grease', greaseRange(slot)),
      greaseTop: slot.intro.includes('grease'),
      paint: only(slot, 'paint', paintRange(slot)),
      repaint: repaintRange(slot),
      narrow: narrowRange(slot),
      // Камера (этап 10.2) раздувает перебор: кандидаты тяжелее предела подбора не считаем вовсе.
      ...(uses(slot, 'paint') ? { maxStates: PICK_MAX_STATES } : {}),
    }
  : { shelves: [6, 7], colors: [4, 5], positions: [2, 3], wheels: [0, 1], empty: [1, 1], free: [4, 8], reserve: [3, 4], minMoves: [8, 16], safe: 1, first: MIN_FIRST_MOVES, magnet: true };
const params: GenParams = {
  shelves: range(arg('shelves'), base.shelves),
  colors: range(arg('colors'), base.colors),
  positions: range(arg('positions'), base.positions),
  wheels: range(arg('wheels'), base.wheels),
  empty: range(arg('empty'), base.empty),
  free: range(arg('free'), base.free),
  reserve: arg('reserve') === 'none' ? null : arg('reserve') ? range(arg('reserve'), [3, 3]) : base.reserve,
  minMoves: range(arg('min'), base.minMoves),
  safe: Number(arg('safe') ?? base.safe),
  first: Number(arg('first') ?? base.first),
  magnet: process.argv.includes('--no-magnet') ? false : base.magnet,
  rust: range(arg('rust'), base.rust ?? [0, 0]),
  box: range(arg('box'), base.box ?? [0, 0]),
  lock: range(arg('lock'), base.lock ?? [0, 0]),
  lockWheels: range(arg('lock-wheels'), base.lockWheels ?? [1, 1]),
  forms: range(arg('forms'), base.forms ?? [1, 1]),
  grease: range(arg('grease'), base.grease ?? [0, 0]),
  greaseTop: process.argv.includes('--grease-top') || !!base.greaseTop,
  paint: range(arg('paint'), base.paint ?? [0, 0]),
  repaint: range(arg('repaint'), base.repaint ?? [2, 3]),
  narrow: range(arg('narrow'), base.narrow ?? [0, 0]),
  ...(arg('max-states') ? { maxStates: Number(arg('max-states')) } : base.maxStates ? { maxStates: base.maxStates } : {}),
};
if (arg('pieces')) {
  params.pieces = arg('pieces')!.split(',').flatMap((part) => {
    const [p, n] = part.split('x');
    return Array.from({ length: Number(n ?? 1) }, () => parsePiece(p));
  });
  params.order = (arg('order') ?? '').split(',').map((s) => {
    const [p, n] = s.split(':');
    return { piece: parsePiece(p), count: Number(n ?? 1) };
  });
  // Место под детали задаёт их число: свободно всё остальное.
  params.free = [0, 99];
}

const r = (a: Range) => (a[0] === a[1] ? String(a[0]) : `${a[0]}-${a[1]}`);
const label = slot ? `slot${slot.num}` : params.pieces ? 'pieces' : `sh${r(params.shelves)}-c${r(params.colors)}-p${r(params.positions)}-w${r(params.wheels)}-m${r(params.minMoves)}`;
mkdirSync('generated', { recursive: true });
const file = `generated/${label}-s${seed}.json`;
const out: Candidate[] = [];
const save = () => writeFileSync(file, JSON.stringify({ params, slot: slot?.num ?? null, seed, candidates: out }, null, 1) + '\n');

console.log(`Генерация ${count} кандидатов${slot ? ` для места ${slot.num} (${slot.name})` : ''}, seed ${seed}, перебор до ${GEN_MAX_STATES} состояний`);
const rnd = mulberry32(seed);
const seen = new Set<string>();
const rejects: Partial<Record<Reject | 'dup', number>> = {};
const t0 = performance.now();
let done = 0;
while (out.length < count && done < tries) {
  done++;
  const c = generateOne(rnd, params);
  if (typeof c === 'string') {
    rejects[c] = (rejects[c] ?? 0) + 1;
    continue;
  }
  const key = layoutKey(c.level);
  if (seen.has(key)) {
    rejects.dup = (rejects.dup ?? 0) + 1;
    continue;
  }
  seen.add(key);
  c.id = `${label}-s${seed}-${out.length + 1}`;
  out.push(c);
  save();
  if (out.length % 10 === 0) console.log(`  ${out.length}/${count} (попыток ${done})`);
}
save();

const hist = new Map<number, number>();
for (const c of out) hist.set(c.metrics.minMoves, (hist.get(c.metrics.minMoves) ?? 0) + 1);
console.log(`\nКандидатов: ${out.length} из ${done} попыток за ${Math.round((performance.now() - t0) / 1000)} с → ${file}`);
console.log('Отброшено:', Object.entries(rejects).map(([k, v]) => `${k} ${v}`).join(', ') || 'ничего');
console.log('Минимум ходов:', [...hist.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}: ${v}`).join('  '));
for (const c of out.slice(0, Number(arg('show') ?? 3))) {
  const m = c.metrics;
  console.log(`\n${c.id}: мин. ${m.minMoves}, с магнитом ${m.magnetMin}, решений ${fmtPaths(m.paths)}, старт ${m.goodFirst}/${m.firstMoves}, безопасно ${m.safeMoves}, лимит ${c.level.moves ?? '∞'}, заказ ${orderText(c.level.order)}`);
  console.log(JSON.stringify(c.level.shelves));
  if (c.level.locks) console.log('замки:', JSON.stringify(c.level.locks));
  if (c.level.narrow) console.log('узкие:', JSON.stringify(c.level.narrow));
  if (c.level.queue) console.log('очередь:', JSON.stringify(c.level.queue));
}
