import { describe, expect, it } from 'vitest';
import { apply, initialState, magnetCount, moveCount, topGroup } from '../src/core/game';
import { parseLevel, validateLevel } from '../src/core/level';
import { clean, isRusty, parsePiece, pieceName } from '../src/core/pieces';
import { hint, solve } from '../src/core/solver';

const lv = (shelves: string[][], order: Record<string, number>, magnet = false) => parseLevel(21, { name: '', shelves, order, moves: null, magnet });

describe('механика «Ржавчина»', () => {
  it('запись «r1!» ↔ ржавая деталь', () => {
    const p = parsePiece('r1!');
    expect(isRusty(p)).toBe(true);
    expect(clean(p)).toBe(parsePiece('r1'));
    expect(pieceName(p)).toBe('r1!');
  });

  it('ржавую деталь не взять; чистые над ней — можно; класть на ржавую такую же — можно', () => {
    const s = initialState(lv([['r1!'], ['b1', 'r1!', 'r1'], ['r1'], []], { r2: 1 }));
    expect(topGroup(s.shelves[0])).toBeNull();
    expect(moveCount(s, 0, 3)).toBe(0);
    expect(topGroup(s.shelves[1])).toEqual({ piece: parsePiece('r1'), count: 1 });
    expect(moveCount(s, 2, 0)).toBe(1);
  });

  it('ржавая деталь сливается наравне с чистыми — так её и «освобождают»', () => {
    const t = initialState(lv([['r1!', 'r1', 'r1'], ['b1', 'r1'], []], { r2: 1 }));
    const r = apply(t, { kind: 'move', from: 1, to: 0 })!;
    expect(r.fx.merge?.result).toBe(parsePiece('r2'));
    expect(r.fx.delivered?.orderIndex).toBe(0);
    expect(r.state.shelves[0]).toBe('');
  });

  it('магнит не тянет ржавые детали', () => {
    const s = initialState(lv([['g1'], ['g1!'], ['y1', 'g1'], []], { g2: 1 }, true));
    expect(magnetCount(s, 0)).toBe(1);
  });

  it('решатель и подсказка понимают ржавчину; валидатор считает ржавые детали как обычные', () => {
    const l = lv([['r1!', 'b1', 'b1'], ['b1', 'r1'], ['r1', 'b1'], ['r1'], []], { r2: 1, b2: 1 });
    expect(validateLevel(l)).toEqual([]);
    const plain = solve(initialState(l), { magnet: false });
    expect(plain.solvable).toBe(true);
    const noRust = solve(initialState(lv([['r1', 'b1', 'b1'], ['b1', 'r1'], ['r1', 'b1'], ['r1'], []], { r2: 1, b2: 1 })), { magnet: false });
    expect(plain.minMoves).toBeGreaterThanOrEqual(noRust.minMoves);
    const h = hint(initialState(l), null);
    expect(h.kind).toBe('action');
  });
});
