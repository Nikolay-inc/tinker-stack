import { describe, expect, it } from 'vitest';
import { initialState } from '../src/core/game';
import { parseLevel } from '../src/core/level';
import { dropResult, gestureOf, isDrag, shelfAt, TAP_SLOP, type Box } from '../src/ui/gesture';

describe('жест: тап или перетаскивание', () => {
  it('до порога ≈ 12 px — тап, дальше — перетаскивание (по любой оси)', () => {
    const d = { x: 500, y: 800 };
    expect(gestureOf(d, { x: 500 + TAP_SLOP, y: 800 - TAP_SLOP })).toBe('tap');
    expect(gestureOf(d, { x: 500 + TAP_SLOP + 1, y: 800 })).toBe('drag');
    expect(gestureOf(d, { x: 500, y: 800 - TAP_SLOP - 1 })).toBe('drag');
    expect(isDrag(d, d)).toBe(false);
  });

  it('над какой полкой палец', () => {
    const rows: Box[] = [
      { x: 0, y: 500, w: 1080, h: 150 },
      { x: 0, y: 650, w: 1080, h: 150 },
    ];
    expect(shelfAt({ x: 540, y: 520 }, rows)).toBe(0);
    expect(shelfAt({ x: 10, y: 700 }, rows)).toBe(1);
    expect(shelfAt({ x: 540, y: 900 }, rows)).toBe(-1);
  });
});

describe('чем закончится перетаскивание', () => {
  const s = initialState(parseLevel(1, { name: 't', moves: null, order: { r2: 1 }, shelves: [['r1', 'r1'], ['b1', 'b1', 'r1'], ['b1', 'b1'], []] }));

  it('над подходящей полкой — перенос', () => {
    expect(dropResult(s, 1, 0)).toEqual({ kind: 'move', to: 0 });
    expect(dropResult(s, 1, 3)).toEqual({ kind: 'move', to: 3 });
  });

  it('над неподходящей, над той же или мимо — группа возвращается', () => {
    expect(dropResult(s, 1, 2)).toEqual({ kind: 'return' });
    expect(dropResult(s, 1, 1)).toEqual({ kind: 'return' });
    expect(dropResult(s, 1, -1)).toEqual({ kind: 'return' });
  });
});
