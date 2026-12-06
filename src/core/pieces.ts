// Кодирование деталей: цвет + уровень ↔ один символ. Ржавая деталь (этап 5.4) — тот же символ в верхнем регистре
// (в JSON — «r1!»): её нельзя взять, пока на её полке не случится слияние; для слияния и заказа она такая же.

import { COLORS, MAX_RANK, type Color, type Rank } from './types';

export const PIECE_TYPES = COLORS.length * MAX_RANK;

export function code(color: Color, rank: Rank, rusty = false): string {
  const c = String.fromCharCode(97 + COLORS.indexOf(color) * MAX_RANK + (rank - 1));
  return rusty ? c.toUpperCase() : c;
}

/** Ржавая ли деталь. */
export const isRusty = (p: string): boolean => p !== p.toLowerCase();
/** Та же деталь без ржавчины. */
export const clean = (p: string): string => p.toLowerCase();

export function colorOf(p: string): Color {
  return COLORS[Math.floor((clean(p).charCodeAt(0) - 97) / MAX_RANK)];
}

export function colorIndex(p: string): number {
  return Math.floor((clean(p).charCodeAt(0) - 97) / MAX_RANK);
}

export function rankOf(p: string): Rank {
  return (((clean(p).charCodeAt(0) - 97) % MAX_RANK) + 1) as Rank;
}

/** Следующий уровень детали (того же цвета, чистая) или null для колеса. */
export function nextRank(p: string): string | null {
  const r = rankOf(p);
  return r >= MAX_RANK ? null : String.fromCharCode(clean(p).charCodeAt(0) + 1);
}

/** Запись в JSON уровня: «r1», «b2», «y3»; ржавая — «r1!». */
export function parsePiece(s: string): string {
  const m = /^([rbygp])([123])(!?)$/.exec(s.trim());
  if (!m) throw new Error(`Неизвестная деталь «${s}»`);
  return code(m[1] as Color, Number(m[2]) as Rank, m[3] === '!');
}

export function pieceName(p: string): string {
  return `${colorOf(p)}${rankOf(p)}${isRusty(p) ? '!' : ''}`;
}
