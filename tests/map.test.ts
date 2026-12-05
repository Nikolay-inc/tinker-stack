import { describe, expect, it } from 'vitest';
import { carSpot, currentLevel, GAP, mapLayout, MARGIN_BOTTOM, MARGIN_TOP, nodeState, propBox, ROAD_CLEAR, roadX, sceneryPlan, STEP, SWAY, type Zone } from '../src/ui/mapLayout';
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

describe('трасса — декорации участков (sceneryPlan)', () => {
  const layout = mapLayout(90, [30, 60]);
  const zones: Zone[] = Array.from({ length: 90 }, (_, i) => (i < 30 ? 'garage' : i < 60 ? 'scrapyard' : 'factory'));
  const challenge = (n: number) => n % 10 === 0;
  const props = sceneryPlan(layout, zones, challenge);

  it('гараж у каждого 5-го уровня «Гаража»; у каждого участка свои предметы', () => {
    expect(props.filter((p) => p.kind === 'garage').map((p) => p.num)).toEqual([5, 10, 15, 20, 25, 30]);
    const kinds = (from: number, to: number) => new Set(props.filter((p) => p.num >= from && p.num <= to).map((p) => p.kind));
    expect([...kinds(1, 30)].sort()).toEqual(['garage', 'lamp', 'wall']);
    expect([...kinds(31, 60)].sort()).toEqual(['crane', 'fence', 'tyres']);
    expect([...kinds(61, 90)].sort()).toEqual(['floodlight', 'pipes', 'workshop']);
    // Фонари и прожекторы — почти у каждого уровня.
    expect(props.filter((p) => p.kind === 'lamp').length).toBeGreaterThanOrEqual(26);
    expect(props.filter((p) => p.kind === 'floodlight').length).toBeGreaterThanOrEqual(26);
  });

  it('ничто не наезжает на дорогу, машинку и друг на друга', () => {
    for (const p of props) {
      const b = propBox(p);
      for (let y = b.y0; y <= b.y1; y += 10) {
        const rx = roadX(layout, y);
        expect(Math.min(Math.abs(rx - b.x0), Math.abs(rx - b.x1)), `${p.kind} у ${p.num}`).toBeGreaterThanOrEqual(ROAD_CLEAR - 0.001);
        expect(rx > b.x0 && rx < b.x1, `${p.kind} у ${p.num} поперёк дороги`).toBe(false);
      }
      for (let n = 1; n <= 90; n++) {
        const c = carSpot(layout, n, challenge(n) ? 88 : 70).box;
        expect(c.x0 < b.x1 && b.x0 < c.x1 && c.y0 < b.y1 && b.y0 < c.y1, `${p.kind} у ${p.num} — машинка у ${n}`).toBe(false);
      }
    }
    for (let i = 0; i < props.length; i++)
      for (let j = i + 1; j < props.length; j++) {
        const a = propBox(props[i]);
        const b = propBox(props[j]);
        expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, `${props[i].kind}@${props[i].num} × ${props[j].kind}@${props[j].num}`).toBe(false);
      }
  });

  it('декорации не уходят за ворота между мирами', () => {
    for (const p of props) for (const g of layout.gates) expect(p.y - p.h > g + 120 || p.y < g - 160, `${p.kind} у ${p.num}`).toBe(true);
  });
});
