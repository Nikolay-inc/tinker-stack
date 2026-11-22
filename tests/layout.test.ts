import { describe, expect, it } from 'vitest';
import { CAPACITY } from '../src/core/types';
import { boardLayout, BUTTONS_Y, ORDER_H, ORDER_Y, slotY } from '../src/ui/layout';
import { W } from '../src/ui/theme';

describe('раскладка полок', () => {
  // 3–7 полок в уровнях + 1 полка незаметного облегчения.
  for (let n = 3; n <= 8; n++) {
    it(`${n} полок помещаются между заказом и кнопками и не перекрываются`, () => {
      const L = boardLayout(n);
      expect(L.shelves).toHaveLength(n);
      for (const b of L.shelves) {
        expect(b.x - b.width / 2 - 12).toBeGreaterThan(0);
        expect(b.x + b.width / 2 + 12).toBeLessThan(W);
        // Поднятая группа не залезает на бланк заказа, основание — на кнопки.
        const liftedTop = slotY(b, L.pitch, CAPACITY - 1) - L.lift - L.piece / 2;
        expect(liftedTop).toBeGreaterThan(ORDER_Y + ORDER_H / 2 - 20);
        expect(b.baseY + 34).toBeLessThan(BUTTONS_Y - 75);
        // Все 4 детали внутри полки.
        expect(slotY(b, L.pitch, CAPACITY - 1) - L.piece / 2).toBeGreaterThanOrEqual(b.topY - 2);
      }
      const rows = new Map<number, number[]>();
      for (const b of L.shelves) rows.set(b.baseY, [...(rows.get(b.baseY) ?? []), b.x]);
      for (const xs of rows.values()) {
        xs.sort((a, b) => a - b);
        for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(L.shelves[0].width + 20);
      }
    });
  }
});
