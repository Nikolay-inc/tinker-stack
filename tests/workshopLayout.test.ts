import { describe, expect, it } from 'vitest';
import { DECOR_SLOTS, ROADS_PER_DISTRICT } from '../src/core/workshopData';
import { artRect, badgeRect, carBadgeRect, carRect, CAR_PAD, lampRect, MAP_H, MAP_W, overlap, ROAD_LAMPS, ROAD_SIGNS, ROADS, signRect, SLOTS, slotRect, SPOTS, type Rect } from '../src/ui/workshopLayout';

const inside = (r: Rect) => r.x0 >= 0 && r.x1 <= MAP_W && r.y0 >= 0 && r.y1 <= MAP_H;

describe('раскладка района мастерской', () => {
  const arts = SPOTS.map(artRect);
  const badges = SPOTS.map(badgeRect);
  const slots = SLOTS.map(slotRect);
  const solid = [...arts, ...badges, carRect()];

  it('10 построек, 4 дороги, 24 слота — всё внутри карты', () => {
    expect(SPOTS).toHaveLength(10);
    expect(ROADS).toHaveLength(ROADS_PER_DISTRICT);
    expect(SLOTS).toHaveLength(DECOR_SLOTS);
    for (const r of [...arts, ...badges, ...slots, ...ROADS, carRect(), ...ROAD_SIGNS.map(signRect)]) expect(inside(r)).toBe(true);
  });

  it('постройки, бирки и машина не наезжают друг на друга', () => {
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) expect(overlap(solid[i], solid[j]), `${i} × ${j}`).toBe(false);
  });

  it('дороги и площадка машины не проходят под постройками и бирками', () => {
    for (const r of [...ROADS, CAR_PAD]) for (const s of [...arts, ...badges]) expect(overlap(r, s)).toBe(false);
  });

  it('слоты украшений и таблички дорог — на свободном месте', () => {
    const signs = ROAD_SIGNS.map(signRect);
    for (const [i, s] of slots.entries()) {
      for (const o of solid) expect(overlap(s, o), `слот ${i}`).toBe(false);
      for (let j = i + 1; j < slots.length; j++) expect(overlap(s, slots[j]), `слоты ${i} × ${j}`).toBe(false);
      for (const g of signs) expect(overlap(s, g), `слот ${i} и табличка`).toBe(false);
    }
    for (const [i, g] of signs.entries()) {
      for (const o of solid) expect(overlap(g, o)).toBe(false);
      // Табличка стоит на своей дороге.
      expect(overlap(g, ROADS[i])).toBe(true);
    }
  });

  it('фонари дорог — на своей дороге, не на постройках, бирках, слотах и машине', () => {
    for (const [i, list] of ROAD_LAMPS.entries()) {
      for (const p of list) {
        const r = lampRect(p);
        expect(inside(r)).toBe(true);
        expect(p.x >= ROADS[i].x0 && p.x <= ROADS[i].x1).toBe(true);
        for (const o of [...solid, ...slots]) expect(overlap(r, o), `фонарь ${i} ${p.x}`).toBe(false);
      }
    }
  });

  it('бирка «Собрать!» машины — во дворе, не на постройках, бирках, слотах, табличках и фонарях', () => {
    const r = carBadgeRect();
    expect(inside(r)).toBe(true);
    const lamps = ROAD_LAMPS.flat().map(lampRect);
    for (const o of [...solid, ...slots, ...ROAD_SIGNS.map(signRect), ...lamps]) expect(overlap(r, o)).toBe(false);
  });
});
