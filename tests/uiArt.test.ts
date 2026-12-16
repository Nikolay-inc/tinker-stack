// Интерфейс картинками (10В.5): растяжение плашек 9-slice / 3-slice.
import { describe, expect, it } from 'vitest';
import { SLICE, sliceSize, UI_ART } from '../src/ui/uiSlice';
import { expectedArt } from '../src/ui/art';

describe('плашки интерфейса (10В.5)', () => {
  it('3-slice: высота — масштабом картинки, на экране ровно w × h', () => {
    const spec = SLICE.buttonYellow!;
    const s = sliceSize(spec, 340, 110);
    expect(s.sh).toBe(spec.h);
    expect(s.sw * s.sx).toBeCloseTo(340);
    expect(s.sh * s.sy).toBeCloseTo(110);
    expect(s.sx).toBeCloseTo(s.sy);
  });

  it('3-slice уже своих концов — концы сжимаются по ширине, размер всё равно w × h', () => {
    const spec = SLICE.pill!;
    const s = sliceSize(spec, 40, 60);
    expect(s.sw).toBe(spec.inset[0] + spec.inset[1]);
    expect(s.sw * s.sx).toBeCloseTo(40);
    expect(s.sh * s.sy).toBeCloseTo(60);
  });

  it('9-slice: углы в масштабе k, маленькая плашка — углы меньше, размер w × h', () => {
    const spec = SLICE.panelLarge!;
    const big = sliceSize(spec, 880, 600, 1);
    expect(big.sx).toBe(1);
    expect(big.sw).toBe(880);
    const small = sliceSize(spec, 80, 60, 1);
    expect(small.sx).toBeLessThan(1);
    expect(small.sw * small.sx).toBeCloseTo(80);
    expect(small.sh * small.sy).toBeCloseTo(60);
    expect(small.sw).toBeGreaterThanOrEqual(spec.inset[0] + spec.inset[1] - 1e-9);
    expect(small.sh).toBeGreaterThanOrEqual(spec.inset[2] + spec.inset[3] - 1e-9);
  });

  it('все картинки интерфейса — в списке ожидаемых', () => {
    const want = new Set(expectedArt());
    for (const n of Object.values(UI_ART)) expect(want.has(n), n).toBe(true);
    for (let i = 1; i <= 6; i++) expect(want.has(`avatars/avatar_${i}`)).toBe(true);
  });
});
