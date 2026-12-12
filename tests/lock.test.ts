import { describe, expect, it } from 'vitest';
import { apply, canStash, initialState, isDeadEnd, isLocked, keyTargets, legalMoves, magnetCount, moveCount } from '../src/core/game';
import { parseLevel, validateLevel, type LevelJson } from '../src/core/level';
import { solve, stateKey } from '../src/core/solver';
import { noveltyOf } from '../src/teach';

const lv = (json: Partial<LevelJson> & Pick<LevelJson, 'shelves' | 'order'>) => parseLevel(1, { name: 't', moves: null, magnet: false, ...json });

// Полка 3 на замке на 1 колесо: сначала собрать жёлтое колесо, потом красное (одна красная шестерёнка — за замком).
const SH = [['y2', 'y2', 'y2'], ['r2', 'y2'], ['r2', 'r2'], ['r2'], []];
const L = lv({ shelves: SH, order: { y3: 1, r3: 1 }, locks: [0, 0, 0, 1, 0] });
const OPEN = lv({ shelves: SH, order: { y3: 1, r3: 1 } });

describe('замок на полке: данные', () => {
  it('замки читаются из JSON, нулевые не сохраняются', () => {
    expect(L.locks).toEqual([0, 0, 0, 1, 0]);
    expect(lv({ shelves: [['r1', 'r1', 'r1', 'r1']], order: {}, locks: [0] }).locks).toBeUndefined();
    expect(validateLevel(L)).toEqual([]);
  });

  it('замок не больше колёс, которые можно собрать, и не на всех полках', () => {
    expect(validateLevel(lv({ shelves: SH, order: { y3: 1, r3: 1 }, locks: [0, 0, 0, 3, 0] })).some((e) => e.includes('замок на 3'))).toBe(true);
    expect(validateLevel(lv({ shelves: [['y2', 'y2', 'y2', 'y2']], order: { y3: 1 }, locks: [1] })).some((e) => e.includes('все полки'))).toBe(true);
  });

  it('новинка «lock» — на первом уровне с замком', () => {
    expect(noveltyOf(L, [OPEN])).toContain('lock');
    expect(noveltyOf(L, [OPEN, L])).not.toContain('lock');
  });
});

describe('замок на полке: правила', () => {
  it('с закрытой полки не взять, на неё не положить, в запас и магнитом — тоже нельзя', () => {
    const s = { ...initialState(L), magnets: 1, spare: [''] };
    expect(isLocked(s, 3)).toBe(true);
    for (let i = 0; i < 5; i++) {
      expect(moveCount(s, 3, i)).toBe(0);
      expect(moveCount(s, i, 3)).toBe(0);
    }
    expect(canStash(s, 3, 0)).toBe(false);
    // Магнит на полку 2 (r2 r2) не тянет красную шестерёнку с закрытой полки.
    expect(magnetCount(s, 2)).toBe(0);
    expect(legalMoves(s).some((a) => a.kind === 'move' && (a.from === 3 || a.to === 3))).toBe(false);
  });

  it('собранное колесо открывает замок', () => {
    const r = apply(initialState(L), { kind: 'move', from: 1, to: 0 })!;
    expect(r.fx.locks).toEqual({ shelves: [3], opened: [3] });
    expect(isLocked(r.state, 3)).toBe(false);
    expect(moveCount(r.state, 3, 2)).toBe(1);
  });

  it('замок на 2 колеса после первого колеса ещё закрыт', () => {
    // Два колеса в заказе — замок на 2 допустим.
    const M = lv({ shelves: SH, order: { y3: 1, r3: 1 }, locks: [0, 0, 0, 2, 0] });
    const r = apply(initialState(M), { kind: 'move', from: 1, to: 0 })!;
    expect(r.fx.locks).toEqual({ shelves: [3], opened: [] });
    expect(r.state.locks[3]).toBe(1);
  });

  it('ключ открывает замок сразу и ходом не считается', () => {
    const s = { ...initialState(L), keys: 1 };
    expect(keyTargets(s)).toEqual([3]);
    const r = apply(s, { kind: 'key', shelf: 3 })!;
    expect(r.fx.unrust).toEqual({ shelf: 3, index: -1, kind: 'lock' });
    expect(isLocked(r.state, 3)).toBe(false);
    expect(r.state.keys).toBe(0);
    expect(r.state.moves).toBe(0);
  });

  it('тупик, если без закрытой полки ходить некуда', () => {
    const D = lv({ shelves: [['y2', 'y2', 'y2', 'r2'], ['r2', 'r2', 'r2', 'y2'], []], order: { y3: 1, r3: 1 }, locks: [0, 0, 1] });
    expect(isDeadEnd(initialState(D))).toBe(true);
  });
});

describe('замок на полке: решатель', () => {
  it('решатель знает про замок: сначала колесо, потом полка', () => {
    const r = solve(initialState(L), { magnet: false });
    expect(r.solvable).toBe(true);
    expect(r.minMoves).toBe(3);
    expect(r.path[0]).toEqual({ kind: 'move', from: 1, to: 0 });
  });

  it('одинаковые полки с замком и без — разные положения', () => {
    const open = initialState({ ...L, locks: undefined });
    expect(stateKey(initialState(L))).not.toBe(stateKey(open));
  });
});
