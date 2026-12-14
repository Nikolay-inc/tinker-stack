import { describe, expect, it } from 'vitest';
import { checkEase, easedLevel, easeStepFor, easeSteps, EASE_MOVES, minMovesOf } from '../src/core/ease';
import { generateOne, mulberry32, type GenParams } from '../src/core/generator';
import { parseLevel } from '../src/core/level';
import { LEVELS } from '../src/levels/index';
import { misfit, missingMechanics, score } from '../src/levels/pickRules';
import { slotOf } from '../src/levels/curve';

const params: GenParams = {
  shelves: [7, 7],
  colors: [5, 5],
  positions: [2, 2],
  wheels: [0, 1],
  empty: [1, 1],
  free: [4, 6],
  reserve: [4, 4],
  minMoves: [8, 16],
  safe: 1,
  first: 4,
  magnet: true,
};
function candidate(seed: number) {
  const r = mulberry32(seed);
  for (let i = 0; i < 400; i++) {
    const c = generateOne(r, params);
    if (typeof c !== 'string') return c;
  }
  throw new Error('нет кандидата');
}

describe('облегчение при серии поражений (ease)', () => {
  it('шаг по серии: после 2 поражений — первый, после 4 — второй', () => {
    expect([0, 1, 2, 3, 4, 7].map(easeStepFor)).toEqual([null, null, 0, 0, 1, 1]);
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))('у уровня %i облегчение посчитано и верно (как в verify)', (_id, l) => {
    expect(checkEase(l, minMovesOf({ ...l, ease: undefined })!)).toEqual([]);
  }, 60_000);

  it('обучающий уровень: раскладка прежняя, без лимита +полка, с лимитом +ходы', () => {
    const one = LEVELS[0];
    expect(one.ease![0].shelves).toEqual([...one.shelves, []]);
    const five = LEVELS[4];
    expect(five.ease![0].shelves).toEqual(five.shelves);
    expect(five.ease![0].moves).toBe(five.moves! + EASE_MOVES);
    expect(easedLevel(five, 1).shelves).toHaveLength(five.shelves.length + 1);
  });

  it('обычный уровень: те же детали переложены, минимум ниже, второй шаг не труднее первого', () => {
    const c = candidate(5);
    const level = parseLevel(40, { name: '', ...c.level });
    const steps = easeSteps(level, false);
    expect(steps).toHaveLength(2);
    expect(steps[0].minMoves).toBeLessThan(c.metrics.minMoves);
    expect(steps[1].minMoves).toBeLessThanOrEqual(steps[0].minMoves);
    expect(checkEase({ ...level, ease: steps }, c.metrics.minMoves)).toEqual([]);
  }, 240_000);
});

describe('подбор под план (pickRules)', () => {
  it('все механики плана реализованы', () => {
    expect(missingMechanics(slotOf(21)!)).toEqual([]);
    expect(missingMechanics(slotOf(31)!)).toEqual([]);
    expect(missingMechanics(slotOf(41)!)).toEqual([]);
    expect(missingMechanics(slotOf(51)!)).toEqual([]);
    expect(missingMechanics(slotOf(61)!)).toEqual([]);
    expect(missingMechanics(slotOf(71)!)).toEqual([]);
    expect(missingMechanics(slotOf(81)!)).toEqual([]);
    expect(missingMechanics(slotOf(90)!)).toEqual([]);
    expect(missingMechanics(slotOf(15)!)).toEqual([]);
  });

  it('кандидат не подходит месту по полкам и позициям; скачок сложности отсекается', () => {
    const c = candidate(5);
    expect(misfit(slotOf(14)!, c, null)).toBe('полки');
    const fake = { ...c, level: { ...c.level, shelves: [...c.level.shelves, []], order: { ...c.level.order, p3: 1 } } };
    expect(misfit(slotOf(12)!, fake, null)).not.toBeNull();
    const ok = { ...c, level: { ...c.level, moves: c.metrics.minMoves + 4 }, metrics: { ...c.metrics, safeMoves: 2 } };
    // 7 полок, 5 цветов, 2 позиции — подходит передышке 18 (позиции 2–3, запас 4), если нет скачка.
    expect(misfit(slotOf(18)!, ok, c.metrics.minMoves)).toBeNull();
    expect(misfit(slotOf(18)!, ok, c.metrics.minMoves - 3)).toBe('скачок сложности');
  });

  it('оценка: ближе к цели плана — лучше', () => {
    const c = candidate(5);
    const slot = { ...slotOf(15)!, target: c.metrics.minMoves };
    expect(score(slot, c)).toBeLessThan(score({ ...slot, target: c.metrics.minMoves + 4 }, c));
  });
});
