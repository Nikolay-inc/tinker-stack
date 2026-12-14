import { describe, expect, it } from 'vitest';
import { isChallenge, LEVELS, levelByNum, numberInWorld, SLOTS, TOTAL_SLOTS, worldOfNum, WORLDS } from '../src/levels/index';
import { table, type Lang } from '../src/i18n';

describe('миры и сквозные номера уровней', () => {
  it('три мира по 30 мест: гараж 1–30, свалка 31–60, завод 61–90', () => {
    expect(WORLDS.map((w) => [w.id, w.first, w.count])).toEqual([
      ['garage', 1, 30],
      ['scrapyard', 31, 30],
      ['factory', 61, 30],
    ]);
    expect(TOTAL_SLOTS).toBe(90);
    expect(SLOTS).toHaveLength(90);
    expect(SLOTS.map((s) => s.num)).toEqual(Array.from({ length: 90 }, (_, i) => i + 1));
  });

  it('номер сквозной: 47 — свалка, 17-й в мире; мир по номеру', () => {
    expect(worldOfNum(47).id).toBe('scrapyard');
    expect(numberInWorld(47)).toBe(17);
    expect(worldOfNum(30).id).toBe('garage');
    expect(worldOfNum(31).id).toBe('scrapyard');
    expect(worldOfNum(90).id).toBe('factory');
    expect(numberInWorld(61)).toBe(1);
  });

  it('испытания — 10, 20, 30 каждого мира', () => {
    const ch = SLOTS.filter((s) => s.challenge).map((s) => s.num);
    expect(ch).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90]);
    expect(isChallenge(11)).toBe(false);
  });

  it('готовые уровни — по мирам, номера подряд с 1; остальные места — «Скоро»', () => {
    const n = LEVELS.length;
    expect(WORLDS.flatMap((w) => w.levels.map((l) => l.id))).toEqual(Array.from({ length: n }, (_, i) => i + 1));
    for (const w of WORLDS) for (const l of w.levels) expect(l.id >= w.first && l.id < w.first + w.count, `${w.id}: ${l.id}`).toBe(true);
    expect(LEVELS.map((l) => l.id)).toEqual(LEVELS.map((_, i) => i + 1));
    expect(levelByNum(n)?.id).toBe(n);
    expect(levelByNum(n + 1)).toBeNull();
    expect(SLOTS.filter((s) => s.level).length).toBe(n);
    // Все 90 мест готовы — мест «Скоро» больше нет.
    if (n < SLOTS.length) expect(SLOTS[n].level).toBeNull();
  });

  it('у каждого мира есть название на всех языках', () => {
    for (const lang of ['ru', 'en', 'uk'] as Lang[]) for (const w of WORLDS) expect(table(lang)[`world.${w.id}`], `${lang}: ${w.id}`).toBeTruthy();
  });
});
