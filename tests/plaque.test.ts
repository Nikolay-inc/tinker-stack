import { describe, expect, it } from 'vitest';
import { overlaps } from '../src/ui/decorLayout';
import { levelLayout, slotPos } from '../src/ui/layout';
import { arrowStart, placePlaque } from '../src/ui/plaque';

describe('плашки обучения не закрывают детали (placePlaque)', () => {
  const bounds = { left: 10, right: 1070, top: 170, bottom: 1690 };
  for (const n of [5, 6, 8]) {
    it(`${n} полок, полный стеллаж: плашка у любой полки не задевает ни одну деталь`, () => {
      const L = levelLayout(n, { top: 0, bottom: 1920 }).board;
      const pieces = [];
      for (let i = 0; i < n; i++)
        for (let k = 0; k < (i % 3 === 0 ? 4 : 3); k++) {
          const p = slotPos(L, i, k);
          pieces.push({ x: p.x - L.piece / 2, y: p.y - L.piece / 2, w: L.piece, h: L.piece });
        }
      for (let i = 0; i < n; i++) {
        const target = slotPos(L, i, 2);
        const size = { w: 520, h: 110 };
        const c = placePlaque(target, size, pieces, bounds);
        const r = { x: c.x - size.w / 2, y: c.y - size.h / 2, w: size.w, h: size.h };
        for (const p of pieces) expect(overlaps(r, p), `полка ${i}`).toBe(false);
        expect(r.x).toBeGreaterThanOrEqual(bounds.left - 0.5);
        expect(r.x + r.w).toBeLessThanOrEqual(bounds.right + 0.5);
      }
    });
  }

  it('стрелка начинается на краю плашки в сторону цели', () => {
    expect(arrowStart({ x: 0, y: 0 }, { w: 200, h: 100 }, { x: 0, y: 300 })).toEqual({ x: 0, y: 50 });
    expect(arrowStart({ x: 0, y: 0 }, { w: 200, h: 100 }, { x: -400, y: 0 })).toEqual({ x: -100, y: 0 });
  });
});
