// Кодирование деталей: цвет + уровень ↔ один символ. Ржавая деталь (этап 5.4) — тот же символ в верхнем регистре
// (в JSON — «r1!»): её нельзя взять, пока на её полке не случится слияние; для слияния и заказа она такая же.
// Деталь в ящике (этап 8.1) — тот же символ, сдвинутый в область Private Use (U+E000 + код, у неё нет регистра);
// в JSON — «r1?». Пока она скрыта, её не видно и она ни с чем не сливается; открывается, оказавшись сверху полки.

import { COLORS, MAX_RANK, type Color, type Rank } from './types';

export const PIECE_TYPES = COLORS.length * MAX_RANK;

export function code(color: Color, rank: Rank, rusty = false): string {
  const c = String.fromCharCode(97 + COLORS.indexOf(color) * MAX_RANK + (rank - 1));
  return rusty ? c.toUpperCase() : c;
}

const HIDDEN = 0xe000;

/** Ржавая ли деталь. */
export const isRusty = (p: string): boolean => p !== p.toLowerCase();
/** Та же деталь без ржавчины (скрытую не открывает). */
export const clean = (p: string): string => p.toLowerCase();
/** Деталь в ящике (скрыта). */
export const isHidden = (p: string): boolean => p.charCodeAt(0) >= HIDDEN;
/** Деталь в ящике. */
export const hide = (p: string): string => (isHidden(p) ? p : String.fromCharCode(clean(p).charCodeAt(0) + HIDDEN));
/** Открытая деталь (из ящика — та же деталь, уже видна). */
export const reveal = (p: string): string => (isHidden(p) ? String.fromCharCode(p.charCodeAt(0) - HIDDEN) : p);
/** Помеха, которую снимает ключ: ржавчина или крышка ящика. */
export const isObstacle = (p: string): boolean => isRusty(p) || isHidden(p);
/** Что это за деталь на самом деле: без ржавчины и без ящика. */
const base = (p: string): string => clean(reveal(p));

export function colorOf(p: string): Color {
  return COLORS[Math.floor((base(p).charCodeAt(0) - 97) / MAX_RANK)];
}

export function colorIndex(p: string): number {
  return Math.floor((base(p).charCodeAt(0) - 97) / MAX_RANK);
}

export function rankOf(p: string): Rank {
  return (((base(p).charCodeAt(0) - 97) % MAX_RANK) + 1) as Rank;
}

/** Следующий уровень детали (того же цвета, чистая) или null для колеса. */
export function nextRank(p: string): string | null {
  const r = rankOf(p);
  return r >= MAX_RANK ? null : String.fromCharCode(base(p).charCodeAt(0) + 1);
}

/** Запись в JSON уровня: «r1», «b2», «y3»; ржавая — «r1!», в ящике — «r1?». */
export function parsePiece(s: string): string {
  const m = /^([rbygp])([123])([!?]?)$/.exec(s.trim());
  if (!m) throw new Error(`Неизвестная деталь «${s}»`);
  const c = code(m[1] as Color, Number(m[2]) as Rank, m[3] === '!');
  return m[3] === '?' ? hide(c) : c;
}

export function pieceName(p: string): string {
  return `${colorOf(p)}${rankOf(p)}${isRusty(p) ? '!' : isHidden(p) ? '?' : ''}`;
}
