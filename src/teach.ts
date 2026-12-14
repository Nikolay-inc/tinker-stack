// Обучение новичка (раздел «Обучение новичка» в docs/PLAN.md): чем учим каждую новинку и что на уровне появляется
// впервые по данным. Без Phaser — его проверяют npm run verify и тесты: у каждой новинки уровня (поле intro) должно
// быть обучение, а новинка не должна встречаться раньше своего уровня знакомства.

import { colorsOf, isGrease, isHidden, isRusty, rankOf } from './core/pieces';
import type { Level } from './core/types';

/**
 * Как учим новинку (реализовано в GameScene/RulesScene). Новинки без записи — ещё без обучения:
 * verify не пустит уровень, который с ними знакомит.
 */
export const TEACHING: Record<string, string> = {
  tap: 'рука ведёт каждый ход тапами, без текста (уровень 1)',
  merge: 'первое слияние замедлено, плашка-значки «4 × гайка = шестерёнка»',
  order: 'бланк пульсирует на старте, первая деталь летит в него медленно',
  drag: 'рука показывает перетаскивание, плашка «можно тянуть пальцем»',
  positions: 'позиции бланка пульсируют на старте',
  color: 'детали нового цвета пульсируют на старте',
  shelf: 'новая полка подсвечена, плашка «Ещё одна полка»',
  chain: 'карточка правил «Колесо»',
  limit: 'счётчик ходов пульсирует, плашка; на «Почти!» — пояснение к «+5 ходов»',
  stars: 'после победы — за что даются звёзды (один раз)',
  magnet: 'карточка правил «Магнит» и рука',
  rust: 'карточка правил «Ржавчина», ржавые детали пульсируют, плашка, рука показывает первый ход',
  box: 'карточка правил «Ящик с сюрпризом», ящики пульсируют, плашка, рука показывает ход, который открывает ящик',
  lock: 'карточка правил «Замок на полке», замок пульсирует, плашка, рука показывает первый ход',
  queue: 'карточка правил «Очередь заказов», следующий бланк пульсирует, плашка, рука показывает первый ход',
  grease: 'карточка правил «Смазка», капля масла пульсирует, плашка, рука показывает ход со смазкой',
  paint: 'карточка правил «Покрасочная камера», камера пульсирует, плашка, рука показывает перенос в камеру',
  narrow: 'карточка правил «Узкая полка», узкая полка пульсирует, плашка, рука показывает ход с узкой полкой',
};

/** Новинки, которые по данным не вычислить (объявляются в плане). */
export const DECLARED = ['tap', 'merge', 'order', 'drag'];

/**
 * Что на уровне появляется впервые по сравнению со всеми предыдущими уровнями (по данным JSON): больше позиций
 * заказа, новый цвет, больше полок, колесо в заказе, лимит ходов и звёзды, магнит.
 */
export function noveltyOf(level: Level, prev: Level[]): string[] {
  if (!prev.length) return [];
  const out: string[] = [];
  const max = (f: (l: Level) => number) => Math.max(...prev.map(f));
  const colors = colorsOf(level.shelves.flat());
  const oldColors = colorsOf(prev.flatMap((l) => l.shelves.flat()));
  if (level.order.length > max((l) => l.order.length)) out.push('positions');
  if ([...colors].some((c) => !oldColors.has(c)) && colors.size > max((l) => colorsOf(l.shelves.flat()).size)) out.push('color');
  if (level.shelves.length > max((l) => l.shelves.length)) out.push('shelf');
  const wheel = (l: Level) => l.order.some((o) => rankOf(o.piece) === 3);
  if (wheel(level) && !prev.some(wheel)) out.push('chain');
  if (level.moves !== null && prev.every((l) => l.moves === null)) out.push('limit', 'stars');
  if (level.magnet && !prev.some((l) => l.magnet)) out.push('magnet');
  const rust = (l: Level) => l.shelves.flat().some(isRusty);
  if (rust(level) && !prev.some(rust)) out.push('rust');
  const box = (l: Level) => l.shelves.flat().some(isHidden);
  if (box(level) && !prev.some(box)) out.push('box');
  const lock = (l: Level) => !!l.locks?.some((n) => n > 0);
  if (lock(level) && !prev.some(lock)) out.push('lock');
  const queue = (l: Level) => !!l.queue?.length;
  if (queue(level) && !prev.some(queue)) out.push('queue');
  const oil = (l: Level) => l.shelves.flat().some(isGrease);
  if (oil(level) && !prev.some(oil)) out.push('grease');
  const booth = (l: Level) => !!l.paint?.some((c) => c >= 0);
  if (booth(level) && !prev.some(booth)) out.push('paint');
  const slim = (l: Level) => !!l.narrow?.some(Boolean);
  if (slim(level) && !prev.some(slim)) out.push('narrow');
  return out;
}

/** Цвета уровня, которых не было ни на одном предыдущем (их детали пульсируют на старте). */
export function newColors(level: Level, prev: Level[]): string[] {
  const old = colorsOf(prev.flatMap((l) => l.shelves.flat()));
  return [...colorsOf(level.shelves.flat())].filter((c) => !old.has(c));
}
