// «Заказ дня» (этап 9.3): уровень мира, перекрашенный и с переставленными полками. Перестановка цветов и полок
// (замки — вместе со своими полками) не меняет решаемость, минимум ходов, лимит и звёзды: правила одинаковы для всех
// цветов, а решатель и так сортирует полки. Ржавчина и ящики сохраняются. Облегчение и обучение у заказа дня не
// берутся (раскладка другая). Чистая функция, зерно — номер дня.

import { code, hide, isGrease, isHidden, isRusty, colorOf, rankOf } from './pieces';
import { COLORS, type Color, type Level, type OrderItem } from './types';

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffle<T>(xs: T[], r: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Перекрасить деталь по таблице цветов (ржавчина и ящик сохраняются). */
export function recolor(p: string, map: Record<Color, Color>): string {
  if (isGrease(p)) return p; // смазка без цвета
  const c = code(map[colorOf(p)], rankOf(p), isRusty(p));
  return isHidden(p) ? hide(c) : c;
}

/** Заказ дня из уровня: новые цвета и порядок полок по зерну. */
export function remixLevel(level: Level, seed: number): Level {
  const r = rng(seed);
  // Цвета — перестановка, отличная от исходной (хотя бы один цвет уровня меняется).
  let perm = shuffle([...COLORS], r);
  if (perm.every((c, i) => c === COLORS[i])) perm = [...perm.slice(1), perm[0]];
  const map = Object.fromEntries(COLORS.map((c, i) => [c, perm[i]])) as Record<Color, Color>;
  const order = shuffle(
    level.shelves.map((_, i) => i),
    r,
  );
  const item = (o: OrderItem): OrderItem => ({ piece: recolor(o.piece, map), count: o.count });
  return {
    ...level,
    name: `daily:${level.id}`,
    shelves: order.map((i) => level.shelves[i].map((p) => recolor(p, map))),
    order: level.order.map(item),
    ...(level.queue ? { queue: level.queue.map((f) => f.map(item)) } : {}),
    ...(level.locks ? { locks: order.map((i) => level.locks![i] ?? 0) } : {}),
    // Камера едет вместе со своей полкой и перекрашивается той же таблицей.
    ...(level.paint ? { paint: order.map((i) => { const c = level.paint![i] ?? -1; return c < 0 ? -1 : COLORS.indexOf(map[COLORS[c]]); }) } : {}),
    // Узкая полка тоже едет со своей полкой.
    ...(level.narrow ? { narrow: order.map((i) => level.narrow![i] ?? false) } : {}),
    tutorial: null,
    intro: [],
    ease: undefined,
  };
}
