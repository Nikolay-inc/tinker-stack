// План 90 уровней (раздел «Структура 90 уровней» в docs/PLAN.md) — по образцу планов миров Glowtrail.
// По нему npm run verify проверяет каждый уровень, у которого есть JSON, а npm run pick подбирает уровни
// из кандидатов генератора. Логики Phaser здесь нет.
//
// Обучение 1–10 — как раньше (правила в CLAUDE.md). Дальше каждый десяток приносит одну механику:
// 11–20 без новых правил (длинные заказы, до 8 полок), 21 «Ржавчина», 31 «Ящик с сюрпризом», 41 «Замок на полке»,
// 51 «Очередь заказов», 61 «Смазка», 71 «Покрасочная камера», 81 «Узкая полка» (вместо конвейера — этап 10.3). Роли в десятке: 1–3 лёгкие
// (1-й — знакомство с механикой, она в одиночку), 4–7 средние, 8 — передышка, 9 — сложнее, 10 — испытание
// «Срочный заказ». Смешивание механик — только в конце мира (58–60 — механики «Свалки», 88–90 — все).

import type { Tutorial } from '../core/types';

export type Role = 'tutorial' | 'easy' | 'medium' | 'breather' | 'harder' | 'challenge';

/** Механики уровня: магнит (с 6-го) и семь новых из плана. Новые пока не реализованы — их добавят этапы 5–10. */
export const MECHANICS = ['magnet', 'rust', 'box', 'lock', 'queue', 'grease', 'paint', 'narrow'] as const;
export type Mechanic = (typeof MECHANICS)[number];

/**
 * Что появляется на уровне впервые (поле intro). tap, merge, order, drag — объявляются в плане;
 * остальное verify вычисляет сам и сверяет с планом: больше позиций заказа, новый цвет, ещё полка,
 * цепочка до колеса, лимит ходов и звёзды, механика.
 */
export type Intro = 'tap' | 'merge' | 'order' | 'drag' | 'positions' | 'color' | 'shelf' | 'chain' | 'limit' | 'stars' | Mechanic;

export interface Slot {
  num: number;
  role: Role;
  shelves: [number, number];
  colors: [number, number];
  /** Позиций в заказе. */
  positions: [number, number];
  /** Можно ли колесо (уровень 3) в заказе. */
  rank3: boolean;
  /** Запас ходов сверх минимума; null — без лимита. */
  reserve: [number, number] | null;
  tutorial: Tutorial;
  /** Обязательные механики. */
  needs: Mechanic[];
  /** Какие ещё механики можно. */
  allows: Mechanic[];
  intro: Intro[];
  /** Целевой минимум ходов (по решателю, без магнита): по нему pick выбирает кандидата, verify предупреждает. */
  target: number;
  /** Сколько первых ходов подряд нельзя проиграть, как ни ходи. */
  safe: number;
  /** Название-заготовка (только для разработчика; игроку — ключ i18n level.<номер>). */
  name: string;
}

/** На старте — не меньше стольких разных ходов. */
export const MIN_FIRST_MOVES = 4;
/** Отклонение минимума ходов от целевого, после которого verify предупреждает. */
export const TARGET_TOLERANCE = 3;
/** Минимум ходов растёт не больше чем на столько за уровень (кроме испытаний). */
export const MAX_STEP = 2;

const tut = (
  num: number,
  shelves: [number, number],
  colors: number,
  positions: [number, number],
  rank3: boolean,
  reserve: [number, number] | null,
  tutorial: Tutorial,
  magnet: boolean,
  intro: Intro[],
  target: number,
  name: string,
): Slot => ({
  num,
  role: 'tutorial',
  shelves,
  colors: [colors, colors],
  positions,
  rank3,
  reserve,
  tutorial,
  needs: magnet ? ['magnet'] : [],
  allows: [],
  intro,
  target,
  safe: num <= 5 ? 3 : 2,
  name,
});

/** Обучение 1–10 — ровно такие, какие уровни уже есть (правила — в CLAUDE.md, «План обучения»). */
const TUTORIAL: Slot[] = [
  tut(1, [3, 4], 2, [1, 1], false, null, 'moves', false, ['tap', 'merge', 'order'], 2, 'Первая деталь'),
  tut(2, [4, 5], 3, [2, 2], false, null, null, false, ['drag', 'positions', 'color', 'shelf'], 4, 'Два заказа'),
  tut(3, [4, 5], 3, [2, 2], false, null, null, false, [], 6, 'Жёлтая партия'),
  tut(4, [5, 5], 3, [1, 2], true, null, null, false, ['chain'], 7, 'Первое колесо'),
  tut(5, [5, 6], 3, [1, 2], true, [5, 6], null, false, ['limit', 'stars', 'shelf'], 8, 'Счёт ходов'),
  tut(6, [5, 6], 4, [2, 2], true, [5, 6], 'magnet', true, ['magnet', 'color'], 8, 'Магнит'),
  tut(7, [6, 6], 4, [2, 2], true, [5, 6], null, true, [], 9, 'Зелёный цех'),
  tut(8, [6, 6], 4, [2, 3], true, [5, 6], null, true, ['positions'], 10, 'Три позиции'),
  tut(9, [7, 7], 5, [2, 3], true, [4, 4], null, true, ['color', 'shelf'], 11, 'Пять цветов'),
  tut(10, [7, 7], 5, [2, 3], true, [4, 4], null, true, [], 12, 'Большой заказ'),
];

/** Десятки после обучения: механика, запас ходов, тема названий. */
interface Ten {
  from: number;
  mechanic: Mechanic | null;
  reserve: [number, number];
  /** Целевой минимум ходов у средних уровней в начале и в конце десятка. */
  target: [number, number];
  theme: string;
}

const TENS: Ten[] = [
  { from: 11, mechanic: null, reserve: [3, 4], target: [12, 14], theme: 'Длинный заказ' },
  { from: 21, mechanic: 'rust', reserve: [3, 3], target: [13, 16], theme: 'Ржавчина' },
  { from: 31, mechanic: 'box', reserve: [3, 3], target: [13, 15], theme: 'Ящик с сюрпризом' },
  { from: 41, mechanic: 'lock', reserve: [3, 3], target: [14, 16], theme: 'Замок на полке' },
  { from: 51, mechanic: 'queue', reserve: [2, 3], target: [15, 18], theme: 'Очередь заказов' },
  { from: 61, mechanic: 'grease', reserve: [2, 3], target: [14, 16], theme: 'Смазка' },
  // Камера раздувает перебор решателя: в предел подсказки (PICK_MAX_STATES) влезают уровни с минимумом до ~15 ходов (этап 10.2).
  { from: 71, mechanic: 'paint', reserve: [2, 2], target: [12, 13], theme: 'Покрасочная камера' },
  // Конвейер раздувал перебор в 100–180 раз — заменён «Узкой полкой» (этап 10.3); смешивание 88–90 с камерой тяжёлое.
  { from: 81, mechanic: 'narrow', reserve: [2, 2], target: [15, 18], theme: 'Узкая полка' },
];

/** Роль по месту в десятке (1…10). */
const ROLE_AT: Role[] = ['easy', 'easy', 'easy', 'medium', 'medium', 'medium', 'medium', 'breather', 'harder', 'challenge'];
/**
 * Насколько цель на месте k десятка отличается от средней линии: лёгкие ниже, передышка проседает,
 * «сложнее» и испытание выше. Соседние места отличаются не больше чем на MAX_STEP (кроме испытания).
 */
const SHIFT_AT = [-2, -2, -1, 0, 0, 1, 1, 0, 1, 3];

/**
 * Механики, которые можно смешивать в конце мира: 58–60 — «Свалка», 88–90 — все, кроме покрасочной камеры.
 * Камера (ей нужны две пустые полки) вместе с узкой полкой и пятью другими механиками не оставляет места
 * для набора деталей, а где набор сошёлся — раздувает перебор сверх предела подбора: на 12 тыс. попыток
 * финала со всеми механиками не нашлось ни одного кандидата (этап 10.3). Камера — главная механика 71–80.
 */
function mixAt(num: number): Mechanic[] {
  if (num >= 58 && num <= 60) return ['box', 'lock'];
  if (num >= 88) return ['rust', 'box', 'lock', 'queue', 'grease'];
  return [];
}

function laterSlots(): Slot[] {
  const out: Slot[] = [];
  for (const ten of TENS) {
    for (let k = 1; k <= 10; k++) {
      const num = ten.from + k - 1;
      const role = ROLE_AT[k - 1];
      const easy = role === 'easy' || role === 'breather';
      const m = ten.mechanic;
      // 11–20: заказы из 3 позиций; на 14-м впервые 8 полок.
      const garageTwo = ten.from === 11;
      const shelves: [number, number] = garageTwo ? (num < 14 ? [6, 7] : num === 14 ? [8, 8] : [6, 8]) : k === 1 ? [6, 7] : [6, 8];
      const positions: [number, number] = garageTwo && role !== 'breather' ? [3, 3] : [2, 3];
      const reserve: [number, number] = role === 'challenge' ? [ten.reserve[0], ten.reserve[0]] : easy ? [ten.reserve[1], ten.reserve[1]] : ten.reserve;
      const base = ten.target[0] + ((ten.target[1] - ten.target[0]) * (k - 1)) / 9;
      const intro: Intro[] = [];
      if (m && k === 1) intro.push(m);
      if (num === 14) intro.push('shelf');
      const needs: Mechanic[] = ['magnet', ...(m ? [m] : [])];
      // 30 — испытание «Гаража»: ржавчина; 60 — «Свалки»: очередь с ящиками и замками; 90 — всё вместе.
      out.push({
        num,
        role,
        shelves,
        // 11–20 по плану — 5 цветов; дальше — 4–5 (передышки и знакомства бывают с 4).
        colors: garageTwo ? [5, 5] : [4, 5],
        positions,
        rank3: true,
        reserve,
        tutorial: null,
        needs,
        allows: mixAt(num).filter((x) => !needs.includes(x)),
        intro,
        target: Math.round(base) + SHIFT_AT[k - 1] - (m && k === 1 ? 1 : 0),
        // Покраска необратима, а запас — 2 хода: на местах с камерой безопасен только первый ход (этап 10.2).
        safe: ten.mechanic === 'paint' ? 1 : easy || intro.length ? 2 : 1,
        name: role === 'challenge' ? `Срочный заказ ${num}` : `${ten.theme} ${k}`,
      });
    }
  }
  return out;
}

export const CURVE: Slot[] = [...TUTORIAL, ...laterSlots()];

export function slotOf(num: number): Slot | undefined {
  return CURVE[num - 1];
}

/**
 * Что нового на уровне по плану (без объявляемых tap/merge/order/drag): сравнение с верхними границами
 * всех предыдущих уровней. verify требует, чтобы это совпадало с полем intro.
 */
export function computedIntro(num: number): Intro[] {
  const slot = CURVE[num - 1];
  const prev = CURVE.slice(0, num - 1);
  if (!prev.length) return [];
  const max = (f: (s: Slot) => number) => Math.max(...prev.map(f));
  const out: Intro[] = [];
  if (slot.positions[1] > max((s) => s.positions[1])) out.push('positions');
  if (slot.colors[1] > max((s) => s.colors[1])) out.push('color');
  if (slot.shelves[1] > max((s) => s.shelves[1])) out.push('shelf');
  if (slot.rank3 && !prev.some((s) => s.rank3)) out.push('chain');
  if (slot.reserve && !prev.some((s) => s.reserve)) out.push('limit', 'stars');
  for (const m of [...slot.needs, ...slot.allows]) if (!prev.some((s) => s.needs.includes(m) || s.allows.includes(m))) out.push(m);
  return out;
}

/** Объявляемые новинки (их по данным не вычислить). */
export const DECLARED_INTRO: Intro[] = ['tap', 'merge', 'order', 'drag'];
