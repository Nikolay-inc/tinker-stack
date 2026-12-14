// npm run verify — решатель проверяет каждый уровень: решается ли он в лимит ходов, сходятся ли
// количества деталей, верны ли пороги звёзд и соответствует ли уровень плану 90 уровней (src/levels/curve.ts):
// полки, цвета, позиции заказа, запас ходов, механики, обучение, безопасное начало, новинки (intro).
// Сначала проверяется сам план: что появляется впервые (intro) должно совпадать с тем, что видно по плану.
// Нарушение правил проекта роняет команду (её запускает CI перед деплоем); отклонения от кривой — предупреждения.
//   --world garage — в таблице только уровни этого мира.

import { LEVELS, WORLDS } from '../src/levels/index';
import { initialState, magnetTargets, starThresholds, apply, magnetCount } from '../src/core/game';
import { allOrder, validateLevel } from '../src/core/level';
import { colorOf, colorsOf, isGrease, isHidden, isRusty, rankOf } from '../src/core/pieces';
import { boxFair, hasBoxes } from '../src/core/box';
import { solve } from '../src/core/solver';
import { analyzeLevel, fmtPaths } from '../src/core/difficulty';
import { checkEase } from '../src/core/ease';
import { DECLARED, noveltyOf, TEACHING } from '../src/teach';
import type { Level } from '../src/core/types';
import { boxRange, formsRange, greaseRange, lockRange, mixMisfit, narrowRange, paintRange } from '../src/levels/pickRules';
import { computedIntro, CURVE, DECLARED_INTRO, MAX_STEP, MIN_FIRST_MOVES, TARGET_TOLERANCE, type Mechanic, type Role, type Slot } from '../src/levels/curve';

const onlyWorld = process.argv.includes('--world') ? process.argv[process.argv.indexOf('--world') + 1] : null;

/** Механики, которые уже есть в игре. Остальные из плана появятся на этапах 5–10. */
const IMPLEMENTED: Mechanic[] = ['magnet', 'rust', 'box', 'lock', 'queue', 'grease', 'paint', 'narrow'];
const mechanicsOf = (level: Level): Mechanic[] => [
  ...(level.magnet ? (['magnet'] as const) : []),
  ...(level.shelves.flat().some(isRusty) ? (['rust'] as const) : []),
  ...(level.shelves.flat().some(isHidden) ? (['box'] as const) : []),
  ...(level.locks?.some((n) => n > 0) ? (['lock'] as const) : []),
  ...(level.queue?.length ? (['queue'] as const) : []),
  ...(level.shelves.flat().some(isGrease) ? (['grease'] as const) : []),
  ...(level.paint?.some((c) => c >= 0) ? (['paint'] as const) : []),
  ...(level.narrow?.some(Boolean) ? (['narrow'] as const) : []),
];

const ROLE_RU: Record<Role, string> = { tutorial: 'обучение', easy: 'лёгкий', medium: 'средний', breather: 'передышка', harder: 'сложнее', challenge: 'испытание' };
const range = (r: [number, number]) => (r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`);
const inRange = (v: number, r: [number, number]) => v >= r[0] && v <= r[1];

let errors = 0;
let warnings = 0;
const notes: string[] = [];

// --- План: 90 мест, номера по порядку, intro совпадает с тем, что появляется впервые.
if (CURVE.length !== 90) notes.push(`✗ план: ${CURVE.length} мест вместо 90`);
for (const [i, slot] of CURVE.entries()) {
  const err: string[] = [];
  if (slot.num !== i + 1) err.push(`номер ${slot.num} на месте ${i + 1}`);
  const want = new Set(computedIntro(slot.num));
  const has = new Set(slot.intro.filter((x) => !DECLARED_INTRO.includes(x)));
  if (i > 0 && (want.size !== has.size || [...want].some((x) => !has.has(x)))) {
    err.push(`intro [${[...has].join(', ')}], а впервые появляется [${[...want].join(', ')}]`);
  }
  for (const m of slot.needs) if (slot.allows.includes(m)) err.push(`механика ${m} и обязательна, и разрешена`);
  if (i > 0 && slot.role !== 'challenge' && slot.target > CURVE[i - 1].target + MAX_STEP) err.push(`цель ${CURVE[i - 1].target} → ${slot.target}: скачок больше ${MAX_STEP}`);
  for (const m of err) notes.push(`✗ план, ${slot.num}. ${m}`);
  if (err.length) errors++;
}

// --- Уровни с JSON.
interface Row {
  cells: string[];
}
const rows = new Map<number, Row>();
const levelByNum = new Map(LEVELS.map((l) => [l.id, l]));
let prev: { num: number; min: number } | null = null;

for (const level of LEVELS) {
  const t0 = performance.now();
  const slot = CURVE[level.id - 1] as Slot | undefined;
  const err: string[] = validateLevel(level);
  const warn: string[] = [];
  const start = initialState(level);
  const m = analyzeLevel(level, { safeDepth: slot?.safe ?? 2 });
  const plain = solve(start, { magnet: false });
  // Ящики (этап 8.1): решение не должно требовать угадывания (как fogFair в Glowtrail).
  if (hasBoxes(level)) {
    const f = boxFair(level);
    if (!f.ok) err.push(`ящики: без угадывания не решить (безопасного хода нет на ходу ${f.stuckAt})`);
  }
  const ms = Math.round(performance.now() - t0);

  const colors = colorsOf(level.shelves.flat()).size;
  const pieces = level.shelves.flat().length;
  const slots = level.shelves.length * 4;
  const reserve = level.moves !== null && m ? level.moves - m.minMoves : null;

  if (!m) err.push(plain.capped ? 'решатель упёрся в лимит перебора' : 'НЕ РЕШАЕТСЯ');
  if (level.moves !== null && m && m.minMoves > level.moves) err.push(`минимум ${m.minMoves} ходов больше лимита ${level.moves}`);
  // Заранее посчитанное облегчение (npm run ease): те же детали, решается, не труднее уровня, JSON не устарел.
  if (m) err.push(...checkEase(level, m.minMoves));
  if (level.moves !== null && level.stars && m) {
    const want = starThresholds(level.moves - m.minMoves);
    if (level.stars.two !== want.two || level.stars.three !== want.three) {
      err.push(`звёзды ${level.stars.two}/${level.stars.three}, по формуле нужно ${want.two}/${want.three}`);
    }
  }

  if (!slot) err.push('уровня нет в плане');
  else {
    const n = level.shelves.length;
    // С очередью (этап 8.3) — позиции всех бланков: генератор делит на бланки общий набор.
    const pos = allOrder(level).length;
    const hasRank3 = allOrder(level).some((o) => rankOf(o.piece) === 3);
    if (!inRange(n, slot.shelves)) err.push(`полок ${n}, по плану ${range(slot.shelves)}`);
    if (!inRange(colors, slot.colors)) err.push(`цветов ${colors}, по плану ${range(slot.colors)}`);
    if (!inRange(pos, slot.positions)) err.push(`позиций заказа ${pos}, по плану ${range(slot.positions)}`);
    if (hasRank3 && !slot.rank3) err.push('колесо в заказе раньше времени');
    if (level.id === 1 && level.shelves.flat().some((p) => rankOf(p) > 1)) err.push('на первом уровне только гайки');
    if (slot.reserve === null && level.moves !== null) err.push('по плану уровень без лимита ходов');
    if (slot.reserve !== null) {
      if (level.moves === null) err.push(`по плану лимит = минимум + ${range(slot.reserve)}`);
      else if (reserve !== null && !inRange(reserve, slot.reserve)) err.push(`запас ${reserve}, по плану ${range(slot.reserve)}`);
    }
    if (level.tutorial !== slot.tutorial) err.push(`обучение ${level.tutorial ?? 'нет'}, по плану ${slot.tutorial ?? 'нет'}`);
    // Механики: обязательные есть, лишних нет, все уже реализованы.
    const used = mechanicsOf(level);
    for (const x of slot.needs) {
      if (!IMPLEMENTED.includes(x)) err.push(`механика ${x} по плану нужна, но ещё не реализована`);
      else if (!used.includes(x)) err.push(x === 'magnet' ? 'магнит должен быть доступен' : `нет механики ${x}`);
    }
    for (const x of used) if (!slot.needs.includes(x) && !slot.allows.includes(x)) err.push(x === 'magnet' ? 'магнит ещё не открыт' : `механика ${x} раньше времени`);
    const mix = mixMisfit(slot, used);
    if (mix) err.push(mix);
    // Новинка уровня знакомства должна действительно появиться (а не остаться на будущее).
    if (slot.intro.includes('shelf') && n !== slot.shelves[1]) err.push(`уровень знакомит с ${slot.shelves[1]} полками, а их ${n}`);
    if (slot.intro.includes('color') && colors !== slot.colors[1]) err.push(`уровень знакомит с ${slot.colors[1]}-м цветом, а цветов ${colors}`);
    if (slot.intro.includes('positions') && pos !== slot.positions[1]) err.push(`уровень знакомит с заказом из ${slot.positions[1]} позиций, а их ${pos}`);
    if (slot.intro.includes('chain') && !hasRank3) err.push('уровень знакомит с колесом, а колеса в заказе нет');
    const boxes = level.shelves.flat().filter(isHidden).length;
    const br = boxRange(slot);
    if (slot.needs.includes('box') && !inRange(boxes, br)) err.push(`деталей в ящиках ${boxes}, по плану ${range(br)}`);
    const fr = formsRange(slot);
    const forms = 1 + (level.queue?.length ?? 0);
    if (slot.needs.includes('queue') && !inRange(forms, fr)) err.push(`бланков ${forms}, по плану ${range(fr)}`);
    const gr = greaseRange(slot);
    const greases = level.shelves.flat().filter(isGrease).length;
    if (slot.needs.includes('grease') && !inRange(greases, gr)) err.push(`смазок ${greases}, по плану ${range(gr)}`);
    if (slot.intro.includes('grease') && !level.shelves.some((sh) => sh.length && isGrease(sh[sh.length - 1]))) err.push('на уровне знакомства капля должна лежать сверху полки');
    const pr = paintRange(slot);
    const booths = (level.paint ?? []).filter((c) => c >= 0).length;
    if (slot.needs.includes('paint') && !inRange(booths, pr)) err.push(`камер ${booths}, по плану ${range(pr)}`);
    const nr = narrowRange(slot);
    const narrows = (level.narrow ?? []).filter(Boolean).length;
    if (slot.needs.includes('narrow') && !inRange(narrows, nr)) err.push(`узких полок ${narrows}, по плану ${range(nr)}`);
    const lr = lockRange(slot);
    const lockMax = Math.max(0, ...(level.locks ?? []));
    if (slot.needs.includes('lock') && !inRange(lockMax, lr)) err.push(`замок на ${lockMax} кол., по плану ${range(lr)}`);
    // Обучение новичка: поле intro в JSON — как в плане; у каждой новинки есть обучение; по данным новинка
    // не встречается раньше своего уровня знакомства (и intro не объявляет то, что уже было).
    const same = level.intro.length === slot.intro.length && slot.intro.every((x) => level.intro.includes(x));
    if (!same) err.push(`intro [${level.intro.join(', ')}], по плану [${slot.intro.join(', ')}]`);
    for (const x of level.intro) if (!TEACHING[x]) err.push(`новинка ${x} без обучения (src/teach.ts)`);
    const nov = noveltyOf(level, LEVELS.filter((l) => l.id < level.id));
    for (const x of nov) if (!level.intro.includes(x)) err.push(`${x} впервые появляется здесь, а не на своём уровне знакомства (нет в intro)`);
    for (const x of level.intro) if (!DECLARED.includes(x) && !nov.includes(x) && TEACHING[x] && x !== 'chain' && x !== 'magnet') err.push(`intro ${x}, но по данным это не новинка`);
    if (slot.tutorial === 'magnet') {
      // Рука показывает магнит в самом начале — он должен сразу дать слияние и сэкономить ходы.
      const best = magnetTargets(start).sort((a, b) => magnetCount(start, b) - magnetCount(start, a))[0];
      const r = best === undefined ? null : apply(start, { kind: 'magnet', shelf: best });
      if (!r?.fx.merge) err.push('магнит на старте не даёт слияния — нечему учить');
      if (m && m.magnetMin >= m.minMoves) err.push('магнит не экономит ходы');
    }
    if (m && m.safeMoves < slot.safe) err.push(`безопасно только ${m.safeMoves} первых хода, по плану не меньше ${slot.safe}`);
    if (m && m.firstMoves < MIN_FIRST_MOVES) err.push(`на старте ходов ${m.firstMoves}, нужно не меньше ${MIN_FIRST_MOVES}`);
    if (m && Math.abs(m.minMoves - slot.target) > TARGET_TOLERANCE) warn.push(`минимум ${m.minMoves} ходов, цель плана ${slot.target} ±${TARGET_TOLERANCE}`);
    if (m && prev && prev.num === level.id - 1 && slot.role !== 'challenge' && m.minMoves > prev.min + MAX_STEP) {
      warn.push(`скачок сложности: ${prev.min} → ${m.minMoves} ходов`);
    }
  }
  prev = m ? { num: level.id, min: m.minMoves } : null;
  errors += err.length ? 1 : 0;
  warnings += warn.length;

  const order = level.order.map((o) => `${o.count}×${colorOf(o.piece)}${rankOf(o.piece)}`).join(' ');
  rows.set(level.id, {
    cells: [
      String(level.id),
      level.name,
      slot ? ROLE_RU[slot.role] : '?',
      slot ? slot.intro.join(', ') : '',
      String(level.shelves.length),
      String(colors),
      `${pieces}/${slots}`,
      order,
      level.moves === null ? '∞' : String(level.moves),
      m ? String(m.minMoves) : '—',
      slot ? String(slot.target) : '',
      level.magnet && m ? String(m.magnetMin) : '·',
      reserve === null ? '∞' : `+${reserve}`,
      level.stars ? `${level.stars.two}/${level.stars.three}` : 'отмены',
      m ? fmtPaths(m.paths) : '—',
      m ? `${m.goodFirst}/${m.firstMoves}` : '—',
      m ? String(m.safeMoves) : '—',
      level.ease ? level.ease.map((e) => e.minMoves).join('→') : '—',
      `${ms} мс`,
      err.length ? '✗' : warn.length ? '!' : '✓',
    ],
  });
  for (const x of err) notes.push(`✗ ${level.id}. ${x}`);
  for (const x of warn) notes.push(`! ${level.id}. ${x}`);
}

// --- Таблица по всем 90 местам: готовые уровни и план для остальных.
const head = ['#', 'Уровень', 'Роль', 'Новое', 'Полок', 'Цветов', 'Деталей', 'Заказ', 'Лимит', 'Мин.', 'Цель', 'С магн.', 'Запас', 'Звёзды', 'Решений', 'Старт', 'Безоп.', 'Облегч.', 'Время', ''];
const table: string[][] = [];
for (const slot of CURVE) {
  const world = WORLDS.find((w) => slot.num >= w.first && slot.num < w.first + w.count)!;
  if (onlyWorld && world.id !== onlyWorld) continue;
  const row = rows.get(slot.num);
  if (row) table.push(row.cells);
  else {
    table.push([
      String(slot.num),
      `(${slot.name})`,
      ROLE_RU[slot.role],
      slot.intro.join(', '),
      range(slot.shelves),
      range(slot.colors),
      '',
      `${range(slot.positions)} поз.`,
      slot.reserve ? `+${range(slot.reserve)}` : '∞',
      '',
      String(slot.target),
      '',
      '',
      '',
      '',
      '',
      `≥${slot.safe}`,
      '',
      '',
      '·',
    ]);
  }
}
const left = new Set([1, 2, 3, 7]);
const widths = head.map((h, c) => Math.max(h.length, ...table.map((r) => r[c].length)));
const line = (r: string[]) => r.map((v, c) => (left.has(c) ? v.padEnd(widths[c]) : v.padStart(widths[c]))).join(' | ');
console.log(line(head));
console.log(widths.map((w) => '-'.repeat(w)).join('-|-'));
for (const r of table) console.log(line(r));
console.log('\nУровни без JSON — по плану: в скобках название-заготовка, полки/цвета/позиции/запас — диапазоны плана, «·» — уровня ещё нет.');
console.log('Мин. — минимум ходов по решателю без магнита; Цель — целевой минимум плана (±' + TARGET_TOLERANCE + '); «С магн.» — с магнитом (он ходом не считается).');
console.log('Решений — сколько разных кратчайших решений (ширина). Старт — сколько первых ходов не портят уровень / всего ходов на старте.');
console.log('Безоп. — сколько первых ходов подряд нельзя проиграть, как ни ходи (по плану: 1–5 — 3, 6–10 — 2, дальше лёгкие — 2, остальные — 1).');
console.log('Облегч. — минимум ходов на шагах облегчения (после 2 и 4 поражений подряд, npm run ease).');
console.log('Запас — лимит минус минимум. Звёзды: с лимитом — по оставшимся ходам (3 — от запаса − 1, 2 — от половины); без лимита — по отменам.');
console.log(`Готово уровней: ${levelByNum.size} из ${CURVE.length}.`);
if (notes.length) console.log('\n' + notes.join('\n'));
if (errors) {
  console.error(`\nОшибок (уровней и мест плана): ${errors}`);
  process.exit(1);
}
console.log(warnings ? `\nВсе уровни решаемы ✓, предупреждений: ${warnings}` : '\nВсе уровни решаемы в лимит ✓, план соблюдён ✓');
