// Генератор кандидатов в уровни (по образцу генератора Glowtrail): случайная раскладка под параметры,
// проверка решателем и метрики сложности. Без Phaser и без файлов — их пишет scripts/gen.ts.
// Из кандидатов уровни под план выбирает npm run pick.

import { analyzeLevel, type Metrics } from './difficulty';
import { boxFair } from './box';
import { apply, initialState, starThresholds } from './game';
import { paintName, validateLevel } from './level';
import { clean, code, colorOf, colorsOf, grease, hide, isGrease, isRusty, pieceName, rankOf } from './pieces';
import { countShortest, solve } from './solver';
import { CAPACITY, COLORS, MERGE_COUNT, NARROW_CAPACITY, type Level, type OrderItem } from './types';

export type Range = [number, number];

export interface GenParams {
  shelves: Range;
  colors: Range;
  /** Позиций в заказе. */
  positions: Range;
  /** Сколько позиций заказа — колёса. */
  wheels: Range;
  /** Полностью пустых полок на старте (они сверху). */
  empty: Range;
  /** Свободных мест всего (вместе с пустыми полками). */
  free: Range;
  /** Запас ходов сверх минимума; null — без лимита. */
  reserve: Range | null;
  /** Допустимый минимум ходов. */
  minMoves: Range;
  /** Сколько первых ходов подряд нельзя проиграть. */
  safe: number;
  /** Не меньше стольких разных ходов на старте. */
  first: number;
  magnet: boolean;
  /** Сколько деталей сделать ржавыми (этап 5.4); ржавчина должна мешать — иначе кандидат отброшен. */
  rust?: Range;
  /**
   * Сколько деталей спрятать в ящики (этап 8.1): нижние 1–2 детали полок, верхняя всегда открыта. Кандидат берётся,
   * только если решение не требует угадывания (boxFair) и кратчайшее решение открывает хотя бы один ящик.
   */
  box?: Range;
  /**
   * Замки (этап 8.2): сколько полок закрыть (с деталями) и на сколько колёс замок (не больше колёс в заказе).
   * Кандидат берётся, только если замок мешает — без него решение короче или кратчайших решений больше.
   */
  lock?: Range;
  lockWheels?: Range;
  /**
   * Очередь заказов (этап 8.3): на сколько бланков разбить заказ (1 — без очереди; не больше позиций заказа).
   * Кандидат берётся, только если очередь мешает — с одним бланком решение короче или кратчайших решений больше.
   */
  forms?: Range;
  /**
   * Смазка (этап 10.1): сколько деталей заменить каплей масла того же уровня (джокер). Кандидат берётся, только если
   * кратчайшее решение сливает смазку.
   */
  grease?: Range;
  /** Капля сверху полки (уровень знакомства: рука сразу показывает ход со смазкой). */
  greaseTop?: boolean;
  /**
   * Покрасочные камеры (этап 10.2): сколько камер (на пустых полках, цвет — цвет заказа) и сколько гаек цвета камеры
   * перекрасить в другие цвета (их придётся красить обратно). Кандидат берётся, только если кратчайшее решение красит.
   */
  paint?: Range;
  repaint?: Range;
  /**
   * Узкие полки (этап 10.3): сколько обычных полок с деталями сделать узкими (вмещают 2). Кандидат берётся, только если
   * узкая полка мешает: без неё решение короче или кратчайших решений больше.
   */
  narrow?: Range;
  /** Предел перебора решателя для кандидата (по умолчанию GEN_MAX_STATES); тяжёлые механики сразу режут его до предела подбора. */
  maxStates?: number;
  /** Режим дизайнера: готовый набор деталей и заказ (тогда colors/positions/wheels не используются). */
  pieces?: string[];
  order?: OrderItem[];
}

/** Уровень в формате JSON (как в src/levels/<мир>/NN.json, без названия). */
export interface CandidateLevel {
  moves: number | null;
  stars: { two: number; three: number } | null;
  magnet: boolean;
  order: Record<string, number>;
  shelves: string[][];
  locks?: number[];
  queue?: Record<string, number>[];
  paint?: string[];
  narrow?: number[];
}

export interface Candidate {
  id: string;
  level: CandidateLevel;
  metrics: Metrics;
}

export type Reject = 'pieces' | 'invalid' | 'unsolvable' | 'min' | 'safe' | 'first' | 'rust' | 'box' | 'lock' | 'queue' | 'grease' | 'paint' | 'narrow';

/** Перебор решателя в генераторе — чтобы подсказка на телефоне потом тоже справлялась. */
export const GEN_MAX_STATES = 600_000;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r: () => number, [lo, hi]: Range) => lo + Math.floor(r() * (hi - lo + 1));

function shuffle<T>(r: () => number, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Набор деталей и заказ так, чтобы количества сходились (validateLevel) и деталей было ровно на `room` мест.
 * Цвет заказа: шестерёнки для заказа и колёс — частью из гаек (4 → 1), частью стартовые; цвет-помеха — 4 или 8 гаек.
 */
export function makePieces(r: () => number, colors: number, positions: number, wheels: number, room: number): { pieces: string[]; order: OrderItem[] } | null {
  if (positions > colors || wheels > positions) return null;
  const palette = shuffle(r, [...COLORS]).slice(0, colors);
  const orderColors = palette.slice(0, positions);
  const noise = palette.slice(positions);
  // Для каждого цвета заказа: o2 шестерёнок и o3 колёс в заказе, made2 шестерёнок из гаек.
  const plan = orderColors.map((c, i) => {
    const o3 = i < wheels ? 1 : 0;
    const o2 = o3 ? 0 : r() < 0.25 ? 2 : 1;
    const need2 = o2 + MERGE_COUNT * o3;
    return { c, o2, o3, need2, made2: o3 ? pick(r, [Math.max(o2, 1), need2 - 1]) : o2 };
  });
  const noiseCircles = noise.map(() => MERGE_COUNT);
  const total = () => plan.reduce((n, p) => n + MERGE_COUNT * p.made2 + (p.need2 - p.made2), 0) + noiseCircles.reduce((a, b) => a + b, 0);
  // Подгоняем число деталей под место: шестерёнка из гаек — +3 детали, ещё 4 гайки помехи — +4.
  for (let guard = 0; guard < 40 && total() !== room; guard++) {
    const diff = room - total();
    const wheel = plan.filter((p) => p.o3);
    if (diff > 0) {
      const up = wheel.filter((p) => p.made2 < p.need2);
      if (diff >= 4 && noiseCircles.length && (r() < 0.5 || !up.length)) noiseCircles[Math.floor(r() * noiseCircles.length)] += MERGE_COUNT;
      else if (up.length && diff >= 3) up[Math.floor(r() * up.length)].made2++;
      else break;
    } else {
      const down = wheel.filter((p) => p.made2 > Math.max(p.o2, 1));
      const big = noiseCircles.findIndex((n) => n > MERGE_COUNT);
      if (big >= 0 && (r() < 0.5 || !down.length)) noiseCircles[big] -= MERGE_COUNT;
      else if (down.length) down[Math.floor(r() * down.length)].made2--;
      else break;
    }
  }
  const t = total();
  if (t > room || t < room - 2) return null;
  const pieces: string[] = [];
  const order: OrderItem[] = [];
  for (const p of plan) {
    for (let k = 0; k < MERGE_COUNT * p.made2; k++) pieces.push(code(p.c, 1));
    for (let k = 0; k < p.need2 - p.made2; k++) pieces.push(code(p.c, 2));
    order.push({ piece: code(p.c, p.o3 ? 3 : 2), count: p.o3 ? 1 : p.o2 });
  }
  noise.forEach((c, i) => {
    for (let k = 0; k < noiseCircles[i]; k++) pieces.push(code(c, 1));
  });
  return { pieces, order };
}

/** Раскладывает детали по полкам: пустые полки сверху, остальные — случайно, не больше CAPACITY. */
export function deal(r: () => number, pieces: string[], shelves: number, empty: number, caps?: number[]): string[][] | null {
  const out: string[][] = Array.from({ length: shelves }, () => []);
  const usable = shelves - empty;
  const cap = (i: number) => caps?.[i] ?? CAPACITY;
  if (pieces.length > out.slice(0, usable).reduce((a, _, i) => a + cap(i), 0)) return null;
  for (const p of shuffle(r, pieces.slice())) {
    const free = out.slice(0, usable).map((s, i) => (s.length < cap(i) ? i : -1)).filter((i) => i >= 0);
    if (!free.length) return null;
    out[free[Math.floor(r() * free.length)]].push(p);
  }
  return out;
}

export function toJsonOrder(order: OrderItem[]): Record<string, number> {
  return Object.fromEntries(order.map((o) => [pieceName(o.piece), o.count]));
}

/** Один кандидат или причина, по которой попытка отброшена. */
export function generateOne(r: () => number, p: GenParams): Candidate | Reject {
  const shelves = pick(r, p.shelves);
  const paintN = p.paint ? pick(r, p.paint) : 0;
  // Камера стоит на пустой полке: пустых — не меньше камер.
  const empty = Math.min(Math.max(pick(r, p.empty), paintN), shelves - 1);
  // Узкие полки — среди полок с деталями (пустые сверху остаются обычными), каждая на 2 места меньше.
  const narrowN = p.narrow ? Math.min(pick(r, p.narrow), shelves - empty - 1) : 0;
  const free = Math.max(pick(r, p.free), empty * CAPACITY);
  const room = shelves * CAPACITY - free - narrowN * (CAPACITY - NARROW_CAPACITY);
  let set: { pieces: string[]; order: OrderItem[] } | null;
  if (p.pieces && p.order) set = { pieces: p.pieces, order: p.order };
  else {
    const colors = pick(r, p.colors);
    const positions = Math.min(pick(r, p.positions), colors);
    set = makePieces(r, colors, positions, Math.min(pick(r, p.wheels), positions), room);
  }
  if (!set) return 'pieces';
  // Смазка: заменяет деталь своего уровня (гайку, реже шестерёнку) — разных цветов, баланс сходится с джокером.
  const greaseN = p.grease ? pick(r, p.grease) : 0;
  if (greaseN > 0) {
    const pieces = set.pieces.slice();
    const used = new Set<string>();
    for (let k = 0; k < greaseN; k++) {
      const pool = pieces.map((q, i) => (!isGrease(q) && rankOf(q) <= 2 && !used.has(colorOf(q)) ? i : -1)).filter((i) => i >= 0);
      const gears = pool.filter((i) => rankOf(pieces[i]) === 2);
      const from = gears.length && r() < 0.3 ? gears : pool.filter((i) => rankOf(pieces[i]) === 1);
      if (!from.length) return 'grease';
      const i = from[Math.floor(r() * from.length)];
      used.add(colorOf(pieces[i]));
      pieces[i] = grease(rankOf(pieces[i]));
    }
    set = { ...set, pieces };
  }
  // Камеры: цвет — цвет заказа; часть его гаек перекрашена в другие цвета уровня (камера вернёт им цвет).
  let booths: number[] = [];
  if (paintN > 0) {
    const orderColors = shuffle(r, [...new Set(set.order.map((o) => colorOf(o.piece)))]);
    const palette = [...colorsOf(set.pieces)];
    if (orderColors.length < paintN || palette.length < 2) return 'paint';
    const pieces = set.pieces.slice();
    // Перекрашиваем в цвета-помехи: их лишняя покраска не портит заказ (покраска необратима — так меньше ловушек).
    const noise = palette.filter((c) => !orderColors.includes(c));
    for (const b of orderColors.slice(0, paintN)) {
      const others = noise.length ? noise : palette.filter((c) => c !== b);
      const nuts = shuffle(r, pieces.map((q, i) => (q === code(b, 1) ? i : -1)).filter((i) => i >= 0));
      const k = Math.min(nuts.length, pick(r, p.repaint ?? [2, 3]));
      if (k < 1) return 'paint';
      for (const i of nuts.slice(0, k)) pieces[i] = code(others[Math.floor(r() * others.length)], 1);
      booths.push(COLORS.indexOf(b));
    }
    set = { ...set, pieces };
  }
  const slim = new Set(shuffle(r, Array.from({ length: shelves - empty }, (_, i) => i)).slice(0, narrowN));
  const caps = Array.from({ length: shelves }, (_, i) => (slim.has(i) ? NARROW_CAPACITY : CAPACITY));
  const layout = deal(r, set.pieces, shelves, empty, caps);
  if (!layout) return 'pieces';
  const narrow: boolean[] | undefined = narrowN ? caps.map((c) => c === NARROW_CAPACITY) : undefined;
  let paint: number[] | undefined;
  if (booths.length) {
    // Камеры — на пустые полки сверху, потом каждая меняется местами со случайной полкой.
    paint = layout.map(() => -1);
    booths.forEach((c, k) => (paint![shelves - 1 - k] = c));
    for (let k = 0; k < booths.length; k++) {
      const i = shelves - 1 - k;
      const j = Math.floor(r() * shelves);
      [layout[i], layout[j]] = [layout[j], layout[i]];
      [paint[i], paint[j]] = [paint[j], paint[i]];
      if (narrow) [narrow[i], narrow[j]] = [narrow[j], narrow[i]];
    }
  }
  if (greaseN > 0 && p.greaseTop) {
    // Первая капля — наверх своей полки.
    const i = layout.findIndex((s) => s.some(isGrease));
    const sh = layout[i];
    const k = sh.findIndex(isGrease);
    [sh[k], sh[sh.length - 1]] = [sh[sh.length - 1], sh[k]];
  }
  // Ржавчина: детали на дне полок (прикипели к доске — к ним надо собрать ещё три такие же), гайки и шестерёнки.
  const rustN = p.rust ? pick(r, p.rust) : 0;
  if (rustN > 0) {
    const bottoms = shuffle(r, layout.map((_, i) => i).filter((i) => layout[i].length > 1 && !(paint && paint[i] >= 0)));
    if (bottoms.length < rustN) return 'rust';
    for (const i of bottoms.slice(0, rustN)) layout[i][0] = layout[i][0].toUpperCase();
  }
  // Ящики: нижние детали полок (по 1–2 на полку, верхняя открыта), не на ржавых.
  const boxN = p.box ? pick(r, p.box) : 0;
  if (boxN > 0) {
    let left = boxN;
    for (const i of shuffle(r, layout.map((_, i) => i).filter((i) => layout[i].length > 1 && !(paint && paint[i] >= 0)))) {
      const k = Math.min(left, layout[i].length - 1, 1 + Math.floor(r() * 2));
      for (let j = 0; j < k; j++) if (!isRusty(layout[i][j])) {
        layout[i][j] = hide(layout[i][j]);
        left--;
      }
      if (left <= 0) break;
    }
    if (left > 0) return 'box';
  }
  // Замки: полки с деталями (не меньше двух), замок — на 1…колёс в заказе.
  const lockN = p.lock ? pick(r, p.lock) : 0;
  let locks: number[] | undefined;
  if (lockN > 0) {
    const wheels = set.order.filter((o) => rankOf(o.piece) === 3).reduce((a, o) => a + o.count, 0);
    const value = Math.min(wheels, pick(r, p.lockWheels ?? [1, 1]));
    // Замок на все колёса заказа откроется последним — за ним не должно быть деталей для этих колёс.
    const wheelColors = new Set(set.order.filter((o) => rankOf(o.piece) === 3).map((o) => colorOf(o.piece)));
    const pool = shuffle(r, layout.map((_, i) => i).filter((i) => layout[i].length >= 2 && !narrow?.[i] && (value < wheels || !layout[i].some((q) => wheelColors.has(colorOf(q))))));
    if (value < 1 || pool.length < lockN) return 'lock';
    locks = layout.map(() => 0);
    for (const i of pool.slice(0, lockN)) locks[i] = value;
  }
  // Очередь: позиции заказа в случайном порядке, разбитые на k непустых бланков.
  const k = Math.min(set.order.length, p.forms ? pick(r, p.forms) : 1);
  let order = set.order;
  let queue: OrderItem[][] | undefined;
  if (k > 1) {
    const items = shuffle(r, set.order.slice());
    const cuts = shuffle(r, Array.from({ length: items.length - 1 }, (_, i) => i + 1)).slice(0, k - 1).sort((a, b) => a - b);
    const forms = [0, ...cuts, items.length].slice(1).map((end, i, ends) => items.slice(i ? ends[i - 1] : 0, end));
    order = forms[0];
    queue = forms.slice(1);
  }
  const level: Level = { id: 0, name: '', shelves: layout, order, moves: null, stars: null, tutorial: null, magnet: p.magnet, intro: [], ...(locks ? { locks } : {}), ...(queue ? { queue } : {}), ...(paint ? { paint } : {}), ...(narrow ? { narrow } : {}) };
  if (validateLevel(level).length) return 'invalid';
  const MS = p.maxStates ?? GEN_MAX_STATES;
  const plain = solve(initialState(level), { magnet: false, maxStates: MS });
  if (!plain.solvable) return 'unsolvable';
  if (plain.minMoves < p.minMoves[0] || plain.minMoves > p.minMoves[1]) return 'min';
  if (locks) {
    // Замок должен мешать: без него уровень решался бы быстрее или кратчайших решений было бы больше.
    const open: Level = { ...level, locks: undefined };
    const free = solve(initialState(open), { magnet: false, maxStates: MS });
    if (free.solvable && free.minMoves >= plain.minMoves) {
      const a = countShortest(initialState(level), MS);
      const b = countShortest(initialState(open), MS);
      if (a.capped || b.capped || a.paths >= b.paths) return 'lock';
    }
  }
  if (narrow) {
    // Узкая полка должна мешать: обычная на её месте давала бы решение короче или больше кратчайших решений.
    const wide: Level = { ...level, narrow: undefined };
    const w = solve(initialState(wide), { magnet: false, maxStates: MS });
    if (w.solvable && w.minMoves >= plain.minMoves) {
      const a = countShortest(initialState(level), MS);
      const b = countShortest(initialState(wide), MS);
      if (a.capped || b.capped || a.paths >= b.paths) return 'narrow';
    }
  }
  if (queue) {
    // Очередь должна мешать: с одним бланком уровень решался бы быстрее или кратчайших решений было бы больше.
    const single: Level = { ...level, order: set.order, queue: undefined };
    const one = solve(initialState(single), { magnet: false, maxStates: MS });
    if (one.solvable && one.minMoves >= plain.minMoves) {
      const a = countShortest(initialState(level), MS);
      const b = countShortest(initialState(single), MS);
      if (a.capped || b.capped || a.paths >= b.paths) return 'queue';
    }
  }
  if (rustN > 0) {
    // Ржавчина должна работать: без неё уровень решался бы быстрее или кратчайших решений было бы больше.
    const free = initialState({ ...level, shelves: layout.map((s) => s.map(clean)) });
    const noRust = solve(free, { magnet: false, maxStates: MS });
    if (noRust.solvable && noRust.minMoves >= plain.minMoves) {
      const a = countShortest(initialState(level), MS);
      const b = countShortest(free, MS);
      if (a.capped || b.capped || a.paths >= b.paths) return 'rust';
    }
  }
  const reserve = p.reserve ? pick(r, p.reserve) : null;
  const moves = reserve === null ? null : plain.minMoves + reserve;
  const stars = reserve === null ? null : starThresholds(reserve);
  const lv: Level = { ...level, moves, stars };
  const metrics = analyzeLevel(lv, { safeDepth: p.safe, maxStates: p.maxStates ? MS * 3 : MS });
  if (!metrics) return 'unsolvable';
  if (metrics.safeMoves < p.safe) return 'safe';
  if (metrics.firstMoves < p.first) return 'first';
  if (greaseN > 0) {
    // Смазка должна работать: кратчайшее решение сливает каплю масла.
    let s = initialState(lv);
    let used = false;
    for (const a of plain.path) {
      const res = apply(s, a)!;
      if (res.fx.merge?.grease) used = true;
      s = res.state;
    }
    if (!used) return 'grease';
  }
  if (paint) {
    // Камера должна работать: кратчайшее решение что-то в ней красит.
    let s = initialState(lv);
    let painted = false;
    for (const a of plain.path) {
      const res = apply(s, a)!;
      if (res.fx.painted) painted = true;
      s = res.state;
    }
    if (!painted) return 'paint';
  }
  if (boxN > 0) {
    // Ящик должен открываться по ходу решения, а само решение — не требовать угадывания.
    let s = initialState(lv);
    let opened = 0;
    for (const a of plain.path) {
      const res = apply(s, a)!;
      opened += res.fx.opened?.length ?? 0;
      s = res.state;
    }
    if (opened === 0 || !boxFair(lv, { maxStates: MS }).ok) return 'box';
  }
  return {
    id: '',
    level: { moves, stars, magnet: p.magnet, order: toJsonOrder(order), shelves: layout.map((s) => s.map(pieceName)), ...(locks ? { locks } : {}), ...(queue ? { queue: queue.map(toJsonOrder) } : {}), ...(paint ? { paint: paint.map(paintName) } : {}), ...(narrow ? { narrow: narrow.map(Number) } : {}) },
    metrics,
  };
}

/** Ключ раскладки: перестановки полок — одна и та же раскладка. */
export function layoutKey(c: CandidateLevel): string {
  return c.shelves.map((s, i) => s.join('') + (c.locks?.[i] ? `@${c.locks[i]}` : '') + (c.paint?.[i] ? `%${c.paint[i]}` : '') + (c.narrow?.[i] ? '^' : '')).sort().join('|') + '#' + JSON.stringify(c.order) + (c.queue ? JSON.stringify(c.queue) : '');
}

/** Сколько колёс и шестерёнок в заказе — для отчётов. */
export function orderText(order: Record<string, number>): string {
  return Object.entries(order)
    .map(([p, n]) => `${n}×${p}`)
    .join(' ');
}
