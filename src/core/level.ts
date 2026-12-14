// Разбор уровня из JSON и проверка, что количества деталей «сходятся».

import { mergeOf } from './game';
import { clean, code, colorOf, isGrease, isHidden, isObstacle, parsePiece, rankOf } from './pieces';
import { CAPACITY, COLORS, MERGE_COUNT, NARROW_CAPACITY, type Color, type Level, type OrderItem, type Tutorial } from './types';

export interface LevelJson {
  name: string;
  /** Полки снизу вверх: «r1» — красный круг, «b2» — синий квадрат, «y3» — жёлтая звезда. */
  shelves: string[][];
  /** Заказ: { "r3": 2, "b2": 1 } — 2 красные звезды и 1 синий квадрат. */
  order: Record<string, number>;
  moves: number | null;
  stars?: { two: number; three: number } | null;
  tutorial?: Tutorial;
  magnet?: boolean;
  /** Что появляется впервые: shelf, color, limit, magnet, rust… (план — src/levels/curve.ts). */
  intro?: string[];
  /** Замки (этап 8.2): по полкам снизу вверх — сколько колёс собрать, чтобы полка открылась (0 — открыта). */
  locks?: number[];
  /** Очередь заказов (этап 8.3): следующие бланки после order, в том же виде. */
  queue?: Record<string, number>[];
  /** Покрасочные камеры (этап 10.2): по полкам снизу вверх — буква цвета камеры или '' (обычная полка). */
  paint?: string[];
  /** Узкие полки (этап 10.3): по полкам снизу вверх — 1 узкая (вмещает 2 детали), 0 обычная. */
  narrow?: number[];
  /** Заранее посчитанное облегчение (npm run ease): полки, лимит, минимум ходов. */
  ease?: { shelves: string[][]; moves: number | null; minMoves: number }[];
}

/** Буква цвета камеры → номер цвета ('' — не камера, −1). */
export function parsePaint(c: string): number {
  if (!c) return -1;
  const i = COLORS.indexOf(c as Color);
  if (i < 0) throw new Error(`Неизвестный цвет камеры «${c}»`);
  return i;
}

/** Номер цвета камеры → буква для JSON. */
export const paintName = (i: number): string => (i >= 0 ? COLORS[i] : '');

const parseOrder = (o: Record<string, number>): OrderItem[] => Object.entries(o).map(([p, count]) => ({ piece: parsePiece(p), count }));

/** Все позиции заказа: первый бланк и вся очередь (этап 8.3). */
export const allOrder = (level: Level): OrderItem[] => [...level.order, ...(level.queue ?? []).flat()];

export function parseLevel(id: number, json: LevelJson): Level {
  const order = parseOrder(json.order);
  return {
    id,
    name: json.name,
    shelves: json.shelves.map((s) => s.map(parsePiece)),
    order,
    moves: json.moves,
    stars: json.stars ?? null,
    tutorial: json.tutorial ?? null,
    magnet: json.magnet ?? true,
    intro: json.intro ?? [],
    ...(json.locks?.some((n) => n > 0) ? { locks: json.locks } : {}),
    ...(json.queue?.length ? { queue: json.queue.map(parseOrder) } : {}),
    ...(json.paint?.some((c) => c) ? { paint: json.paint.map(parsePaint) } : {}),
    ...(json.narrow?.some((n) => n) ? { narrow: json.narrow.map((n) => !!n) } : {}),
    ease: json.ease?.map((e) => ({ shelves: e.shelves.map((s) => s.map(parsePiece)), moves: e.moves, minMoves: e.minMoves })),
  };
}

export interface ColorBalance {
  color: Color;
  /** Кругов, квадратов, звёзд на старте. */
  start: [number, number, number];
  /** В заказе: квадратов, звёзд. */
  order: [number, number];
}

/** Детали уровня: смазка (этап 10.1) не имеет цвета — в балансе её заменяют детали extra (см. greaseAssignments). */
export function colorBalance(level: Level, extra: string[] = []): ColorBalance[] {
  const out: ColorBalance[] = [];
  const all = [...level.shelves.flat().filter((p) => !isGrease(p)), ...extra];
  for (const color of COLORS) {
    const start: [number, number, number] = [0, 0, 0];
    for (const p of all) if (colorOf(p) === color) start[rankOf(p) - 1]++;
    const order: [number, number] = [0, 0];
    for (const o of allOrder(level)) if (colorOf(o.piece) === color && rankOf(o.piece) >= 2) order[rankOf(o.piece) - 2] += o.count;
    if (start.some((n) => n > 0) || order.some((n) => n > 0)) out.push({ color, start, order });
  }
  return out;
}

/** Все способы считать каждую смазку деталью какого-то цвета её уровня (смазок на уровне — единицы). */
export function greaseAssignments(level: Level): string[][] {
  const gs = level.shelves.flat().filter(isGrease);
  let out: string[][] = [[]];
  for (const g of gs) out = out.flatMap((a) => COLORS.map((c) => [...a, code(c, rankOf(g))]));
  return out;
}

/**
 * Проверка уровня. Пустой список — всё в порядке.
 * Количества должны сходиться: 4 круга → 1 квадрат, 4 квадрата → 1 звезда.
 * Цвет из заказа собирается ровно в заказ (без лишних деталей); цвет вне заказа — помеха,
 * но и её круги должны сливаться без остатка.
 * В заказ улетают только детали, полученные слиянием, поэтому квадраты из заказа должны
 * собираться из кругов, а стартовые квадраты нужны только для звёзд.
 */
export function validateLevel(level: Level): string[] {
  const err: string[] = [];
  if (level.shelves.length < 3 || level.shelves.length > 8) err.push(`полок ${level.shelves.length}, можно 3–8`);
  const cap = (i: number) => (level.narrow?.[i] ? NARROW_CAPACITY : CAPACITY);
  level.shelves.forEach((s, i) => {
    if (s.length > cap(i)) err.push(`на полке ${i + 1} больше ${cap(i)} деталей`);
    if (s.length >= MERGE_COUNT && mergeOf(s.join(''))) err.push(`полка ${i + 1} сливается сразу на старте`);
    if (s.some((p, k) => k > 0 && isGrease(p) && isGrease(s[k - 1]))) err.push(`полка ${i + 1}: две смазки подряд`);
    if (s.length && isHidden(s[s.length - 1])) err.push(`полка ${i + 1}: сверху деталь в ящике (верхняя должна быть открыта)`);
  });
  if (!level.shelves.some((s, i) => s.length < cap(i))) err.push('нет свободного места');
  if (level.order.length === 0) err.push('пустой заказ');
  if (level.queue) {
    if (level.queue.some((f) => f.length === 0)) err.push('пустой бланк в очереди');
    if (level.queue.length + 1 > 3) err.push(`бланков ${level.queue.length + 1}, можно до 3`);
  }
  // Деталь, ждущая на полке свой бланк, — всегда собранная: стартовых деталей с кодом из заказа быть не должно.
  const codes = new Set(allOrder(level).map((o) => o.piece));
  if (level.shelves.flat().some((p) => codes.has(clean(p)))) err.push('на старте лежит деталь из заказа');
  for (const o of allOrder(level)) {
    if (rankOf(o.piece) < 2) err.push('в заказе может быть только квадрат или звезда');
    if (o.count < 1) err.push('количество в заказе должно быть ≥ 1');
  }
  if (codes.size !== allOrder(level).length) err.push('позиции заказа повторяются');
  // Смазка заменяет одну деталь своего уровня: баланс сходится, если её можно считать деталью какого-то цвета.
  let best: string[] = [];
  let bestErr: string[] | null = null;
  const booths = new Set((level.paint ?? []).filter((c) => c >= 0).map((c) => COLORS[c]));
  for (const extra of greaseAssignments(level)) {
    const bal = colorBalance(level, extra);
    const e = booths.size ? paintBalanceErrors(bal, booths) : balanceErrors(bal);
    if (!bestErr || e.length < bestErr.length) {
      bestErr = e;
      best = extra;
    }
    if (!e.length) break;
  }
  err.push(...(bestErr ?? []));
  // Замки: по одному числу на полку; колёс, которые можно собрать, должно хватить на каждый замок.
  if (level.locks) {
    if (level.locks.length > level.shelves.length) err.push(`замков ${level.locks.length}, а полок ${level.shelves.length}`);
    if (level.locks.some((n) => !Number.isInteger(n) || n < 0)) err.push('замок — целое число колёс ≥ 0');
    const wheels = colorBalance(level, best).reduce((a, b) => a + Math.floor((b.start[1] + Math.floor(b.start[0] / MERGE_COUNT)) / MERGE_COUNT), 0);
    const most = Math.max(0, ...level.locks);
    if (most > wheels) err.push(`замок на ${most} кол., а собрать можно ${wheels}`);
    if (level.locks.every((n) => n > 0)) err.push('все полки на замке');
  }
  // Камеры: по одному цвету на полку; на камере лежат только детали её цвета (и смазка); не все полки — камеры.
  if (level.paint) {
    if (level.paint.length > level.shelves.length) err.push(`камер ${level.paint.length}, а полок ${level.shelves.length}`);
    level.paint.forEach((c, i) => {
      if (c < 0 || !level.shelves[i]) return;
      if (level.shelves[i].some((p) => !isGrease(p) && (isObstacle(p) || colorOf(p) !== COLORS[c]))) err.push(`полка ${i + 1}: на камере детали не её цвета`);
    });
    if (level.shelves.every((_, i) => (level.paint![i] ?? -1) >= 0)) err.push('все полки — камеры');
  }
  // Узкие полки: не все полки узкие; узкая не бывает камерой или на замке (одно свойство на полку).
  if (level.narrow) {
    if (level.narrow.length > level.shelves.length) err.push(`узких полок ${level.narrow.length}, а полок ${level.shelves.length}`);
    if (level.shelves.every((_, i) => level.narrow![i])) err.push('все полки узкие');
    level.narrow.forEach((n, i) => {
      if (n && (level.paint?.[i] ?? -1) >= 0) err.push(`полка ${i + 1}: узкая полка не может быть камерой`);
      if (n && (level.locks?.[i] ?? 0) > 0) err.push(`полка ${i + 1}: узкая полка не может быть на замке`);
    });
  }
  if (level.moves !== null) {
    if (!level.stars) err.push('у уровня с лимитом нет порогов звёзд');
  } else if (level.stars) err.push('у уровня без лимита не должно быть порогов звёзд');
  return err;
}

/**
 * Баланс уровня с покрасочными камерами (этап 10.2): камера перекрашивает любую деталь в свой цвет, поэтому точного
 * равенства нет — цвет камеры может добрать детали из лишних деталей других цветов (в гайках: шестерёнка = 4, колесо = 16).
 * Остаток на полках допустим; решаемость проверяет решатель (verify, генератор).
 */
function paintBalanceErrors(balance: ColorBalance[], booths: Set<Color>): string[] {
  const err: string[] = [];
  const units = (b: ColorBalance) => b.start[0] + MERGE_COUNT * b.start[1];
  const needU = (b: ColorBalance) => MERGE_COUNT * b.order[0] + MERGE_COUNT * MERGE_COUNT * b.order[1];
  let surplus = 0;
  let deficit = 0;
  for (const b of balance) {
    const tag = `цвет ${b.color}`;
    if (b.start[2] > 0) err.push(`${tag}: звёзды на старте не нужны`);
    const d = units(b) - needU(b);
    if (booths.has(b.color)) {
      if (d < 0) deficit -= d;
    } else if (d < 0) err.push(`${tag}: деталей не хватает на заказ, а камеры такого цвета нет`);
    else surplus += d;
  }
  if (deficit > surplus) err.push(`камере не из чего добрать ${deficit} гаек (лишних деталей других цветов — ${surplus})`);
  return err;
}

function balanceErrors(balance: ColorBalance[]): string[] {
  const err: string[] = [];
  for (const b of balance) {
    const [n1, n2, n3] = b.start;
    const [o2, o3] = b.order;
    const tag = `цвет ${b.color}`;
    if (n3 > 0) err.push(`${tag}: звёзды на старте не нужны`);
    if (n1 % MERGE_COUNT !== 0) err.push(`${tag}: кругов ${n1} — не делится на ${MERGE_COUNT}`);
    const made2 = Math.floor(n1 / MERGE_COUNT);
    const m2 = n2 + made2;
    if (o2 + o3 === 0) continue; // помеха
    if (made2 < o2) err.push(`${tag}: в заказе ${o2} квадр., а из кругов собирается ${made2}`);
    if (m2 - o2 !== MERGE_COUNT * o3) {
      err.push(`${tag}: квадратов ${m2} (старт ${n2} + из кругов ${made2}), нужно ${o2} в заказ + ${MERGE_COUNT * o3} на звёзды`);
    }
  }
  return err;
}

/**
 * JSON уровня в том же виде, что файлы src/levels/<мир>/NN.json: отступ 2, короткие массивы и объекты
 * (полка, заказ, звёзды) — в одну строку. Пишут npm run ease, npm run pick и экспорт редактора.
 */
export function formatLevelJson(v: unknown, ind = ''): string {
  const flat = (x: unknown) => typeof x !== 'object' || x === null;
  if (Array.isArray(v)) {
    if (v.every(flat)) return `[${v.map((x) => JSON.stringify(x)).join(', ')}]`;
    return `[\n${v.map((x) => `${ind}  ${formatLevelJson(x, `${ind}  `)}`).join(',\n')}\n${ind}]`;
  }
  if (v && typeof v === 'object') {
    const e = Object.entries(v).filter(([, x]) => x !== undefined);
    if (e.every(([, x]) => flat(x))) return `{ ${e.map(([k, x]) => `${JSON.stringify(k)}: ${JSON.stringify(x)}`).join(', ')} }`;
    return `{\n${e.map(([k, x]) => `${ind}  ${JSON.stringify(k)}: ${formatLevelJson(x, `${ind}  `)}`).join(',\n')}\n${ind}}`;
  }
  return JSON.stringify(v);
}
