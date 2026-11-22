// Кодирование деталей: цвет + уровень ↔ один символ.

import { COLORS, MAX_RANK, type Color, type Rank } from './types';

export const PIECE_TYPES = COLORS.length * MAX_RANK;

export function code(color: Color, rank: Rank): string {
  return String.fromCharCode(97 + COLORS.indexOf(color) * MAX_RANK + (rank - 1));
}

export function colorOf(p: string): Color {
  return COLORS[Math.floor((p.charCodeAt(0) - 97) / MAX_RANK)];
}

export function colorIndex(p: string): number {
  return Math.floor((p.charCodeAt(0) - 97) / MAX_RANK);
}

export function rankOf(p: string): Rank {
  return (((p.charCodeAt(0) - 97) % MAX_RANK) + 1) as Rank;
}

/** Следующий уровень детали (того же цвета) или null для звезды. */
export function nextRank(p: string): string | null {
  const r = rankOf(p);
  return r >= MAX_RANK ? null : String.fromCharCode(p.charCodeAt(0) + 1);
}

/** Запись в JSON уровня: «r1», «b2», «y3». */
export function parsePiece(s: string): string {
  const m = /^([rbygp])([123])$/.exec(s.trim());
  if (!m) throw new Error(`Неизвестная деталь «${s}»`);
  return code(m[1] as Color, Number(m[2]) as Rank);
}

export function pieceName(p: string): string {
  return `${colorOf(p)}${rankOf(p)}`;
}

// Уровни деталей — автозапчасти: гайка → шестерёнка → колесо.
const COLOR_RU: Record<Color, [string, string]> = {
  r: ['красная', 'красное'],
  b: ['синяя', 'синее'],
  y: ['жёлтая', 'жёлтое'],
  g: ['зелёная', 'зелёное'],
  p: ['фиолетовая', 'фиолетовое'],
};
const RANK_RU = ['гайка', 'шестерёнка', 'колесо'];

/** «красное колесо» — для подписей и логов. */
export function pieceTitle(p: string): string {
  const r = rankOf(p);
  return `${COLOR_RU[colorOf(p)][r === 3 ? 1 : 0]} ${RANK_RU[r - 1]}`;
}
