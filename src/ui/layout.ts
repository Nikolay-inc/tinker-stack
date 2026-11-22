// Раскладка экрана уровня: верхняя панель, бланк заказа, полки, нижние кнопки.
// Без Phaser — чтобы тестом проверить, что ничего не вылезает за край и не перекрывается.

import { CAPACITY } from '../core/types';
import { W } from './theme';

export const HUD_Y = 100;
export const ORDER_Y = 330; // центр бланка заказа
export const ORDER_H = 250;
export const BOARD_TOP = 500;
export const BOARD_BOTTOM = 1650;
export const BUTTONS_Y = 1775;
const SIDE = 40;

export interface ShelfBox {
  /** Центр полки по X. */
  x: number;
  /** Низ внутренней части полки (на этой линии стоит нижняя деталь). */
  baseY: number;
  /** Верх внутренней части. */
  topY: number;
  width: number;
}

export interface BoardLayout {
  shelves: ShelfBox[];
  /** Размер детали. */
  piece: number;
  /** Шаг между деталями по вертикали. */
  pitch: number;
  /** На сколько поднимается выбранная группа над полкой. */
  lift: number;
}

/** До 5 полок — один ряд, больше — два ряда (верхний ряд длиннее). */
export function boardLayout(n: number): BoardLayout {
  const rows = n <= 5 ? 1 : 2;
  const perRow = [Math.ceil(n / rows), n - Math.ceil(n / rows)].slice(0, rows);
  const maxPer = perRow[0];
  const colW = Math.min(240, (W - SIDE * 2) / maxPer);
  const piece = Math.round(Math.min(colW * 0.7, rows === 1 ? 150 : 106));
  const pitch = Math.round(piece * 1.04);
  const inner = CAPACITY * pitch + Math.round(piece * 0.18);
  const lift = Math.round(piece * 0.55);
  // Высота ряда: место под поднятую группу + полка + основание.
  const rowH = lift + inner + 40;
  const gap = rows === 2 ? 30 : 0;
  const total = rows * rowH + gap;
  let y = BOARD_TOP + (BOARD_BOTTOM - BOARD_TOP - total) / 2;
  const shelves: ShelfBox[] = [];
  for (const count of perRow) {
    const baseY = y + lift + inner;
    for (let i = 0; i < count; i++) {
      const x = W / 2 + (i - (count - 1) / 2) * colW;
      shelves.push({ x, baseY, topY: baseY - inner, width: Math.round(Math.min(colW - 24, piece * 1.36)) });
    }
    y += rowH + gap;
  }
  return { shelves, piece, pitch, lift };
}

/** Центр детали в слоте k (0 — нижний). */
export function slotY(box: ShelfBox, pitch: number, k: number): number {
  return box.baseY - pitch * (k + 0.5) - 4;
}
