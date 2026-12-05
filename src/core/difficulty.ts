// Метрики сложности уровня — их считают генератор (npm run gen), подбор (npm run pick), облегчение (npm run ease)
// и npm run verify. Без Phaser.

import { apply, initialState, meaningfulMoves } from './game';
import { safetyReport } from './safety';
import { countShortest, solve, winnableWithin } from './solver';
import type { Level } from './types';

export interface Metrics {
  /** Минимум ходов по решателю, без магнита. */
  minMoves: number;
  /** Минимум ходов с магнитом (магнит ходом не считается); у уровня без магнита — как без него. */
  magnetMin: number;
  /** Ширина решений: сколько разных кратчайших последовательностей ходов. */
  paths: number;
  /** Разных ходов на старте. */
  firstMoves: number;
  /** Из них — сколько не портят уровень (после хода ещё можно выиграть в лимит). */
  goodFirst: number;
  /** Безопасное начало: сколько первых ходов подряд нельзя проиграть, как ни ходи (проверено до safeDepth). */
  safeMoves: number;
  /** Перебрано состояний решателем. */
  states: number;
}

export interface AnalyzeOptions {
  /** До какой глубины проверять безопасное начало. */
  safeDepth?: number;
  /** Лимит ходов для проверки (по умолчанию — из уровня; null — без лимита). */
  moves?: number | null;
  maxStates?: number;
}

/** null — уровень не решается (или решатель упёрся в лимит перебора). */
export function analyzeLevel(level: Level, opts: AnalyzeOptions = {}): Metrics | null {
  const maxStates = opts.maxStates ?? 1_500_000;
  const start = initialState(level);
  const plain = solve(start, { magnet: false, maxStates });
  if (!plain.solvable) return null;
  const magnet = level.magnet ? solve(start, { magnet: true, maxStates }) : plain;
  const width = countShortest(start, maxStates);
  const moves = opts.moves === undefined ? level.moves : opts.moves;
  const lv: Level = { ...level, moves };
  // Общий кэш решённых положений: проверки соседних положений обрываются на уже известных.
  const known = new Map<string, number>();
  winnableWithin(start, Infinity, known, maxStates);
  const safety = safetyReport(lv, opts.safeDepth ?? 2, known);
  const first = meaningfulMoves(start);
  const rem = moves === null ? Infinity : moves - 1;
  const goodFirst = first.filter((a) => winnableWithin(apply(start, a)!.state, rem, known, maxStates)).length;
  return {
    minMoves: plain.minMoves,
    magnetMin: magnet.solvable ? magnet.minMoves : plain.minMoves,
    paths: width.capped ? -1 : width.paths,
    firstMoves: first.length,
    goodFirst,
    safeMoves: safety.safeMoves,
    states: plain.states,
  };
}

/** Короткая запись числа решений для таблиц: 7, 340, 12 тыс., 3 млн. */
export function fmtPaths(n: number): string {
  if (n < 0) return '?';
  if (n < 10_000) return String(n);
  if (n < 1e6) return `${Math.round(n / 1000)}k`;
  if (n < 1e9) return `${Math.round(n / 1e6)}M`;
  return `${Math.round(n / 1e9)}G`;
}
