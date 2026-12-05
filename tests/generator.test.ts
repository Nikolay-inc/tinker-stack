import { describe, expect, it } from 'vitest';
import { analyzeLevel } from '../src/core/difficulty';
import { deal, generateOne, makePieces, mulberry32, type GenParams } from '../src/core/generator';
import { colorBalance, parseLevel, validateLevel } from '../src/core/level';
import { CAPACITY } from '../src/core/types';

const small: GenParams = {
  shelves: [5, 5],
  colors: [3, 3],
  positions: [2, 2],
  wheels: [0, 1],
  empty: [1, 1],
  free: [5, 6],
  reserve: [4, 4],
  minMoves: [3, 12],
  safe: 1,
  first: 3,
  magnet: true,
};

function firstCandidate(seed: number) {
  const r = mulberry32(seed);
  for (let i = 0; i < 200; i++) {
    const c = generateOne(r, small);
    if (typeof c !== 'string') return c;
  }
  throw new Error('нет кандидата');
}

describe('генератор кандидатов', () => {
  it('набор деталей сходится по количествам и занимает ровно отведённое место (±2)', () => {
    const r = mulberry32(7);
    for (let i = 0; i < 60; i++) {
      const set = makePieces(r, 5, 3, i % 3, 24);
      if (!set) continue;
      expect(set.pieces.length).toBeLessThanOrEqual(24);
      expect(set.pieces.length).toBeGreaterThanOrEqual(22);
      const shelves = deal(r, set.pieces, 7, 1)!;
      expect(shelves[6]).toEqual([]);
      for (const s of shelves) expect(s.length).toBeLessThanOrEqual(CAPACITY);
      const level = { id: 0, name: '', shelves, order: set.order, moves: null, stars: null, tutorial: null, magnet: true, intro: [] };
      // Ошибки бывают только «полка сливается на старте» — количества всегда сходятся.
      expect(validateLevel(level).filter((e) => !e.includes('сливается')), JSON.stringify(colorBalance(level))).toEqual([]);
    }
  });

  it('кандидат решается, укладывается в параметры, метрики совпадают с analyzeLevel', () => {
    const c = firstCandidate(3);
    const level = parseLevel(1, { name: '', ...c.level });
    expect(validateLevel(level)).toEqual([]);
    expect(c.metrics.minMoves).toBeGreaterThanOrEqual(3);
    expect(c.metrics.minMoves).toBeLessThanOrEqual(12);
    expect(c.level.moves).toBe(c.metrics.minMoves + 4);
    expect(c.metrics.safeMoves).toBeGreaterThanOrEqual(1);
    expect(c.metrics.firstMoves).toBeGreaterThanOrEqual(3);
    expect(c.metrics.paths).toBeGreaterThan(0);
    expect(analyzeLevel(level, { safeDepth: 1 })).toEqual(c.metrics);
  });

  it('один seed — одни и те же кандидаты', () => {
    expect(firstCandidate(11)).toEqual(firstCandidate(11));
  });
});
