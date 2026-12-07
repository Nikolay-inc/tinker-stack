// Где поставить плашку обучения (этап 5А.6): плашка не закрывает детали — встаёт над целью, под ней, сбоку
// или выше/ниже по свободному месту, а к цели ведёт стрелка. Чистые функции без Phaser, с тестом.

import { overlaps, type Rect } from './decorLayout';

export interface Pt {
  x: number;
  y: number;
}

const GAP = 40;

/**
 * Центр плашки размером size рядом с целью target: первый вариант, где она целиком в bounds и не задевает ни одну
 * деталь (pieces) и саму цель. Варианты: над целью, под ней, слева, справа, дальше — вверх и вниз по колонке цели.
 */
export function placePlaque(target: Pt, size: { w: number; h: number }, pieces: Rect[], bounds: { left: number; right: number; top: number; bottom: number }): Pt {
  const { w, h } = size;
  const clampX = (x: number) => Math.min(bounds.right - w / 2, Math.max(bounds.left + w / 2, x));
  const rect = (c: Pt): Rect => ({ x: c.x - w / 2, y: c.y - h / 2, w, h });
  const inside = (r: Rect) => r.x >= bounds.left - 0.5 && r.x + r.w <= bounds.right + 0.5 && r.y >= bounds.top && r.y + r.h <= bounds.bottom;
  const self: Rect = { x: target.x - 20, y: target.y - 20, w: 40, h: 40 };
  const free = (c: Pt) => {
    const r = rect(c);
    return inside(r) && !overlaps(r, self) && !pieces.some((p) => overlaps(r, { x: p.x - 6, y: p.y - 6, w: p.w + 12, h: p.h + 12 }));
  };
  const tries: Pt[] = [
    { x: clampX(target.x), y: target.y - GAP - h / 2 },
    { x: clampX(target.x), y: target.y + GAP + h / 2 },
    { x: target.x - GAP - w / 2, y: target.y },
    { x: target.x + GAP + w / 2, y: target.y },
  ];
  for (let d = GAP + 30; d < 1400; d += 30) tries.push({ x: clampX(target.x), y: target.y - d - h / 2 }, { x: clampX(target.x), y: target.y + d + h / 2 });
  return tries.find(free) ?? { x: clampX(target.x), y: bounds.top + h / 2 };
}

/** Откуда рисовать стрелку: точка на краю плашки (центр c, размер size) по направлению к цели. */
export function arrowStart(c: Pt, size: { w: number; h: number }, target: Pt): Pt {
  const dx = target.x - c.x;
  const dy = target.y - c.y;
  if (!dx && !dy) return c;
  const k = Math.min(Math.abs(dx) > 0 ? size.w / 2 / Math.abs(dx) : Infinity, Math.abs(dy) > 0 ? size.h / 2 / Math.abs(dy) : Infinity);
  return { x: c.x + dx * k, y: c.y + dy * k };
}
