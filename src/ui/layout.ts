// Раскладка экрана уровня: верхняя панель, заказ-наряд, гаражный стеллаж, нижние кнопки.
// Стеллаж — один столбец горизонтальных полок. Детали стоят на полке вплотную к левой стойке,
// брать можно только крайнюю правую группу (как книги у ограничителя).
// Без Phaser — чтобы тестом проверить, что ничего не вылезает за край и не перекрывается.

import { CAPACITY } from '../core/types';
import { W } from './theme';

export const HUD_Y = 100;
export const ORDER_Y = 330; // центр заказа-наряда
export const ORDER_H = 250;
export const BOARD_TOP = 490;
export const BOARD_BOTTOM = 1660;
export const BUTTONS_Y = 1775;

export interface ShelfBox {
  /** Центр полки по X. */
  x: number;
  /** Верх доски полки — на этой линии стоят детали. */
  baseY: number;
  /** Внутренний край левой стойки и правый край доски. */
  left: number;
  right: number;
  /** Высота ряда (полка + место над ней). */
  rowH: number;
}

export interface BoardLayout {
  shelves: ShelfBox[];
  /** Размер детали. */
  piece: number;
  /** Шаг между деталями по горизонтали. */
  pitch: number;
  /** Отступ первой детали от левой стойки. */
  pad: number;
  /** На сколько выдвигается вправо выбранная группа. */
  pull: number;
  /** Стойки стеллажа (внешние края) и верх/низ. */
  rackLeft: number;
  rackRight: number;
  rackTop: number;
  rackBottom: number;
}

/** Толщина стойки стеллажа. */
export const POST = 26;
/**
 * Полки чуть наклонены влево (правый край выше): детали как будто скатились к упору слева.
 * Так без слов видно, где «дно» стопки и что брать можно только с правого, открытого края.
 */
export const SHELF_SLOPE = 0.06;
/** Угол наклона доски и стоящих на ней деталей (Phaser: минус — против часовой). */
export const SHELF_TILT = -Math.atan(SHELF_SLOPE);

export function boardLayout(n: number): BoardLayout {
  return boardLayoutIn(n, BOARD_TOP, BOARD_BOTTOM);
}

/** Стеллаж из n полок в полосе top…bottom (карточки правил рисуют мини-стеллаж той же раскладкой). */
export function boardLayoutIn(n: number, BOARD_TOP: number, BOARD_BOTTOM: number): BoardLayout {
  const area = BOARD_BOTTOM - BOARD_TOP;
  const rowH = Math.floor(Math.min(190, area / n));
  const piece = Math.round(Math.min(rowH * 0.72, 138));
  const pitch = Math.round(piece * 1.1);
  const pad = Math.round(piece * 0.2);
  const inner = CAPACITY * pitch + pad * 2;
  const pull = Math.round(piece * 0.6);
  const total = rowH * n;
  const top = BOARD_TOP + (area - total) / 2;
  // Стеллаж чуть левее центра: справа остаётся место, куда выдвигается взятая группа.
  const left = Math.round(W / 2 - inner / 2 - pull / 2);
  const shelves: ShelfBox[] = [];
  for (let i = 0; i < n; i++) {
    const baseY = Math.round(top + rowH * (i + 1) - 18);
    shelves.push({ x: left + inner / 2, baseY, left, right: left + inner, rowH });
  }
  return {
    shelves,
    piece,
    pitch,
    pad,
    pull,
    rackLeft: left - POST,
    rackRight: left + inner + POST,
    rackTop: Math.round(top - 10),
    rackBottom: Math.round(top + total + 14),
  };
}

/** Центр детали в слоте k (0 — у левой стойки) на полке i. Дробное k — между слотами. */
export function slotPos(L: BoardLayout, i: number, k: number): { x: number; y: number } {
  const b = L.shelves[i];
  const x = b.left + L.pad + L.pitch * (k + 0.5);
  return { x, y: b.baseY - L.piece * 0.41 + (b.x - x) * SHELF_SLOPE };
}
