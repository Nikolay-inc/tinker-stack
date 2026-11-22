// Разбор уровня из JSON и проверка, что количества деталей «сходятся».

import { colorOf, parsePiece, rankOf } from './pieces';
import { CAPACITY, COLORS, MERGE_COUNT, type Color, type Level, type OrderItem, type Tutorial } from './types';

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
}

export function parseLevel(id: number, json: LevelJson): Level {
  const order: OrderItem[] = Object.entries(json.order).map(([p, count]) => ({ piece: parsePiece(p), count }));
  return {
    id,
    name: json.name,
    shelves: json.shelves.map((s) => s.map(parsePiece)),
    order,
    moves: json.moves,
    stars: json.stars ?? null,
    tutorial: json.tutorial ?? null,
    magnet: json.magnet ?? true,
  };
}

export interface ColorBalance {
  color: Color;
  /** Кругов, квадратов, звёзд на старте. */
  start: [number, number, number];
  /** В заказе: квадратов, звёзд. */
  order: [number, number];
}

export function colorBalance(level: Level): ColorBalance[] {
  const out: ColorBalance[] = [];
  for (const color of COLORS) {
    const start: [number, number, number] = [0, 0, 0];
    for (const s of level.shelves) for (const p of s) if (colorOf(p) === color) start[rankOf(p) - 1]++;
    const order: [number, number] = [0, 0];
    for (const o of level.order) if (colorOf(o.piece) === color && rankOf(o.piece) >= 2) order[rankOf(o.piece) - 2] += o.count;
    if (start.some((n) => n > 0) || order.some((n) => n > 0)) out.push({ color, start, order });
  }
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
  level.shelves.forEach((s, i) => {
    if (s.length > CAPACITY) err.push(`на полке ${i + 1} больше ${CAPACITY} деталей`);
    if (s.length >= MERGE_COUNT && s.every((p) => p === s[0]) && rankOf(s[0]) < 3) err.push(`полка ${i + 1} сливается сразу на старте`);
  });
  if (!level.shelves.some((s) => s.length < CAPACITY)) err.push('нет свободного места');
  if (level.order.length === 0) err.push('пустой заказ');
  for (const o of level.order) {
    if (rankOf(o.piece) < 2) err.push('в заказе может быть только квадрат или звезда');
    if (o.count < 1) err.push('количество в заказе должно быть ≥ 1');
  }
  if (new Set(level.order.map((o) => o.piece)).size !== level.order.length) err.push('позиции заказа повторяются');
  for (const b of colorBalance(level)) {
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
  if (level.moves !== null) {
    if (!level.stars) err.push('у уровня с лимитом нет порогов звёзд');
  } else if (level.stars) err.push('у уровня без лимита не должно быть порогов звёзд');
  return err;
}
