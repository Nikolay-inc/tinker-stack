import { describe, expect, it } from 'vitest';
import { apply, initialState, isDeadEnd, isWon, keyTargets, spareActions, unstashCount } from '../src/core/game';
import { parseLevel, type LevelJson } from '../src/core/level';
import { parsePiece } from '../src/core/pieces';
import { hint, solve } from '../src/core/solver';

const lv = (json: Partial<LevelJson> & Pick<LevelJson, 'shelves' | 'order'>) => parseLevel(1, { name: 't', moves: null, magnet: true, ...json });
const P = (s: string) => s.split(' ').map(parsePiece).join('');

describe('магнит: заряды', () => {
  it('по умолчанию 1 заряд, прокачка даёт 2 и 3; без магнита на уровне — 0', () => {
    const L = lv({ shelves: [['r1']], order: { r2: 1 } });
    expect(initialState(L).magnets).toBe(1);
    expect(initialState(L, { boosters: { magnets: 3 } }).magnets).toBe(3);
    expect(initialState({ ...L, magnet: false }, { boosters: { magnets: 3 } }).magnets).toBe(0);
  });

  it('каждый заряд тратится отдельно', () => {
    const L = lv({ shelves: [['r1'], ['r1'], ['b1'], ['b1'], ['g1', 'r1', 'b1']], order: { r2: 1, b2: 1 } });
    const s = initialState(L, { boosters: { magnets: 2 } });
    const a = apply(s, { kind: 'magnet', shelf: 0 })!.state;
    expect(a.magnets).toBe(1);
    const b = apply(a, { kind: 'magnet', shelf: 2 })!.state;
    expect(b.magnets).toBe(0);
    expect(apply(b, { kind: 'magnet', shelf: 2 })).toBeNull();
  });
});

describe('запасная полка', () => {
  const L = lv({ shelves: [['b1', 'r1', 'r1']], order: { r2: 1 } });

  it('отложить группу — ход, место занято одной группой; вернуть — тоже ход, сколько влезет', () => {
    const s = initialState(L, { boosters: { spare: 2 } });
    expect(s.spare).toEqual(['', '']);
    const r = apply(s, { kind: 'stash', from: 0, slot: 0 })!;
    expect(r.state.shelves[0]).toBe(P('b1'));
    expect(r.state.spare[0]).toBe(P('r1 r1'));
    expect(r.state.moves).toBe(1);
    expect(r.fx.spare).toMatchObject({ dir: 'in', slot: 0, count: 2 });
    // Вернуть можно только на пустую полку или на такую же деталь.
    expect(unstashCount(r.state, 0, 0)).toBe(0);
    const back = apply({ ...r.state, shelves: [P('r1 r1 r1')] }, { kind: 'unstash', slot: 0, to: 0 })!;
    expect(back.state.spare[0]).toBe(P('r1'));
    expect(back.fx.merge?.result).toBe(parsePiece('r2'));
    expect(back.state.moves).toBe(2);
  });

  it('в занятое место не отложить; пустые места равноценны — решатель кладёт в первое', () => {
    const s = initialState(L, { boosters: { spare: 2 } });
    const a = apply(s, { kind: 'stash', from: 0, slot: 0 })!.state;
    expect(apply(a, { kind: 'stash', from: 0, slot: 0 })).toBeNull();
    expect(spareActions(s).every((x) => x.kind === 'stash' && x.slot === 0)).toBe(true);
  });

  it('плотный уровень без свободной полки решается только с запасной полкой', () => {
    const D = lv({ shelves: [['b1', 'r1', 'r1', 'b1'], ['r1', 'b1', 'b1', 'r1']], order: { r2: 1, b2: 1 } });
    expect(isDeadEnd(initialState(D))).toBe(true);
    expect(solve(initialState(D)).solvable).toBe(false);
    const s = initialState(D, { boosters: { spare: 1 } });
    expect(isDeadEnd(s)).toBe(false);
    const r = solve(s);
    expect(r.solvable).toBe(true);
    expect(r.path.some((a) => a.kind === 'stash')).toBe(true);
    // Подсказка тоже о ней знает.
    const h = hint(s, null);
    expect(h.kind).toBe('action');
    let cur = s;
    for (const a of r.path) cur = apply(cur, a)!.state;
    expect(isWon(cur)).toBe(true);
  });
});

describe('ключ', () => {
  const R = lv({ shelves: [['b1', 'b1', 'b1', 'r1!'], ['r1', 'r1', 'r1']], order: { r2: 1 }, magnet: false });

  it('снимает ржавчину с верхней ржавой детали, не тратит ход', () => {
    const s = initialState(R, { boosters: { keys: 2 } });
    expect(keyTargets(s)).toEqual([0]);
    const r = apply(s, { kind: 'key', shelf: 0 })!;
    expect(r.state.shelves[0]).toBe(P('b1 b1 b1 r1'));
    expect(r.state.keys).toBe(1);
    expect(r.state.moves).toBe(0);
    expect(r.fx.unrust).toEqual({ shelf: 0, index: 3 });
    expect(keyTargets(r.state)).toEqual([]);
  });

  it('без ключа — тупик, с ключом решается за 1 ход; подсказка начинает с ключа', () => {
    expect(isDeadEnd(initialState(R))).toBe(true);
    const s = initialState(R, { boosters: { keys: 1 } });
    const r = solve(s);
    expect(r.solvable).toBe(true);
    expect(r.minMoves).toBe(1);
    const h = hint(s, null);
    expect(h.kind === 'action' && h.action.kind).toBe('key');
  });

  it('подсказка не тратит бустеры, если можно без них', () => {
    const E = lv({ shelves: [['r1', 'r1', 'r1'], ['r1!'], []], order: { r2: 1 } });
    const s = initialState(E, { boosters: { keys: 2, spare: 1, magnets: 3 } });
    const h = hint(s, null);
    expect(h.kind === 'action' && h.action.kind).toBe('move');
  });
});
