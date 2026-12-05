import { describe, expect, it } from 'vitest';
import { computedIntro, CURVE, DECLARED_INTRO, MAX_STEP, slotOf } from '../src/levels/curve';
import { isChallenge, LEVELS } from '../src/levels/index';

describe('план 90 уровней (curve.ts)', () => {
  it('90 мест по порядку; испытания — 10, 20, 30 каждого мира', () => {
    expect(CURVE).toHaveLength(90);
    CURVE.forEach((s, i) => expect(s.num).toBe(i + 1));
    for (const s of CURVE.slice(10)) expect(s.role === 'challenge', `${s.num}`).toBe(isChallenge(s.num));
  });

  it('каждый десяток после обучения приносит одну механику — на своём первом уровне', () => {
    const intros = CURVE.flatMap((s) => s.intro.filter((x) => ['rust', 'box', 'lock', 'queue', 'grease', 'paint', 'conveyor'].includes(x)).map((x) => [s.num, x]));
    expect(intros).toEqual([
      [21, 'rust'],
      [31, 'box'],
      [41, 'lock'],
      [51, 'queue'],
      [61, 'grease'],
      [71, 'paint'],
      [81, 'conveyor'],
    ]);
    // Первые 3 уровня механики — она в одиночку.
    for (const from of [21, 31, 41, 51, 61, 71, 81]) for (let n = from; n < from + 3; n++) expect(slotOf(n)!.allows, `${n}`).toEqual([]);
  });

  it('intro совпадает с тем, что по плану появляется впервые', () => {
    for (const s of CURVE.slice(1)) {
      expect(new Set(s.intro.filter((x) => !DECLARED_INTRO.includes(x))), `${s.num}`).toEqual(new Set(computedIntro(s.num)));
    }
  });

  it('цель по минимуму ходов растёт не больше чем на 2 за уровень (кроме испытаний)', () => {
    for (let i = 1; i < CURVE.length; i++) if (CURVE[i].role !== 'challenge') expect(CURVE[i].target - CURVE[i - 1].target, `${i + 1}`).toBeLessThanOrEqual(MAX_STEP);
  });

  it('уровни 11–20 — заказ из 3 позиций (кроме передышки), 6–8 полок, запас 3–4', () => {
    for (const s of CURVE.slice(10, 20)) {
      expect(s.shelves[0]).toBeGreaterThanOrEqual(6);
      expect(s.shelves[1]).toBeLessThanOrEqual(8);
      if (s.role !== 'breather') expect(s.positions).toEqual([3, 3]);
      expect(s.reserve![0]).toBeGreaterThanOrEqual(3);
      expect(s.reserve![1]).toBeLessThanOrEqual(4);
    }
  });

  it('готовые уровни обучения стоят на своих местах плана', () => {
    for (const l of LEVELS.slice(0, 10)) expect(slotOf(l.id)!.role).toBe('tutorial');
  });
});
