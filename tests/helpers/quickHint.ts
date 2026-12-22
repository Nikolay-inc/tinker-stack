import { meaningfulMoves } from '../../src/core/game';
import type { Hint } from '../../src/core/solver';
import type { State } from '../../src/core/types';

/** Подсказка без решателя: любой осмысленный ход. */
export function quickHint(s: State): Hint {
  const action = meaningfulMoves(s)[0];
  return action ? { kind: 'action', action, minMoves: 0 } : { kind: 'none' };
}
