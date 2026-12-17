import { describe, expect, it } from 'vitest';
import { DECOR_SLOTS, ROADS_PER_DISTRICT } from '../src/core/workshopData';
import { ART_YARD, artRect, artYardOf, badgeRect, carBadgeRect, carRect, CODE_YARD, lampRect, MAP_W, onPad, overlap, PATH_W, pathHits, pathLen, pathPoint, signRect, slotRect, type Rect, type YardLayout } from '../src/ui/workshopLayout';

// Двор в коде и дворы картинкой: «Гараж» (этап 10Б.5), «Свалка» и «Завод» (10В.0, площадки — pads.json). У двора
// картинкой рисунки построек могут заходить друг за друга (рисуются сзади вперёд), остальное — как в коде.
describe.each([
  ['в коде', CODE_YARD, false],
  ['«Гараж» картинкой', ART_YARD, true],
  ['«Свалка» картинкой', artYardOf('scrapyard'), true],
  ['«Завод» картинкой', artYardOf('factory'), true],
] as [string, YardLayout, boolean][])('раскладка района мастерской (%s)', (_name, Y, artsMayOverlap) => {
  const { spots: SPOTS, roads: ROADS, slots: SLOTS, signs: ROAD_SIGNS, lamps: ROAD_LAMPS, carPad: CAR_PAD } = Y;
  const MAP_H = Y.h;
  const inside = (r: Rect) => r.x0 >= 0 && r.x1 <= MAP_W && r.y0 >= 0 && r.y1 <= MAP_H;
  const arts = SPOTS.map(artRect);
  const badges = SPOTS.map((sp) => badgeRect(sp, Y.badge));
  const slots = SLOTS.map(slotRect);
  const solid = [...arts, ...badges, carRect(Y.car)];

  it('10 построек, 4 дороги, 24 слота — всё внутри карты', () => {
    expect(SPOTS).toHaveLength(10);
    expect(ROADS).toHaveLength(ROADS_PER_DISTRICT);
    expect(SLOTS).toHaveLength(DECOR_SLOTS);
    for (const r of [...arts, ...badges, ...slots, ...ROADS, carRect(Y.car), ...ROAD_SIGNS.map(signRect)]) expect(inside(r)).toBe(true);
  });

  it('постройки, бирки и машина не наезжают друг на друга', () => {
    for (let i = 0; i < solid.length; i++)
      for (let j = i + 1; j < solid.length; j++) {
        if (artsMayOverlap && i < arts.length && j < arts.length) continue;
        // Двор картинкой (10В.3): постройки крупные, площадки тесно — ближняя постройка может заходить на бирку
        // дальней (бирки рисуются поверх всего и читаются).
        const n = arts.length;
        if (artsMayOverlap && i < n && j >= n && j < 2 * n && SPOTS[i].base > SPOTS[j - n].base) continue;
        expect(overlap(solid[i], solid[j]), `${i} × ${j}`).toBe(false);
      }
  });

  it('дороги и площадка машины не проходят под постройками и бирками', () => {
    for (const s of [...arts, ...badges]) expect(overlap(CAR_PAD, s)).toBe(false);
    if (!Y.paths) {
      for (const r of ROADS) for (const s of [...arts, ...badges]) expect(overlap(r, s)).toBe(false);
      return;
    }
    // Двор картинкой: подъезд ведёт к своей площадке и не заходит на чужие площадки и бирки (за чужой постройкой
    // проехать можно — она его закрывает, как в жизни).
    for (const [i, p] of Y.paths.entries()) {
      const end = p[p.length - 1];
      const target = SPOTS.findIndex((sp) => onPad(sp, end[0], end[1]) < 1);
      expect(target, `подъезд ${i} ведёт к площадке`).toBeGreaterThanOrEqual(0);
      // С начала (на главной дороге картинки) — по полосе; бирки цен рисуются поверх дорог.
      for (let d = PATH_W / 2; d <= pathLen(p); d += 8) {
        const q = pathPoint(p, d);
        for (const [k, sp] of SPOTS.entries()) {
          if (k === target) continue;
          expect(onPad(sp, q.x, q.y, PATH_W / 2) >= 1, `подъезд ${i} на площадке ${k}`).toBe(true);
        }
      }
      // Начало — на картинке двора, а не на «витрине» машины.
      expect(p[0][1]).toBeLessThan(Y.img ?? MAP_H);
    }
  });

  it('слоты украшений и таблички дорог — на свободном месте', () => {
    const signs = ROAD_SIGNS.map(signRect);
    for (const [i, s] of slots.entries()) {
      for (const o of solid) expect(overlap(s, o), `слот ${i}`).toBe(false);
      for (let j = i + 1; j < slots.length; j++) expect(overlap(s, slots[j]), `слоты ${i} × ${j}`).toBe(false);
      for (const g of signs) expect(overlap(s, g), `слот ${i} и табличка`).toBe(false);
    }
    for (const [i, g] of signs.entries()) {
      // Двор картинкой: табличка — на середине своего подъезда, не на площадках и бирках.
      if (Y.paths) {
        for (const sp of SPOTS) expect(onPad(sp, ROAD_SIGNS[i].x, ROAD_SIGNS[i].y) >= 1, `табличка ${i}`).toBe(true);
        for (const o of [...badges, carRect(Y.car)]) expect(overlap(g, o), `табличка ${i}`).toBe(false);
        expect(pathHits(Y.paths[i], g)).toBe(true);
        continue;
      }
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
    const r = carBadgeRect(Y.carBadge);
    expect(inside(r)).toBe(true);
    const lamps = ROAD_LAMPS.flat().map(lampRect);
    for (const o of [...solid, ...slots, ...ROAD_SIGNS.map(signRect), ...lamps]) expect(overlap(r, o)).toBe(false);
  });
});
