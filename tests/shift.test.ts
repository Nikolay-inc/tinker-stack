import { describe, expect, it } from 'vitest';
import { remixLevel } from '../src/core/dailyLevel';
import { initialState } from '../src/core/game';
import { validateLevel } from '../src/core/level';
import { colorOf } from '../src/core/pieces';
import { addDays, closedCount, completeShift, daysLeft, defaultShift, mergeShift, normalizeShift, periodDays, periodStart, PERIOD_EPOCH } from '../src/core/shift';
import { solve } from '../src/core/solver';
import { LEVELS } from '../src/levels/index';

describe('смена из 14 заказов', () => {
  it('смена — две недели с понедельника', () => {
    expect(periodStart(PERIOD_EPOCH)).toBe(PERIOD_EPOCH);
    expect(periodStart(addDays(PERIOD_EPOCH, 13))).toBe(PERIOD_EPOCH);
    expect(periodStart(addDays(PERIOD_EPOCH, 14))).toBe(addDays(PERIOD_EPOCH, 14));
    expect(periodStart(addDays(PERIOD_EPOCH, -1))).toBe(addDays(PERIOD_EPOCH, -14));
    expect(periodDays(PERIOD_EPOCH)).toHaveLength(14);
    expect(daysLeft(PERIOD_EPOCH)).toBe(14);
    expect(daysLeft(addDays(PERIOD_EPOCH, 13))).toBe(1);
  });

  it('награды за 3, 6 и 14 дней — по разу за смену, дни не обязательно подряд', () => {
    let s = defaultShift();
    const got: number[] = [];
    for (let i = 0; i < 14; i++) {
      const r = completeShift(s, addDays(PERIOD_EPOCH, i))!;
      expect(r.count).toBe(i + 1);
      got.push(...r.milestones);
      s = r.state;
    }
    expect(got).toEqual([3, 6, 14]);
    // Тот же день дважды — без награды.
    expect(completeShift(s, addDays(PERIOD_EPOCH, 13))).toBeNull();
    // Новая смена: дни снова с нуля, награды снова доступны; с пропусками.
    const next = addDays(PERIOD_EPOCH, 14);
    expect(closedCount(s, next)).toBe(0);
    s = completeShift(s, next)!.state;
    s = completeShift(s, addDays(next, 4))!.state;
    expect(completeShift(s, addDays(next, 9))!.milestones).toEqual([3]);
  });

  it('нормализация и слияние устройств', () => {
    expect(normalizeShift({ done: ['2026-12-02', 'bad', '2026-12-01', '2026-12-02'], claims: { '2026-11-30': [3, 5, 3] }, pick: { day: '2026-12-02', levelId: 14 } })).toEqual({
      done: ['2026-12-01', '2026-12-02'],
      claims: { '2026-11-30': [3] },
      pick: { day: '2026-12-02', levelId: 14 },
    });
    expect(normalizeShift(null)).toEqual(defaultShift());
    const a = { done: ['2026-12-01'], claims: { '2026-11-30': [3] }, pick: { day: '2026-12-01', levelId: 12 } };
    const b = { done: ['2026-12-02'], claims: { '2026-11-30': [6] }, pick: { day: '2026-12-02', levelId: 15 } };
    expect(mergeShift(a, b)).toEqual({ done: ['2026-12-01', '2026-12-02'], claims: { '2026-11-30': [3, 6] }, pick: { day: '2026-12-02', levelId: 15 } });
  });
});

describe('заказ дня', () => {
  // Уровни разных механик: обычный, ржавчина, ящики, замок, очередь.
  const ids = [12, 23, 33, 43, 53].filter((id) => LEVELS.some((l) => l.id === id));

  it.each(ids)('уровень %i: перекрашен, решается за тот же минимум', (id) => {
    const src = LEVELS.find((l) => l.id === id)!;
    const day = remixLevel(src, 7);
    expect(validateLevel(day)).toEqual([]);
    const colors = (l: typeof src) => l.shelves.flat().map(colorOf).join('');
    expect(colors(day)).not.toBe(colors(src));
    expect(day.moves).toBe(src.moves);
    expect(day.stars).toEqual(src.stars);
    const a = solve(initialState(src));
    const b = solve(initialState(day));
    expect(b.solvable).toBe(true);
    expect(b.minMoves).toBe(a.minMoves);
  });

  it('одно зерно — один заказ', () => {
    const src = LEVELS.find((l) => l.id === 15)!;
    expect(remixLevel(src, 3)).toEqual(remixLevel(src, 3));
  });
});
