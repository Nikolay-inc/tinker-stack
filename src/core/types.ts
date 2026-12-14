// Типы игры. Логика не знает про Phaser — её можно тестировать и гонять решателем.

/** Цвета деталей: красный, синий, жёлтый, зелёный, фиолетовый. */
export const COLORS = ['r', 'b', 'y', 'g', 'p'] as const;
export type Color = (typeof COLORS)[number];
export type Rank = 1 | 2 | 3;

/** Максимальный уровень детали (звезда). Четыре звезды не сливаются. */
export const MAX_RANK = 3;
/** Сколько деталей помещается на полку. */
export const CAPACITY = 4;
/** Узкая полка (этап 10.3): сколько деталей на неё помещается — четыре одинаковые на ней не собрать. */
export const NARROW_CAPACITY = 2;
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
  /**
   * Замки на полках (этап 8.2), по полкам снизу вверх: сколько колёс собрать, чтобы полка открылась; 0 или нет — открыта.
   * Облегчение раскладывает детали по тем же полкам — замки остаются на своих местах.
   */
  locks?: number[];
  /**
   * Очередь заказов (этап 8.3): следующие бланки после order. Собирается только текущий бланк; деталь для
   * следующего ждёт на полке и сама улетает, когда её бланк станет текущим.
   */
  queue?: OrderItem[][];
  /**
   * Покрасочные камеры (этап 10.2), по полкам снизу вверх: номер цвета камеры (индекс в COLORS) или −1 — обычная полка.
   * Деталь, положенная на камеру, перекрашивается в её цвет. В JSON — буквы цветов и '' («paint»: ["", "r"]).
   */
  paint?: number[];
  /**
   * Узкие полки (этап 10.3), по полкам снизу вверх: true — полка вмещает NARROW_CAPACITY деталей, слияния на ней нет.
   * В JSON — 0/1 («narrow»: [0, 1, 0]).
   */
  narrow?: boolean[];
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
  /** Заряды магнита на эту попытку (прокачка в мастерской: 1 → 2 → 3; 0 — магнита нет или кончился). */
  magnets: number;
  /**
   * Запасная полка (прокачка: 0 → 1 → 2 места): в каждом месте — одна группа одинаковых деталей (строка) или ''.
   * Отложить группу и вернуть её на полку — по ходу.
   */
  spare: string[];
  /** Заряды ключа на эту попытку (прокачка: 0 → 1 → 2): ключ снимает одну помеху — ржавчину с детали. */
  keys: number;
  /** Сделано ходов (магнит и ключ ходом не считаются). */
  moves: number;
  /** Замки по полкам: сколько ещё колёс собрать до открытия (0 — полка открыта). */
  locks: number[];
  /** Все бланки очереди (первый — level.order); [] — очереди нет. Общий массив, не меняется. */
  forms: OrderItem[][];
  /** Номер текущего бланка очереди (need и orderPieces — его позиции). */
  form: number;
  /** Покрасочные камеры по полкам: номер цвета или −1; [] — камер нет. Общий массив, не меняется. */
  paint: number[];
  /** Узкие полки: true — вмещает NARROW_CAPACITY; [] — узких нет. Общий массив, не меняется. */
  narrow: boolean[];
}

export type Action =
  | { kind: 'move'; from: number; to: number }
  | { kind: 'magnet'; shelf: number }
  /** Отложить верхнюю группу полки в пустое место запасной полки. */
  | { kind: 'stash'; from: number; slot: number }
  /** Вернуть отложенное на полку (пустую или с такой же деталью сверху), сколько влезет. */
  | { kind: 'unstash'; slot: number; to: number }
  /** Ключ: снять ржавчину с верхней ржавой детали полки. */
  | { kind: 'key'; shelf: number };

/** Что произошло за действие — для анимации. */
export interface Effects {
  /** Перемещённые детали: откуда (полка, позиция) → куда. */
  moved: { from: number; fromIndex: number; to: number; toIndex: number; piece: string }[];
  /** Слияние на полке: какие детали и во что. */
  merge: { shelf: number; piece: string; result: string; grease?: boolean } | null;
  /** Деталь после слияния улетела в заказ (номер позиции заказа). */
  delivered: { shelf: number; piece: string; orderIndex: number } | null;
  /** После слияния с деталей полки облетела ржавчина: номера деталей (снизу), которые стали чистыми. */
  rustOff: { shelf: number; indices: number[] } | null;
  /** Запасная полка: группа ушла с полки в место slot (in) или вернулась на полку (out). */
  spare?: { dir: 'in' | 'out'; slot: number; shelf: number; piece: string; count: number; shelfIndex: number } | null;
  /** Ключ снял ржавчину с детали (полка, номер снизу). */
  unrust?: { shelf: number; index: number; kind?: 'rust' | 'box' | 'lock' } | null;
  /** Открылись детали из ящика (оказались сверху полки): полка и место. */
  opened?: { shelf: number; index: number }[];
  /**
   * Текущий бланк собран — открылся следующий (этап 8.3): его номер и детали, которые ждали на полках и улетели в него
   * (полка, место, позиция бланка).
   */
  form?: { index: number; pulled: { shelf: number; index: number; piece: string; orderIndex: number }[] } | null;
  /** Собрано колесо (этап 8.2): замки на этих полках стали на одно колесо ближе, opened — какие открылись. */
  locks?: { shelves: number[]; opened: number[] } | null;
  /** Покрасочная камера перекрасила положенные детали (этап 10.2): полка, какие места, было → стало. */
  painted?: { shelf: number; indices: number[]; from: string; to: string } | null;
}
