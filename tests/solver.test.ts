import { describe, expect, it } from 'vitest';
import { apply, initialState, isWon } from '../src/core/game';
import { parseLevel } from '../src/core/level';
import { hint, solvableFrom, solve, stateKey } from '../src/core/solver';
import { LEVELS } from '../src/levels/index';

describe('решатель', () => {
  it('уровень 1 решается за 2 хода, путь ведёт к победе', () => {
    const start = initialState(LEVELS[0]);
    const r = solve(start, { magnet: false });
    expect(r.solvable).toBe(true);
    expect(r.minMoves).toBe(2);
    let s = start;
    for (const a of r.path) s = apply(s, a)!.state;
    expect(isWon(s)).toBe(true);
  });

  it('перестановка полок — одно и то же состояние', () => {
    const a = initialState(parseLevel(1, { name: 't', shelves: [['r1'], ['b1'], []], order: { r2: 1 }, moves: null }));
    const b = { ...a, shelves: [a.shelves[2], a.shelves[0], a.shelves[1]] };
    expect(stateKey(a)).toBe(stateKey(b));
  });

  it('магнит ходом не считается и сокращает решение', () => {
    const level = LEVELS[5];
    const plain = solve(initialState(level), { magnet: false });
    const magnet = solve(initialState(level), { magnet: true });
    expect(magnet.minMoves).toBeLessThan(plain.minMoves);
    let s = initialState(level);
    for (const a of magnet.path) s = apply(s, a)!.state;
    expect(isWon(s)).toBe(true);
    expect(s.moves).toBe(magnet.minMoves);
  });

  it('maxMoves отсекает слишком длинные решения', () => {
    const start = initialState(LEVELS[4]);
    const min = solve(start, { magnet: false }).minMoves;
    expect(solve(start, { magnet: false, maxMoves: min }).solvable).toBe(true);
    expect(solve(start, { magnet: false, maxMoves: min - 1 }).solvable).toBe(false);
  });
});

describe('подсказка', () => {
  it('следующий ход по решателю, без траты магнита, если без него успеть', () => {
    const level = LEVELS[5];
    const s = initialState(level);
    const h = hint(s, level.moves);
    expect(h.kind).toBe('action');
    if (h.kind === 'action') expect(h.action.kind).toBe('move');
  });

  it('предлагает магнит, если без него не успеть', () => {
    const level = LEVELS[5];
    const s = initialState(level);
    const withMagnet = solve(s, { magnet: true }).minMoves;
    const h = hint(s, withMagnet);
    expect(h.kind).toBe('action');
    if (h.kind === 'action') expect(h.action.kind).toBe('magnet');
  });

  it('из проигранного положения — нет хода', () => {
    const s = { ...initialState(LEVELS[4]), moves: 12 };
    expect(hint(s, 1).kind).toBe('none');
    expect(solvableFrom(s, 1)).toBe(false);
    expect(solvableFrom(initialState(LEVELS[4]), LEVELS[4].moves)).toBe(true);
  });

  // По тесту на уровень: один длинный синхронный тест не даёт воркеру vitest ответить (таймаут RPC).
  it.each(LEVELS.map((l) => [l.id, l] as const))('по подсказкам проходится уровень %i в лимит', (_id, level) => {
    {
      let s = initialState(level);
      for (let guard = 0; guard < 60 && !isWon(s); guard++) {
        const h = hint(s, level.moves === null ? null : level.moves - s.moves);
        expect(h.kind, `уровень ${level.id}`).toBe('action');
        if (h.kind !== 'action') break;
        s = apply(s, h.action)!.state;
      }
      expect(isWon(s), `уровень ${level.id}`).toBe(true);
      if (level.moves !== null) expect(s.moves).toBeLessThanOrEqual(level.moves);
    }
  }, 60_000);
});
