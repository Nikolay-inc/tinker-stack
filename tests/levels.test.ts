import { describe, expect, it } from 'vitest';
import { initialState, starThresholds } from '../src/core/game';
import { colorBalance, parseLevel, validateLevel, type LevelJson } from '../src/core/level';
import { colorOf, rankOf } from '../src/core/pieces';
import { solve } from '../src/core/solver';
import { LEVELS } from '../src/levels/index';

const level = (json: Partial<LevelJson>) =>
  parseLevel(1, { name: 't', moves: null, shelves: [['r1', 'r1'], ['r1', 'r1'], []], order: { r2: 1 }, ...json });

describe('валидатор: количества должны сходиться', () => {
  it('корректный уровень проходит', () => {
    expect(validateLevel(level({}))).toEqual([]);
  });

  it('круги не делятся на 4', () => {
    expect(validateLevel(level({ shelves: [['r1', 'r1', 'r1'], [], []] })).join()).toMatch(/не делится на 4/);
  });

  it('помеха тоже должна сливаться без остатка', () => {
    expect(validateLevel(level({ shelves: [['r1', 'r1'], ['r1', 'r1'], ['b1', 'b1'], []] })).join()).toMatch(/цвет b/);
  });

  it('лишние детали цвета из заказа', () => {
    const err = validateLevel(level({ shelves: [['r1', 'r1', 'r1', 'b1'], ['r1', 'r1', 'r1'], ['r1', 'r1'], []] }));
    expect(err.join()).toMatch(/цвет r/);
  });

  it('звезда собирается ровно: 3 квадрата + 4 круга', () => {
    const ok = level({ shelves: [['r2', 'r2', 'r2'], ['r1', 'r1'], ['r1', 'r1'], []], order: { r3: 1 } });
    expect(validateLevel(ok)).toEqual([]);
    const bad = level({ shelves: [['r2', 'r2'], ['r1', 'r1'], ['r1', 'r1'], []], order: { r3: 1 } });
    expect(validateLevel(bad).join()).toMatch(/квадратов 3/);
  });

  it('квадрат из заказа нельзя положить на старте — он должен получиться слиянием', () => {
    expect(validateLevel(level({ shelves: [['r2'], [], []], order: { r2: 1 } })).join()).toMatch(/из кругов собирается 0/);
  });

  it('стартовая полка не должна сливаться сразу', () => {
    expect(validateLevel(level({ shelves: [['r1', 'r1', 'r1', 'r1'], [], []] })).join()).toMatch(/сливается сразу/);
  });

  it('уровень с лимитом требует пороги звёзд', () => {
    expect(validateLevel(level({ moves: 10 })).join()).toMatch(/порогов звёзд/);
  });
});

/** Обучающие уровни 1–10. */
const TUT = LEVELS.slice(0, 10);

describe('уровни 1–10 (план обучения)', () => {
  it('10 обучающих уровней; все уровни игры проходят валидатор', () => {
    expect(TUT).toHaveLength(10);
    for (const l of LEVELS) expect(validateLevel(l), `уровень ${l.id}`).toEqual([]);
  });

  it('1–4 без лимита, 5–8 — минимум + 5–6, 9–10 — минимум + 4; пороги звёзд по формуле', () => {
    for (const l of TUT) {
      const r = solve(initialState(l), { magnet: false });
      expect(r.solvable, `уровень ${l.id}`).toBe(true);
      if (l.id <= 4) {
        expect(l.moves, `уровень ${l.id}`).toBeNull();
        continue;
      }
      const reserve = l.moves! - r.minMoves;
      if (l.id <= 8) expect([5, 6], `уровень ${l.id}`).toContain(reserve);
      else expect(reserve, `уровень ${l.id}`).toBe(4);
      expect(l.stars).toEqual(starThresholds(reserve));
    }
  });

  it('уровень 1: 3–4 полки, 2 цвета, только слияние 1→2, заказ из 1 детали, рука', () => {
    const l = TUT[0];
    expect(l.shelves.length).toBeGreaterThanOrEqual(3);
    expect(l.shelves.length).toBeLessThanOrEqual(4);
    expect(colorBalance(l)).toHaveLength(2);
    expect(l.shelves.flat().every((p) => rankOf(p) === 1)).toBe(true);
    expect(l.order).toEqual([{ piece: l.order[0].piece, count: 1 }]);
    expect(rankOf(l.order[0].piece)).toBe(2);
    expect(l.tutorial).toBe('moves');
  });

  it('2–3: заказ из 2 позиций и третий цвет; 4: первая звезда', () => {
    for (const l of TUT.slice(1, 3)) {
      expect(l.order).toHaveLength(2);
      expect(new Set(l.shelves.flat().map(colorOf)).size).toBe(3);
    }
    expect(TUT.slice(0, 3).some((l) => l.order.some((o) => rankOf(o.piece) === 3))).toBe(false);
    expect(TUT[3].order.some((o) => rankOf(o.piece) === 3)).toBe(true);
  });

  it('магнит открывается на 6-м и учится рукой; 9–10 — 5 цветов и 7 полок', () => {
    TUT.forEach((l) => expect(l.magnet, `уровень ${l.id}`).toBe(l.id >= 6));
    expect(TUT[5].tutorial).toBe('magnet');
    for (const l of TUT.slice(8)) {
      expect(l.shelves).toHaveLength(7);
      expect(new Set(l.shelves.flat().map(colorOf)).size).toBe(5);
    }
  });

  it('минимум ходов растёт плавно, без скачков больше 2', () => {
    let prev = 0;
    for (const l of TUT) {
      const min = solve(initialState(l), { magnet: false }).minMoves;
      if (prev) expect(min - prev, `уровень ${l.id}`).toBeLessThanOrEqual(2);
      prev = min;
    }
  });

  it('облегчение «+1 полка» не ломает уровни без лимита', () => {
    for (const l of TUT.filter((x) => x.moves === null)) {
      expect(solve(initialState(l, { extraShelves: 1 }), { magnet: false }).solvable).toBe(true);
    }
  });
});
