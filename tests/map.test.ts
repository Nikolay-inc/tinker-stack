import { describe, expect, it } from 'vitest';
import { currentLevel, GAP, mapLayout, MARGIN_BOTTOM, MARGIN_TOP, nodeState, STEP, SWAY } from '../src/ui/mapLayout';
import { W } from '../src/ui/theme';

describe('трасса — раскладка кружков (mapLayout)', () => {
  it('снизу вверх с шагом STEP, между мирами — промежуток GAP; та же раскладка при каждом вызове', () => {
    const a = mapLayout(90, [30, 60]);
    expect(a).toEqual(mapLayout(90, [30, 60]));
    expect(a.pos[0].y).toBe(a.height - MARGIN_BOTTOM);
    expect(a.pos[89].y).toBe(MARGIN_TOP);
    expect(a.pos[1].y - a.pos[0].y).toBe(-STEP);
    expect(a.pos[30].y - a.pos[29].y).toBe(-STEP - GAP);
    expect(a.pos[60].y - a.pos[59].y).toBe(-STEP - GAP);
  });

  it('дорога петляет в пределах экрана, соседние кружки не наезжают друг на друга', () => {
    const a = mapLayout(90, [30, 60]);
    for (const p of a.pos) {
      expect(p.x).toBeGreaterThanOrEqual(W / 2 - SWAY);
      expect(p.x).toBeLessThanOrEqual(W / 2 + SWAY);
    }
    for (let i = 1; i < a.pos.length; i++) expect(Math.hypot(a.pos[i].x - a.pos[i - 1].x, a.pos[i].y - a.pos[i - 1].y)).toBeGreaterThanOrEqual(STEP);
  });

  it('ворота — посередине промежутка между последним уровнем мира и первым следующего', () => {
    const a = mapLayout(90, [30, 60]);
    expect(a.gates).toHaveLength(2);
    expect(a.gates[0]).toBeCloseTo((a.pos[29].y + a.pos[30].y) / 2);
    expect(a.gates[1]).toBeCloseTo((a.pos[59].y + a.pos[60].y) / 2);
    expect(mapLayout(10).gates).toEqual([]);
  });
});

describe('трасса — состояние кружков и текущий уровень', () => {
  const p = { unlocked: 4, stars: { 1: 3, 2: 1 }, skipped: { 3: true } };
  it('пройден, пропущен, открыт, закрыт, скоро', () => {
    expect(nodeState(1, true, p)).toBe('passed');
    expect(nodeState(3, true, p)).toBe('skipped');
    expect(nodeState(4, true, p)).toBe('open');
    expect(nodeState(5, true, p)).toBe('locked');
    expect(nodeState(11, false, p)).toBe('soon');
  });
  it('текущий — первый открытый непройденный; всё пройдено — последний открытый', () => {
    const levels = Array.from({ length: 10 }, (_, i) => i + 1);
    expect(currentLevel(levels, p)).toBe(4);
    expect(currentLevel(levels, { unlocked: 1, stars: {}, skipped: {} })).toBe(1);
    expect(currentLevel(levels, { unlocked: 10, stars: Object.fromEntries(levels.map((n) => [n, 3])), skipped: {} })).toBe(10);
  });
});
