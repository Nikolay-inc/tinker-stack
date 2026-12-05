import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels/index';
import { slotOf } from '../src/levels/curve';
import { DECLARED, newColors, noveltyOf, TEACHING } from '../src/teach';

describe('обучение новичка (intro)', () => {
  it('intro уровня = план; без объявляемых — ровно то, что по данным появляется впервые', () => {
    for (const l of LEVELS) {
      expect(new Set(l.intro), `${l.id}`).toEqual(new Set(slotOf(l.id)!.intro));
      const computed = l.intro.filter((x) => !DECLARED.includes(x));
      expect(new Set(computed), `${l.id}`).toEqual(new Set(noveltyOf(l, LEVELS.filter((p) => p.id < l.id))));
    }
  });

  it('у каждой новинки есть обучение', () => {
    for (const l of LEVELS) for (const x of l.intro) expect(TEACHING[x], `${l.id}: ${x}`).toBeTruthy();
  });

  it('новые цвета: на уровне 2 — жёлтый, на 6 — один, на 9 — фиолетовый', () => {
    const prev = (n: number) => LEVELS.filter((p) => p.id < n);
    expect(newColors(LEVELS[1], prev(2))).toEqual(['y']);
    expect(newColors(LEVELS[5], prev(6))).toHaveLength(1);
    expect(newColors(LEVELS[8], prev(9))).toEqual(['p']);
  });
});
