import { describe, expect, it } from 'vitest';
import { CAPACITY } from '../src/core/types';
import { boardLayout, BUTTONS_Y, buttonXs, levelLayout, ORDER_H, ORDER_Y, slotPos } from '../src/ui/layout';
import { computeView, stretchBounds } from '../src/ui/viewport';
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

describe('экран уровня (levelLayout) на телефонах', () => {
  /** Как Phaser Scale.EXPAND и stretchLayout(scene, 200) раскладывают уровень на экране css W×H. */
  function onScreen(cssW: number, cssH: number) {
    const tall = cssH / cssW > 1920 / 1080;
    const gameW = tall ? 1080 : (1920 * cssW) / cssH;
    const gameH = tall ? (1080 * cssH) / cssW : 1920;
    const insets = { top: 0, right: 0, bottom: 0, left: 0 };
    const bounds = stretchBounds(computeView(gameW, gameH, insets), 200);
    const view = computeView(gameW, gameH, insets, bounds);
    return { bounds, px: (cssW / gameW) * view.zoom };
  }

  for (const [cssW, cssH] of [
    [375, 667],
    [430, 932],
  ])
    for (const n of [6, 7, 8]) {
      it(`${cssW}×${cssH}, ${n} полок: полка ≥ 54 px, деталь ≥ 44 px, до кнопок ≥ 16 px, ничего не перекрывается`, () => {
        const { bounds, px } = onScreen(cssW, cssH);
        const L = levelLayout(n, bounds);
        const B = L.board;
        expect(B.shelves[0].rowH * px).toBeGreaterThanOrEqual(54);
        expect(B.piece * px).toBeGreaterThanOrEqual(44);
        expect((L.btnTop - B.rackBottom) * px).toBeGreaterThanOrEqual(16);
        expect(B.rackTop).toBeGreaterThan(L.band.bottom);
        expect(L.band.top).toBeGreaterThan(L.hudY + 60);
        if (n >= 7) expect((L.band.bottom - L.band.top) * px).toBeLessThanOrEqual(76);
        // По ширине: стойка в экране, выдвинутая группа не уходит за край.
        expect(B.rackLeft).toBeGreaterThan(0);
        expect(slotPos(B, 0, CAPACITY - 1).x + B.pull + B.piece / 2).toBeLessThan(W - 10);
      });
    }

  it('на высоком экране стеллаж крупнее, чем на 375×667', () => {
    const small = levelLayout(6, onScreen(375, 667).bounds).board;
    const tall = levelLayout(6, onScreen(430, 932).bounds).board;
    expect(tall.shelves[0].rowH).toBeGreaterThan(small.shelves[0].rowH);
    expect(tall.piece).toBeGreaterThan(small.piece);
  });

  it('нижние кнопки по центру: 2 или 3', () => {
    expect(buttonXs(3)).toEqual([W / 2 - 340, W / 2, W / 2 + 340]);
    expect(buttonXs(2)).toEqual([W / 2 - 170, W / 2 + 170]);
  });
});

describe('нижний ряд кнопок (rowXs)', () => {
  it('2–3 кнопки — прежний шаг 340; 5 элементов с широким лотком помещаются в экран без наложений', async () => {
    const { rowXs, buttonW } = await import('../src/ui/layout');
    expect(rowXs([230, 230, 230])).toEqual([200, 540, 880]);
    for (const n of [4, 5]) {
      const bw = buttonW(n);
      const widths = [...Array(n - 1).fill(bw), Math.round(bw * 1.5)];
      const xs = rowXs(widths);
      expect(xs[0] - widths[0] / 2).toBeGreaterThanOrEqual(20 - 1e-9);
      expect(xs[n - 1] + widths[n - 1] / 2).toBeLessThanOrEqual(W - 20 + 1e-9);
      for (let i = 1; i < n; i++) expect(xs[i] - widths[i] / 2 - (xs[i - 1] + widths[i - 1] / 2)).toBeGreaterThanOrEqual(20);
      // Кнопка не уже пальца на 375 px (44 css px ≈ 127 единиц поля).
      expect(bw).toBeGreaterThanOrEqual(127);
    }
  });
});
