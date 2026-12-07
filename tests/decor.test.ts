import { describe, expect, it } from 'vitest';
import { decorLayout, DECOR_MIN_SCALE, DECOR_SIZE, overlaps } from '../src/ui/decorLayout';

const rectOf = (s: { id: keyof typeof DECOR_SIZE; x: number; y: number; scale: number }) => ({ x: s.x, y: s.y, w: DECOR_SIZE[s.id].w * s.scale, h: DECOR_SIZE[s.id].h * s.scale });

describe('декор на стене (decorLayout)', () => {
  it('широкий экран: декор рядом с полем, не крупнее своего размера', () => {
    const view = { x: -996, y: 0, w: 3072, h: 1920 };
    const spots = decorLayout(view, { left: 120, right: 960 }, []);
    for (const s of spots) {
      expect(s.visible).toBe(true);
      expect(s.scale).toBeLessThanOrEqual(1);
    }
    const [peg, cal] = spots;
    expect(peg.x + DECOR_SIZE.peg.w).toBeGreaterThan(80); // прижата к полю, а не к краю окна
    expect(cal.x).toBeLessThan(1000);
  });

  it('узко — сжимается, совсем узко — прячется', () => {
    const view = { x: 0, y: 0, w: 1080, h: 1920 };
    const [peg] = decorLayout(view, { left: 130, right: 980 }, []);
    expect(peg.scale).toBeLessThan(1);
    const [peg2, cal2] = decorLayout(view, { left: 60, right: 1040 }, []);
    expect(peg2.visible).toBe(false);
    expect(cal2.visible).toBe(false);
    expect(DECOR_MIN_SCALE).toBeGreaterThan(0.3);
  });

  it('пересекает интерфейс — прячется (проверка пересечения прямоугольников)', () => {
    const view = { x: 0, y: 0, w: 1080, h: 1920 };
    const header = { x: 0, y: 0, w: 1080, h: 600 };
    const spots = decorLayout(view, { left: 220, right: 860 }, [header]);
    for (const s of spots) if (s.visible) expect(overlaps(rectOf(s), header)).toBe(false);
    expect(spots.find((s) => s.id === 'peg')!.visible).toBe(false);
  });
});
