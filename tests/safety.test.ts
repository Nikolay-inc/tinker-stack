import { describe, expect, it } from 'vitest';
import { parseLevel } from '../src/core/level';
import { safetyReport } from '../src/core/safety';
import { LEVELS } from '../src/levels/index';
import { slotOf } from '../src/levels/curve';

describe('безопасность начала уровня', () => {
  it('ловит ловушку: старая раскладка уровня 2 — тупик за один ход из трёх возможных', () => {
    const old = parseLevel(2, {
      name: 'старый 2',
      moves: null,
      order: { r2: 1, b2: 1 },
      shelves: [['b1', 'b1', 'r1', 'r1'], ['y1', 'b1', 'b1', 'y1'], ['r1', 'r1', 'y1', 'y1'], []],
    });
    const r = safetyReport(old, 3);
    expect(r.firstMoves).toBe(3);
    expect(r.safeMoves).toBe(0);
    expect(r.trap).toEqual({ moves: 1, deadEnd: true });
  });

  it('учитывает лимит: ход, после которого не уложиться, — тоже ловушка', () => {
    const tight = parseLevel(1, {
      name: 't',
      moves: 2,
      stars: { two: 0, three: 0 },
      order: { r2: 1 },
      shelves: [['r1', 'r1'], ['b1', 'b1', 'r1'], ['b1', 'b1', 'r1'], []],
    });
    const r = safetyReport(tight, 2);
    expect(r.trap?.deadEnd).toBe(false);
  });

  it('безопасное начало по плану (1–5: 3 хода, 6–10 и лёгкие: 2, остальные: 1); на старте не меньше 4 ходов', () => {
    for (const level of LEVELS) {
      const need = slotOf(level.id)!.safe;
      const r = safetyReport(level, need);
      expect(r.safeMoves, `уровень ${level.id}`).toBe(need);
      expect(r.firstMoves, `уровень ${level.id}`).toBeGreaterThanOrEqual(4);
    }
    // Перебор по всем уровням: с каждым миром дольше (то же проверяет verify).
  }, 240_000);
});
