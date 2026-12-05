// Тап или перетаскивание — по точкам в координатах мира (раскладки 1080×1920), а не экрана: камера ставит
// раскладку в безопасную зону, и экранные и мировые координаты одного касания различаются (из Glowtrail).
// Чистые функции без Phaser — тест tests/gesture.test.ts.

import { moveCount } from '../core/game';
import type { State } from '../core/types';

export type Pt = { x: number; y: number };

/** Сдвиг (в единицах раскладки), до которого касание — ещё тап (≈ 12 px экрана телефона). */
export const TAP_SLOP = 36;

export type Gesture = 'tap' | 'drag';

/** Палец ушёл дальше порога — это уже перетаскивание. */
export function isDrag(down: Pt, now: Pt): boolean {
  return Math.abs(now.x - down.x) > TAP_SLOP || Math.abs(now.y - down.y) > TAP_SLOP;
}

/** Что это было по точкам нажатия и отпускания. */
export function gestureOf(down: Pt, up: Pt): Gesture {
  return isDrag(down, up) ? 'drag' : 'tap';
}

/** Прямоугольник (левый верхний угол, размер). */
export type Box = { x: number; y: number; w: number; h: number };
export const inside = (p: Pt, b: Box) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

/** Над какой полкой точка (индекс прямоугольника) или −1 — мимо всех. */
export function shelfAt(p: Pt, boxes: Box[]): number {
  return boxes.findIndex((b) => inside(p, b));
}

/**
 * Чем закончится перетаскивание группы с полки from, отпущенной над полкой over (−1 — мимо):
 * перенос, если туда можно положить; иначе группа возвращается на место.
 */
export function dropResult(s: State, from: number, over: number): { kind: 'move'; to: number } | { kind: 'return' } {
  if (over < 0 || over === from || moveCount(s, from, over) === 0) return { kind: 'return' };
  return { kind: 'move', to: over };
}
