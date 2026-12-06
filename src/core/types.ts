// Типы игры. Логика не знает про Phaser — её можно тестировать и гонять решателем.

/** Цвета деталей: красный, синий, жёлтый, зелёный, фиолетовый. */
export const COLORS = ['r', 'b', 'y', 'g', 'p'] as const;
export type Color = (typeof COLORS)[number];
export type Rank = 1 | 2 | 3;

/** Максимальный уровень детали (звезда). Четыре звезды не сливаются. */
export const MAX_RANK = 3;
/** Сколько деталей помещается на полку. */
export const CAPACITY = 4;
/** Сколько одинаковых деталей сливаются в одну. */
export const MERGE_COUNT = 4;
/** Магнит: сколько деталей максимум притягивает. */
export const MAGNET_PULL = 3;

/**
 * Деталь кодируется одним символом: 'a' + цвет * 3 + (уровень − 1).
 * Так полка — короткая строка (снизу вверх), а состояние легко хэшировать в решателе.
 */
export type PieceCode = string;

export interface OrderItem {
  piece: PieceCode;
  count: number;
}

export type Tutorial = 'moves' | 'magnet' | null;

/** Шаг заранее посчитанного облегчения (src/core/ease.ts). */
export interface EaseStep {
  /** Полки снизу вверх (коды деталей). */
  shelves: PieceCode[][];
  /** Лимит ходов; null — без лимита. */
  moves: number | null;
  /** Минимум ходов по решателю (без магнита) — verify сверяет. */
  minMoves: number;
}

export interface Level {
  id: number;
  name: string;
  /** Полки снизу вверх, коды деталей. */
  shelves: PieceCode[][];
  order: OrderItem[];
  /** Лимит ходов; null — без лимита. */
  moves: number | null;
  /** Пороги звёзд для уровней с лимитом: сколько ходов должно остаться. */
  stars: { two: number; three: number } | null;
  /** moves — рука показывает каждый ход; magnet — рука учит магниту. */
  tutorial: Tutorial;
  /** Доступен ли магнит. */
  magnet: boolean;
  /** Облегчение после 2 и после 4 поражений подряд (npm run ease). */
  ease?: EaseStep[];
  /** Что на уровне появляется впервые (src/teach.ts учит каждую новинку; verify сверяет с планом и данными). */
  intro: string[];
}

export interface State {
  /** Полки снизу вверх. */
  shelves: string[];
  /** Сколько ещё нужно по каждой позиции заказа (в порядке level.order). */
  need: number[];
  /** Коды позиций заказа (копия level.order[].piece — чтобы правила не зависели от Level). */
  orderPieces: string[];
  magnetUsed: boolean;
  /** Сделано ходов (магнит ходом не считается). */
  moves: number;
}

export type Action = { kind: 'move'; from: number; to: number } | { kind: 'magnet'; shelf: number };

/** Что произошло за действие — для анимации. */
export interface Effects {
  /** Перемещённые детали: откуда (полка, позиция) → куда. */
  moved: { from: number; fromIndex: number; to: number; toIndex: number; piece: string }[];
  /** Слияние на полке: какие детали и во что. */
  merge: { shelf: number; piece: string; result: string } | null;
  /** Деталь после слияния улетела в заказ (номер позиции заказа). */
  delivered: { shelf: number; piece: string; orderIndex: number } | null;
  /** После слияния с деталей полки облетела ржавчина: номера деталей (снизу), которые стали чистыми. */
  rustOff: { shelf: number; indices: number[] } | null;
}
