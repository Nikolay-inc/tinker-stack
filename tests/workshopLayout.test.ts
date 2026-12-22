import { describe, expect, it } from 'vitest';
import { DECOR_BOX, PLACE_KINDS, placeKind, PLACES } from '../src/core/decorPlaces';
import { ROADS_PER_DISTRICT } from '../src/core/workshopData';
import { ART_YARD, artRect, artYardOf, badgeRect, carBadgeRect, carRect, CODE_YARD, lampRect, MAP_W, onPad, overlap, PATH_W, pathHits, pathLen, pathPoint, roadPart, signRect, placeRect, type Rect, type YardLayout } from '../src/ui/workshopLayout';

// Двор в коде и дворы картинкой: «Гараж» (этап 10Б.5), «Свалка» и «Завод» (10В.0, площадки — pads.json). У двора
// картинкой рисунки построек могут заходить друг за друга (рисуются сзади вперёд), остальное — как в коде.
describe.each([
  ['в коде', CODE_YARD, false],
  ['«Гараж» картинкой', ART_YARD, true],
  ['«Свалка» картинкой', artYardOf('scrapyard'), true],
  ['«Завод» картинкой', artYardOf('factory'), true],
] as [string, YardLayout, boolean][])('раскладка района мастерской (%s)', (_name, Y, artsMayOverlap) => {
  const { spots: SPOTS, roads: ROADS, places: DECOR, sign: SIGN, lamps: ROAD_LAMPS, carPad: CAR_PAD } = Y;
  const MAP_H = Y.h;
  const inside = (r: Rect) => r.x0 >= 0 && r.x1 <= MAP_W && r.y0 >= 0 && r.y1 <= MAP_H;
  const arts = SPOTS.map(artRect);
  const badges = SPOTS.map((sp) => badgeRect(sp, Y.badge));
  const slots = DECOR.map((p) => placeRect(p, Y.decorK));
  const solid = [...arts, ...badges, carRect(Y.car)];

  it('10 построек, дорога из 4 участков, 40 мест украшений — всё внутри карты', () => {
    expect(SPOTS).toHaveLength(10);
    expect(ROADS).toHaveLength(ROADS_PER_DISTRICT);
    expect(ROAD_LAMPS).toHaveLength(ROADS_PER_DISTRICT);
    expect(PLACES).toBeGreaterThanOrEqual(40);
    expect(DECOR).toHaveLength(PLACES);
    // Дорога картинкой может уходить за край карты (выезд на дорогу картинки) — внутри должна быть её ось.
    for (const r of [...arts, ...badges, ...slots, ...(Y.road ? [] : ROADS), carRect(Y.car), signRect(SIGN)]) expect(inside(r)).toBe(true);
    for (const [x, y] of Y.road ?? []) expect(x >= 0 && x <= MAP_W && y >= 0 && y <= MAP_H).toBe(true);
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

  it('дорога и площадка машины не проходят под постройками и бирками', () => {
    for (const s of [...arts, ...badges]) expect(overlap(CAR_PAD, s)).toBe(false);
    if (!Y.road) {
      for (const r of ROADS) for (const s of [...arts, ...badges]) expect(overlap(r, s)).toBe(false);
      return;
    }
    // Двор картинкой (10В.6): одна дорога, ни на одну площадку не заходит (край полосы может коснуться края
    // площадки); за постройкой проехать можно — она дорогу закрывает, как в жизни; бирки рисуются поверх дороги.
    const p = Y.road;
    for (let d = 0; d <= pathLen(p); d += 8) {
      const q = pathPoint(p, d);
      for (const [k, sp] of SPOTS.entries()) expect(onPad(sp, q.x, q.y, PATH_W / 4) >= 1, `дорога на площадке ${k} (${Math.round(q.x)}, ${Math.round(q.y)})`).toBe(true);
    }
    // Начинается на картинке двора, участки идут подряд и вместе — вся дорога.
    expect(p[0][1]).toBeLessThanOrEqual(Y.img ?? MAP_H);
    const parts = [0, 1, 2, 3].map((i) => roadPart(p, i));
    for (let i = 1; i < 4; i++) expect(parts[i][0]).toEqual(parts[i - 1][parts[i - 1].length - 1]);
    expect(parts.reduce((s, q) => s + pathLen(q), 0)).toBeCloseTo(pathLen(p), 3);
  });

  it('места трёх видов: малые, большие и 3–4 над дорогой; размер — по постройкам', () => {
    for (const [i, p] of DECOR.entries()) expect(p.kind, `место ${i}`).toBe(placeKind(i));
    expect(PLACE_KINDS.road).toBeGreaterThanOrEqual(3);
    expect(PLACE_KINDS.road).toBeLessThanOrEqual(4);
    // Над дорогой — во всю её ширину; малое ~0,35 высоты постройки, большое ~0,6.
    for (const p of DECOR.filter((q) => q.kind === 'road')) expect(p.w ?? 0).toBeGreaterThanOrEqual(Y.road ? PATH_W : 60);
    const h = arts[0].y1 - arts[0].y0;
    expect((DECOR_BOX.small.h * Y.decorK) / h).toBeGreaterThan(0.25);
    expect((DECOR_BOX.small.h * Y.decorK) / h).toBeLessThan(0.45);
    // Запасной двор в коде тесный — большие там чуть мельче.
    expect((DECOR_BOX.large.h * Y.decorK) / h).toBeGreaterThan(Y.road ? 0.45 : 0.4);
    expect((DECOR_BOX.large.h * Y.decorK) / h).toBeLessThan(0.75);
  });

  it('места украшений и табличка дороги — на свободном месте', () => {
    const g = signRect(SIGN);
    for (const [i, s] of slots.entries()) {
      for (const o of solid) expect(overlap(s, o), `место ${i}`).toBe(false);
      // Жёлтая плашка цены выше бирки на 15 % (WorkshopScene.badge).
      if (Y.badge) for (const b of badges) expect(overlap(s, { ...b, y0: b.y0 - 2, y1: b.y1 + 8 }), `место ${i} и цена`).toBe(false);
      for (let j = i + 1; j < slots.length; j++) expect(overlap(s, slots[j]), `места ${i} × ${j}`).toBe(false);
      expect(overlap(s, g), `место ${i} и табличка`).toBe(false);
      if (Y.road && DECOR[i].kind !== 'road') expect(pathHits(Y.road, s), `место ${i} на дороге`).toBe(false);
    }
    if (Y.road) {
      // Двор картинкой: табличка — на первом участке дороги, не на площадках и бирках.
      for (const sp of SPOTS) expect(onPad(sp, SIGN.x, SIGN.y) >= 1).toBe(true);
      for (const o of [...badges, carRect(Y.car)]) expect(overlap(g, o)).toBe(false);
      expect(pathHits(roadPart(Y.road, 0), g)).toBe(true);
      return;
    }
    for (const o of solid) expect(overlap(g, o)).toBe(false);
    // Табличка стоит на дороге.
    expect(ROADS.some((r) => overlap(g, r))).toBe(true);
  });

  it('фонари дорог — на своей дороге, не на постройках, бирках, слотах и машине', () => {
    for (const [i, list] of ROAD_LAMPS.entries()) {
      for (const p of list) {
        const r = lampRect(p);
        expect(inside(r)).toBe(true);
        if (Y.road && DECOR[i].kind !== 'road') expect(pathHits(roadPart(Y.road, i), lampRect(p), 24), `фонарь ${i} у своего участка`).toBe(true);
        else expect(p.x >= ROADS[i].x0 && p.x <= ROADS[i].x1).toBe(true);
        for (const o of [...solid, ...slots]) expect(overlap(r, o), `фонарь ${i} ${p.x}`).toBe(false);
      }
    }
  });

  it('бирка «Собрать!» машины — во дворе, не на постройках, бирках, слотах, табличках и фонарях', () => {
    const r = carBadgeRect(Y.carBadge);
    expect(inside(r)).toBe(true);
    const lamps = ROAD_LAMPS.flat().map(lampRect);
    for (const o of [...solid, ...slots, signRect(SIGN), ...lamps]) expect(overlap(r, o)).toBe(false);
  });
});
