import { describe, expect, it } from 'vitest';
import { CAPACITY } from '../src/core/types';
import { boardLayout, BUTTONS_Y, ORDER_H, ORDER_Y, slotPos } from '../src/ui/layout';
import { W } from '../src/ui/theme';

describe('раскладка стеллажа', () => {
  // 3–7 полок в уровнях + 1 полка незаметного облегчения.
  for (let n = 3; n <= 8; n++) {
    it(`${n} полок: всё между заказом и кнопками, ряды не перекрываются, выдвинутая группа в экране`, () => {
      const L = boardLayout(n);
      expect(L.shelves).toHaveLength(n);
      expect(L.rackTop).toBeGreaterThan(ORDER_Y + ORDER_H / 2 - 10);
      expect(L.rackBottom + 20).toBeLessThan(BUTTONS_Y - 75);
      expect(L.rackLeft).toBeGreaterThan(0);
      for (let i = 0; i < n; i++) {
        const b = L.shelves[i];
        const first = slotPos(L, i, 0);
        const last = slotPos(L, i, CAPACITY - 1);
        // Детали на доске, между стойкой и правым краем.
        expect(first.x - L.piece / 2).toBeGreaterThanOrEqual(b.left);
        expect(last.x + L.piece / 2).toBeLessThanOrEqual(b.right);
        // Выдвинутая вправо группа не уходит за край экрана.
        expect(last.x + L.pull + L.piece / 2).toBeLessThan(W - 10);
        // Деталь помещается в высоту ряда и не залезает на полку выше.
        const top = first.y - L.piece / 2;
        if (i > 0) expect(top).toBeGreaterThan(L.shelves[i - 1].baseY + 20);
        expect(b.rowH).toBeGreaterThan(L.piece);
      }
      // Ряд по высоте не меньше пальца на 375 px (44 css px ≈ 127 пикселей поля).
      expect(L.shelves[0].rowH).toBeGreaterThanOrEqual(127);
    });
  }
});
