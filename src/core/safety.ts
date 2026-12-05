// Безопасность начала уровня: можно ли первыми ходами загнать себя в тупик или в проигрыш.
// Обучающие уровни должны прощать ошибки: случайные первые ходы не должны заканчивать игру.

import { apply, initialState, isDeadEnd, isWon, meaningfulMoves } from './game';
import { stateKey, winnableWithin } from './solver';
import type { Level, State } from './types';

export interface SafetyReport {
  /** Сколько разных осмысленных ходов есть на старте (вариативность). */
  firstMoves: number;
  /**
   * Сколько первых ходов подряд безопасны при любой игре: ни одна последовательность такой
   * длины не приводит в тупик или в положение, из которого уже не выиграть в лимит.
   * Равно depth, если в пределах проверки опасных положений нет («не меньше depth»).
   */
  safeMoves: number;
  /** Первая найденная опасная последовательность (для отладки уровня). */
  trap: { moves: number; deadEnd: boolean } | null;
}

/** Проверяет все последовательности до depth ходов (магнит не учитывается — им можно и спастись). */
export function safetyReport(level: Level, depth: number, known: Map<string, number> = new Map()): SafetyReport {
  const start = initialState(level);
  const firstMoves = meaningfulMoves(start).length;
  let frontier: State[] = [start];
  const seen = new Set([stateKey(start)]);
  for (let d = 1; d <= depth; d++) {
    const next: State[] = [];
    for (const s of frontier) {
      for (const a of meaningfulMoves(s)) {
        const st = apply(s, a)!.state;
        if (isWon(st)) continue;
        const key = stateKey(st);
        if (seen.has(key)) continue;
        seen.add(key);
        if (isDeadEnd(st)) return { firstMoves, safeMoves: d - 1, trap: { moves: d, deadEnd: true } };
        const rem = level.moves === null ? Infinity : level.moves - st.moves;
        if (!winnableWithin(st, rem, known)) {
          return { firstMoves, safeMoves: d - 1, trap: { moves: d, deadEnd: false } };
        }
        next.push(st);
      }
    }
    frontier = next;
  }
  return { firstMoves, safeMoves: depth, trap: null };
}
