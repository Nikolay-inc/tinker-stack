import { describe, expect, it } from 'vitest';
import { apply, capOf, initialState, magnetCount, moveCount, unstashCount } from '../src/core/game';
import { parseLevel, validateLevel, type LevelJson } from '../src/core/level';
import { parsePiece } from '../src/core/pieces';
import { solve, stateKey } from '../src/core/solver';
import { remixLevel } from '../src/core/dailyLevel';
import { easeSteps } from '../src/core/ease';
import { NARROW_CAPACITY } from '../src/core/types';

const lv = (shelves: string[][], order: Record<string, number>, narrow: number[], extra: Partial<LevelJson> = {}) =>
  parseLevel(99, { name: 't', shelves, order, moves: null, magnet: true, narrow, ...extra });
const P = parsePiece;

describe('узкая полка (этап 10.3)', () => {
  it('вмещает две детали: группа переезжает частью, третья не встаёт', () => {
    const level = lv([['r1', 'r1', 'r1'], ['b1'], ['b1', 'b1', 'b1'], ['r1']], { r2: 1 }, [0, 1, 0, 0]);
    expect(validateLevel(level)).toEqual([]);
    const s = initialState(level);
    expect(capOf(s, 1)).toBe(NARROW_CAPACITY);
    expect(capOf(s, 0)).toBe(4);
    // На синюю гайку узкой полки — одна синяя из трёх.
    expect(moveCount(s, 2, 1)).toBe(1);
    const r = apply(s, { kind: 'move', from: 2, to: 1 })!;
    expect(r.state.shelves[1]).toBe(P('b1') + P('b1'));
    expect(moveCount(r.state, 2, 1)).toBe(0);
  });

  it('на узкой полке нет слияния; на обычной — сливаются', () => {
    const level = lv([['r1', 'r1'], ['r1'], ['b1', 'b1', 'b1', 'b1'].slice(0, 3), ['r1'], ['b1']], { r2: 1 }, [1, 0, 0, 0, 0]);
    const s = initialState(level);
    expect(moveCount(s, 1, 0)).toBe(0);
    const r = apply(apply(s, { kind: 'move', from: 1, to: 3 })!.state, { kind: 'move', from: 0, to: 3 })!;
    expect(r.fx.merge?.result).toBe(P('r2'));
    expect(r.state.need).toEqual([0]);
  });

  it('магнит и запасная полка не переполняют узкую полку', () => {
    const level = lv([['r1'], ['b1', 'r1'], ['r1'], ['b1', 'b1', 'b1'], []], { r2: 1 }, [1, 0, 0, 0, 0]);
    const s = initialState(level);
    expect(magnetCount(s, 0)).toBe(1);
    const t = { ...initialState(level, { boosters: { spare: 1 } }), spare: [P('b1').repeat(3)] };
    expect(unstashCount(t, 0, 0)).toBe(0);
    expect(unstashCount({ ...t, shelves: ['', ...t.shelves.slice(1)] }, 0, 0)).toBe(2);
  });

  it('проверка уровня: не больше двух деталей, не все полки узкие, узкая — не камера и не на замке', () => {
    expect(validateLevel(lv([['r1', 'r1', 'r1'], ['r1'], []], { r2: 1 }, [1, 0, 0])).some((e) => e.includes('больше 2'))).toBe(true);
    expect(validateLevel(lv([['r1', 'r1'], ['r1', 'r1'], []], { r2: 1 }, [1, 1, 1])).some((e) => e.includes('все полки узкие'))).toBe(true);
    expect(validateLevel(lv([['r1', 'r1', 'r1'], ['b1'], []], { r2: 1 }, [0, 0, 1], { paint: ['', '', 'r'] })).some((e) => e.includes('камерой'))).toBe(true);
  });

  it('решатель: узкая полка — свойство полки, уровень с ней решается', () => {
    const level = lv([['r1', 'r1'], ['b1', 'r1'], ['b1', 'b1', 'r1'], ['b1'], []], { r2: 1, b2: 1 }, [1, 0, 0, 0, 0]);
    expect(validateLevel(level)).toEqual([]);
    const s = initialState(level);
    const wide = initialState({ ...level, narrow: undefined });
    expect(stateKey(s)).not.toBe(stateKey(wide));
    const r = solve(s, { magnet: false });
    expect(r.solvable).toBe(true);
    let st = s;
    for (const a of r.path) {
      st = apply(st, a)!.state;
      st.shelves.forEach((sh, i) => expect(sh.length).toBeLessThanOrEqual(capOf(st, i)));
    }
    expect(st.need.every((n) => n === 0)).toBe(true);
  });

  it('заказ дня и облегчение: узкая полка едет со своей полкой, детали на ней не больше двух', () => {
    const level = lv([['r1', 'r1'], ['b1', 'r1'], ['b1', 'b1', 'r1'], ['b1'], []], { r2: 1, b2: 1 }, [1, 0, 0, 0, 0], { moves: 12, stars: { two: 3, three: 6 } });
    const m = remixLevel(level, 5);
    const k = m.narrow!.findIndex(Boolean);
    expect(m.narrow!.filter(Boolean)).toHaveLength(1);
    expect(m.shelves[k].length).toBe(2);
    expect(solve(initialState(m), { magnet: false }).minMoves).toBe(solve(initialState(level), { magnet: false }).minMoves);
    for (const e of easeSteps(level, false)) e.shelves.forEach((sh, i) => expect(sh.length).toBeLessThanOrEqual(level.narrow?.[i] ? NARROW_CAPACITY : 4));
  });
});
