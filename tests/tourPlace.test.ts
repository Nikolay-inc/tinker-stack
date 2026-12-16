import { describe, expect, it } from 'vitest';
import { handBox, overlapArea, PAD, placeTour, type Box } from '../src/ui/tourPlace';

const view: Box = { x: 0, y: 0, w: 1080, h: 1920 };
const bubble = { w: 700, h: 170 };
const box = (p: { bx: number; by: number }) => ({ x: p.bx - bubble.w / 2, y: p.by - bubble.h / 2, w: bubble.w, h: bubble.h });
const clear = (b: Box, obs: Box[]) => obs.every((o) => overlapArea(b, o, PAD) === 0);

describe('облачко знакомства (10В.1)', () => {
  it('пустой экран — облачко над целью, рука снизу', () => {
    const p = placeTour({ x: 540, y: 900 }, bubble, [], view);
    expect(p.above).toBe(true);
    expect(p.hand).toBe('below');
    expect(p.overlap).toBe(0);
    expect(p.by).toBeLessThan(900);
  });

  it('магазин: заголовок и переключатель над целью — облачко их не закрывает', () => {
    // Шапка, заголовок «Магазин», переключатель «Покупки | Скины» (цель — вкладка «Покупки»), карточки ниже.
    const obs: Box[] = [
      { x: 40, y: 40, w: 1000, h: 110 },
      { x: 360, y: 210, w: 360, h: 80 },
      { x: 88, y: 352, w: 440, h: 92 },
      { x: 552, y: 352, w: 440, h: 92 },
      { x: 60, y: 900, w: 960, h: 120 },
    ];
    const target = { x: 308, y: 398 };
    const p = placeTour(target, bubble, obs, view);
    expect(p.overlap).toBe(0);
    expect(clear(box(p), obs)).toBe(true);
    expect(clear(handBox(target.x, target.y, p.hand, p.shift), obs.filter((o) => !(o.x <= 308 && o.x + o.w >= 308 && o.y <= 398 && o.y + o.h >= 398)))).toBe(true);
  });

  it('показываемая кнопка препятствием не считается', () => {
    const btn = { x: 440, y: 860, w: 200, h: 100 };
    const p = placeTour({ x: 540, y: 910 }, bubble, [btn], view);
    expect(p.overlap).toBe(0);
  });

  it('под целью тексты — рука показывает с другой стороны', () => {
    const target = { x: 540, y: 1500 };
    const obs: Box[] = [{ x: 300, y: 1540, w: 480, h: 300 }];
    const p = placeTour(target, bubble, obs, view);
    expect(p.hand).not.toBe('below');
    expect(clear(handBox(target.x, target.y, p.hand, p.shift), obs)).toBe(true);
    expect(clear(box(p), [...obs, handBox(target.x, target.y, p.hand, p.shift)])).toBe(true);
  });

  it('плотный экран: облачко уходит туда, где свободно, а не на карточки', () => {
    const cards: Box[] = [];
    for (let i = 0; i < 6; i++) cards.push({ x: 60, y: 480 + i * 180, w: 960, h: 150 });
    const obs: Box[] = [{ x: 40, y: 20, w: 1000, h: 170 }, { x: 360, y: 210, w: 360, h: 80 }, { x: 88, y: 352, w: 440, h: 92 }, ...cards];
    const target = { x: 308, y: 398 };
    const p = placeTour(target, bubble, obs, view);
    expect(p.overlap).toBe(0);
    expect(clear(box(p), obs)).toBe(true);
    expect(p.by).toBeGreaterThan(1560);
  });

  it('облачко не выходит за экран', () => {
    for (const target of [{ x: 30, y: 200 }, { x: 1050, y: 1880 }, { x: 540, y: 60 }]) {
      const b = box(placeTour(target, bubble, [], view));
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(1080);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.h).toBeLessThanOrEqual(1920);
    }
  });
});
