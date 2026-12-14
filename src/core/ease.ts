// Заранее посчитанное незаметное облегчение для серии поражений (по образцу easeDecks из Glowtrail).
// Два шага: первый — после 2 поражений подряд, второй — после 4. npm run ease пишет их в JSON уровня (поле ease),
// npm run verify сверяет. Без Phaser.
//
// Обычный уровень: те же детали, переложенные так, что минимум ходов ниже — примерно 80 % и 65 % исходного
// (на втором шаге ещё и пустая полка, если полок меньше 8); раскладку ищем случайным перебором с решателем,
// она должна быть с безопасным началом. Лимит = новый минимум + прежний запас + EASE_MOVES.
// Обучающий уровень (keepLayout): раскладку не трогаем — +1 пустая полка без лимита, +EASE_MOVES ходов с лимитом;
// на втором шаге — ещё полка.

import { boxFair, hasBoxes } from './box';
import { initialState } from './game';
import { mulberry32 } from './generator';
import { validateLevel } from './level';
import { safetyReport } from './safety';
import { solve } from './solver';
import { CAPACITY, NARROW_CAPACITY, type EaseStep, type Level, type PieceCode } from './types';

export type { EaseStep };

/** После скольких поражений подряд включается шаг облегчения (первый, второй). */
export const EASE_AFTER = [2, 4];
/** Сколько ходов добавляет облегчение сверх запаса. */
export const EASE_MOVES = 3;
/** Целевой минимум ходов шага — доля исходного. */
export const EASE_TARGET = [0.8, 0.65];
const MAX_SHELVES = 8;
const TRIES = 400;
const MAX_STATES = 300_000;

export function minMovesOf(level: Level): number | null {
  const r = solve(initialState(level), { magnet: false, maxStates: MAX_STATES * 4 });
  return r.solvable ? r.minMoves : null;
}

/** Уровень, каким его видит игрок на шаге облегчения (step — 0 или 1). */
export function easedLevel(level: Level, step: number): Level {
  const e = level.ease?.[step];
  return e ? { ...level, shelves: e.shelves, moves: e.moves } : level;
}

/** Какой шаг облегчения при серии поражений streak; null — без облегчения. */
export function easeStepFor(streak: number): number | null {
  return streak >= EASE_AFTER[1] ? 1 : streak >= EASE_AFTER[0] ? 0 : null;
}

const withEmpty = (shelves: PieceCode[][], n: number) => [...shelves.map((s) => s.slice()), ...Array.from({ length: Math.max(0, Math.min(n, MAX_SHELVES - shelves.length)) }, () => [])];

function keepLayoutStep(level: Level, extraShelves: number, reserve: number | null): EaseStep | null {
  const shelves = withEmpty(level.shelves, extraShelves);
  const min = minMovesOf({ ...level, shelves });
  if (min === null) return null;
  return { shelves, moves: reserve === null ? null : min + reserve + EASE_MOVES, minMoves: min };
}

/** Перекладывает те же детали по n полкам, пустые — сверху (как у исходного уровня). */
function redeal(r: () => number, level: Level, n: number, empty: number): PieceCode[][] {
  const pieces = level.shelves.flat();
  const out: PieceCode[][] = Array.from({ length: n }, () => []);
  // Покрасочные камеры (этап 10.2) остаются пустыми: детали — только на обычные полки.
  const idx = out.map((_, i) => i).filter((i) => (level.paint?.[i] ?? -1) < 0);
  const usable = n - empty;
  const bag = pieces.slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  for (const p of bag) {
    // Узкая полка (этап 10.3) вмещает меньше.
    const free = idx.slice(0, usable).filter((i) => out[i].length < (level.narrow?.[i] ? NARROW_CAPACITY : CAPACITY));
    if (!free.length) return [];
    out[free[Math.floor(r() * free.length)]].push(p);
  }
  return out;
}

/**
 * Два шага облегчения. min — минимум ходов исходного уровня. Если перебор не нашёл подходящей раскладки,
 * шаг делается как у обучающего уровня (раскладка прежняя).
 */
export function easeSteps(level: Level, keepLayout: boolean): EaseStep[] {
  const min = minMovesOf(level);
  if (min === null) throw new Error(`уровень ${level.id} не решается`);
  const reserve = level.moves === null ? null : level.moves - min;
  const steps: EaseStep[] = [];
  for (let step = 0; step < 2; step++) {
    // Раскладка прежняя: без лимита — +1/+2 пустые полки, с лимитом — +ходы, на втором шаге ещё и полка.
    const fallback = () => keepLayoutStep(level, level.moves === null ? step + 1 : step, reserve)!;
    if (keepLayout) {
      steps.push(fallback());
      continue;
    }
    const n = Math.min(MAX_SHELVES, level.shelves.length + step);
    const empty = n - level.shelves.filter((s) => s.length > 0).length;
    const target = Math.max(2, Math.round(min * EASE_TARGET[step]));
    const ceiling = step === 0 ? min - 1 : Math.min(min - 1, steps[0].minMoves);
    const r = mulberry32(level.id * 1000 + step + 1);
    const found: { shelves: PieceCode[][]; min: number }[] = [];
    const seen = new Set<string>();
    for (let t = 0; t < TRIES && found.length < 12; t++) {
      const shelves = redeal(r, level, n, empty);
      if (!shelves.length) continue;
      const key = shelves.map((s) => s.join('')).sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const lv = { ...level, shelves };
      if (validateLevel(lv).length) continue;
      const res = solve(initialState(lv), { magnet: false, maxStates: MAX_STATES });
      if (!res.solvable || res.minMoves > ceiling || res.minMoves < 2) continue;
      found.push({ shelves, min: res.minMoves });
    }
    found.sort((a, b) => Math.abs(a.min - target) - Math.abs(b.min - target) || a.min - b.min);
    let chosen: EaseStep | null = null;
    for (const f of found) {
      const moves = reserve === null ? null : f.min + reserve + EASE_MOVES;
      const lv = { ...level, shelves: f.shelves, moves };
      // Покраска необратима (этап 10.2): у уровней с камерой безопасен первый ход, как у самих уровней 71–80.
      const depth = level.paint?.some((c) => c >= 0) ? 1 : 2;
      const s = safetyReport(lv, depth);
      if (s.safeMoves < depth || s.firstMoves < 4) continue;
      // Ящики: облегчённая раскладка тоже не должна требовать угадывания.
      if (hasBoxes(lv) && !boxFair(lv, { limit: moves ?? undefined }).ok) continue;
      chosen = { shelves: f.shelves, moves, minMoves: f.min };
      break;
    }
    steps.push(chosen ?? fallback());
  }
  // Второй шаг не может быть труднее первого (на плотных уровнях перекладка для него находится не всегда):
  // тогда — раскладка первого шага и ещё EASE_MOVES ходов.
  if (steps[1].minMoves > steps[0].minMoves) {
    steps[1] = { shelves: steps[0].shelves.map((s) => s.slice()), moves: steps[0].moves === null ? null : steps[0].moves + EASE_MOVES, minMoves: steps[0].minMoves };
  }
  return steps;
}

/** Ошибки шагов облегчения (для verify). Пустой список — всё в порядке. */
export function checkEase(level: Level, min: number): string[] {
  const err: string[] = [];
  const steps = level.ease;
  if (!steps || steps.length !== 2) return ['нет облегчения — запусти npm run ease'];
  const pieces = level.shelves.flat().sort().join('');
  steps.forEach((e, i) => {
    const tag = `облегчение ${i + 1}`;
    const lv = { ...level, shelves: e.shelves, moves: e.moves };
    if (e.shelves.flat().sort().join('') !== pieces) err.push(`${tag}: другие детали, чем у уровня`);
    if (e.shelves.length > MAX_SHELVES) err.push(`${tag}: полок больше ${MAX_SHELVES}`);
    for (const x of validateLevel({ ...lv, stars: level.stars })) err.push(`${tag}: ${x}`);
    if ((e.moves === null) !== (level.moves === null)) err.push(`${tag}: лимит ходов не как у уровня`);
    const m = minMovesOf(lv);
    if (m === null) err.push(`${tag}: не решается`);
    else {
      if (m !== e.minMoves) err.push(`${tag}: минимум ${m}, а в JSON ${e.minMoves} — запусти npm run ease`);
      if (m > min) err.push(`${tag}: минимум ${m} больше, чем у уровня (${min})`);
      if (e.moves !== null && m > e.moves) err.push(`${tag}: минимум ${m} больше лимита ${e.moves}`);
      if (hasBoxes(lv) && !boxFair(lv).ok) err.push(`${tag}: ящики — без угадывания не решить`);
    }
  });
  if (steps[1].minMoves > steps[0].minMoves) err.push('второй шаг облегчения труднее первого');
  return err;
}
