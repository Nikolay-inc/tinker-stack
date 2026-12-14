// Кодирование деталей: цвет + уровень ↔ один символ. Ржавая деталь (этап 5.4) — тот же символ в верхнем регистре
// (в JSON — «r1!»): её нельзя взять, пока на её полке не случится слияние; для слияния и заказа она такая же.
// Деталь в ящике (этап 8.1) — тот же символ, сдвинутый в область Private Use (U+E000 + код, у неё нет регистра);
// в JSON — «r1?». Пока она скрыта, её не видно и она ни с чем не сливается; открывается, оказавшись сверху полки.
// Смазка (этап 10.1) — деталь-джокер без цвета: «шестой цвет» (символы 'p' — гайка, 'q' — шестерёнка), в JSON — «o1», «o2».
// В слиянии заменяет одну деталь любого цвета того же уровня.

import { COLORS, MAX_RANK, type Color, type Rank } from './types';

export const PIECE_TYPES = COLORS.length * MAX_RANK;

export function code(color: Color, rank: Rank, rusty = false): string {
  const c = String.fromCharCode(97 + COLORS.indexOf(color) * MAX_RANK + (rank - 1));
  return rusty ? c.toUpperCase() : c;
}

const HIDDEN = 0xe000;
/** Номер «цвета» смазки — сразу после пяти настоящих. */
export const GREASE = COLORS.length;

/** Смазка уровня rank (1 — гайка, 2 — шестерёнка). */
export const grease = (rank: Rank): string => String.fromCharCode(97 + GREASE * MAX_RANK + (rank - 1));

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

/** Смазка ли это (капля масла, джокер). */
export const isGrease = (p: string): boolean => Math.floor((base(p).charCodeAt(0) - 97) / MAX_RANK) === GREASE;

/**
 * Можно ли положить деталь piece на полку shelf (непустую): на такую же деталь; смазку — на деталь того же уровня
 * любого цвета; на смазку — деталь её уровня, причём такую же, как под каплей (смазка продолжает стопку; под ней
 * пусто, ящик или деталь другого уровня — любую). Смазку на смазку — нельзя (в слиянии она одна).
 */
export function fits(shelf: string, piece: string): boolean {
  const b = clean(shelf[shelf.length - 1]);
  if (b === piece) return !isGrease(piece);
  if (isGrease(piece) === isGrease(b)) return false;
  if (rankOf(b) !== rankOf(piece)) return false;
  if (isGrease(piece)) return true;
  const under = shelf.length > 1 ? clean(shelf[shelf.length - 2]) : '';
  if (!under || isHidden(under) || isGrease(under) || rankOf(under) !== rankOf(b)) return true;
  return under === piece;
}

/**
 * Покрасочная камера (этап 10.2): деталь, положенная на полку-камеру, становится цвета камеры (уровень тот же).
 * Смазку, ржавчину и ящик камера не трогает (ржавую и скрытую и так не переложить). color — номер цвета, −1 — не камера.
 */
export function paintAs(p: string, color: number): string {
  if (color < 0 || isGrease(p) || isObstacle(p)) return p;
  return String.fromCharCode(97 + color * MAX_RANK + (rankOf(p) - 1));
}

/** Настоящие цвета деталей (без смазки). */
export const colorsOf = (pieces: string[]): Set<Color> => new Set(pieces.filter((p) => !isGrease(p)).map(colorOf));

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
  if (isGrease(p)) return null;
  return r >= MAX_RANK ? null : String.fromCharCode(base(p).charCodeAt(0) + 1);
}

/** Запись в JSON уровня: «r1», «b2», «y3»; ржавая — «r1!», в ящике — «r1?»; смазка — «o1», «o2». */
export function parsePiece(s: string): string {
  const m = /^([rbygpo])([123])([!?]?)$/.exec(s.trim());
  if (!m) throw new Error(`Неизвестная деталь «${s}»`);
  if (m[1] === 'o' && (m[2] === '3' || m[3] === '!')) throw new Error(`Смазка бывает только гайкой или шестерёнкой: «${s}»`);
  const c = m[1] === 'o' ? grease(Number(m[2]) as Rank) : code(m[1] as Color, Number(m[2]) as Rank, m[3] === '!');
  return m[3] === '?' ? hide(c) : c;
}

export function pieceName(p: string): string {
  return `${isGrease(p) ? 'o' : colorOf(p)}${rankOf(p)}${isRusty(p) ? '!' : isHidden(p) ? '?' : ''}`;
}
