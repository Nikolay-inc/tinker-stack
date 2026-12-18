// Раскладка экрана уровня: верхняя панель, заказ-наряд, гаражный стеллаж, нижние кнопки.
// Стеллаж — один столбец горизонтальных полок. Детали стоят на полке вплотную к левой стойке,
// брать можно только крайнюю правую группу (как книги у ограничителя).
// Без Phaser — чтобы тестом проверить, что ничего не вылезает за край и не перекрывается.

import { CAPACITY } from '../core/types';
import { W } from './theme';

export const HUD_Y = 100;
export const ORDER_Y = 340; // центр заказа-наряда (после сборки 89 — ниже на 10: зазор до подзаголовка)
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
 * Наклон полок. До 10В полки были чуть наклонены к упору слева; с 10В.1 они строго горизонтальные
 * (наклонная стальная полка выглядела кривой), а откуда брать, показывают притушенные детали за крайней группой.
 */
export const SHELF_SLOPE = 0;
/** Угол наклона доски и стоящих на ней деталей (Phaser: минус — против часовой). */
export const SHELF_TILT = -Math.atan(SHELF_SLOPE);

export function boardLayout(n: number): BoardLayout {
  return boardLayoutIn(n, BOARD_TOP, BOARD_BOTTOM);
}

export interface BoardOpts {
  /** Самый высокий ряд и самая крупная деталь (по ширине стеллаж помещается до ~170). */
  maxRow?: number;
  maxPiece?: number;
  /** Доля высоты ряда под деталь. */
  pieceK?: number;
}

/** Стеллаж из n полок в полосе top…bottom (карточки правил рисуют мини-стеллаж той же раскладкой). */
export function boardLayoutIn(n: number, BOARD_TOP: number, BOARD_BOTTOM: number, opts: BoardOpts = {}): BoardLayout {
  const area = BOARD_BOTTOM - BOARD_TOP;
  const rowH = Math.floor(Math.min(opts.maxRow ?? 190, area / n));
  const piece = Math.round(Math.min(rowH * (opts.pieceK ?? 0.72), opts.maxPiece ?? 138));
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

// ---------------------------------------------------------------------------
// Экран уровня целиком: шапка, полоса бланка и спидометра, стеллаж, нижние кнопки (этап 5А.4).

/** Высота нижних кнопок и наименьший зазор между стеллажом и ними (16 css px на 375 px ≈ 46 единиц поля). */
export const BTN_H = 150;
export const BOARD_GAP = 46;

export interface LevelLayout {
  hudY: number;
  /** 7–8 полок: бланк и спидометр — компактной строкой (не выше ~76 css px на 375 px), полкам — больше места. */
  compact: boolean;
  band: { cy: number; top: number; bottom: number };
  ticket: { x: number; y: number; scale: number };
  gauge: { x: number; y: number; scale: number };
  board: BoardLayout;
  btnY: number;
  /** Верх нижних кнопок (подписи — под ними). */
  btnTop: number;
}

/**
 * Раскладка экрана уровня в границах bounds (высокий экран — шире 0…H, stretchBounds): стеллаж занимает всё между
 * полосой бланка и кнопками — на вытянутом телефоне ряды и детали крупнее, а не пустой пол.
 */
export function levelLayout(n: number, bounds: { top: number; bottom: number }): LevelLayout {
  const compact = n >= 7;
  const top = bounds.top;
  const bandH = compact ? 150 : ORDER_H + 10;
  // Зажим планшета не ближе ~16 к подзаголовку (после сборки 89 на 7–8 полках зазор был 2 — на телефоне налезало).
  const cy = top + (compact ? 281 : ORDER_Y);
  const band = { cy, top: cy - bandH / 2, bottom: cy + bandH / 2 };
  const btnY = bounds.bottom - (1920 - BUTTONS_Y);
  const btnTop = btnY - BTN_H / 2;
  // Щит стеллажа выходит на 10 выше первого ряда и на 14 ниже последнего.
  const board = boardLayoutIn(n, band.bottom + 30, btnTop - BOARD_GAP - 14, { maxRow: 230, maxPiece: 165, pieceK: compact ? 0.82 : 0.78 });
  return {
    hudY: top + HUD_Y,
    compact,
    band,
    ticket: compact ? { x: 330, y: cy, scale: 0.65 } : { x: 410, y: cy, scale: 1 },
    gauge: compact ? { x: 880, y: cy, scale: 0.8 } : { x: 900, y: cy, scale: 1 },
    board,
    btnY,
    btnTop,
  };
}

/** Ширина нижней кнопки по их числу: 2–3 — просторно, 4–5 (бустеры: ключ, лоток запасной полки) — уже. */
export const buttonW = (count: number) => (count <= 3 ? 230 : count === 4 ? 200 : 170);

/**
 * Центры нижнего ряда по ширинам элементов: зазор между краями — до 110 (как у 2–3 кнопок), при нехватке места
 * меньше, ряд по центру экрана.
 */
export function rowXs(widths: number[], maxW = W - 40, maxGap = 110): number[] {
  const sum = widths.reduce((a, b) => a + b, 0);
  const gap = widths.length > 1 ? Math.min(maxGap, (maxW - sum) / (widths.length - 1)) : 0;
  let x = W / 2 - (sum + gap * (widths.length - 1)) / 2;
  return widths.map((w) => {
    const c = x + w / 2;
    x += w + gap;
    return c;
  });
}

/** Центры нижних кнопок по их числу: 2 или 3 — ряд по центру экрана. */
export function buttonXs(count: number): number[] {
  const gap = 340;
  return Array.from({ length: count }, (_, i) => W / 2 + (i - (count - 1) / 2) * gap);
}
