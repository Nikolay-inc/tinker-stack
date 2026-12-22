import { describe, expect, it } from 'vitest';
import { adSpeedup, ALL_ADS_SPEEDUP, checkGoals, checkPace, EXTRA_MINUTES, GOALS, levelMinutes, OLD_PRICES, PROFILES, simulate, starsFor, type ModelLevel } from '../src/core/economyModel';
import { buildingBolts, PRICES } from '../src/core/workshopData';
import { CURVE } from '../src/levels/curve';
import { isChallenge } from '../src/levels/worlds';

const levels: ModelLevel[] = CURVE.map((s) => ({ num: s.num, target: s.target, challenge: isChallenge(s.num) }));
const runs = [0, EXTRA_MINUTES].flatMap((extra) => PROFILES.map((p) => simulate(levels, p, extra)));

describe('модель экономики (npm run sim-economy)', () => {
  it('цели экономики выполнены: хвост среднего с 15 мин — не меньше 14 дней', () => {
    expect(checkGoals(runs)).toEqual([]);
    const avg15 = runs.find((r) => r.profile === 'average' && r.extra === EXTRA_MINUTES)!;
    expect(avg15.tailDays).toBeGreaterThanOrEqual(GOALS.tail[0]);
  });

  it('«смотрит все ролики» (×2 монеты, этап 11.1): средний с 15 мин быстрее бесплатного на 25–35 %, но не вдвое', () => {
    const avg = PROFILES.find((p) => p.id === 'average')!;
    const free = runs.find((r) => r.profile === 'average' && r.extra === EXTRA_MINUTES)!;
    const sp = adSpeedup(free, simulate(levels, avg, EXTRA_MINUTES, undefined, { ads: true }))!;
    expect(sp).toBeGreaterThanOrEqual(ALL_ADS_SPEEDUP.min);
    expect(sp).toBeLessThanOrEqual(ALL_ADS_SPEEDUP.max);
  });

  it('уровни не блокируются: каждый профиль проходит все 3 главы', () => {
    for (const r of runs) expect(r.chapters.map((c) => c.chapter)).toEqual([1, 2, 3]);
  });

  it('звёзды по профилю в среднем как у профиля; сложный уровень дольше', () => {
    for (const p of PROFILES) {
      const s = starsFor(levels, p.stars);
      expect(Math.abs(s.reduce((a, b) => a + b, 0) / s.length - p.stars)).toBeLessThan(0.1);
    }
    const avg = PROFILES[1];
    expect(levelMinutes({ num: 1, target: 20, challenge: true }, avg)).toBeGreaterThan(levelMinutes({ num: 2, target: 8, challenge: false }, avg));
  });

  it('цены построек: улучшение дороже восстановления, тюнинг — самый дорогой; модель детерминирована', () => {
    expect(buildingBolts('garage', 1, 2)).toBeGreaterThan(buildingBolts('garage', 1, 1));
    expect(buildingBolts('garage', 9, 3)).toBeGreaterThan(buildingBolts('garage', 9, 2));
    expect(simulate(levels, PROFILES[1], 0, PRICES)).toEqual(runs[1]);
  });

  it('машина мечты каждого района собирается к концу его 30 уровней (средний, без покупок) — и с ценами до 1.1.0', () => {
    for (const pr of [PRICES, OLD_PRICES]) for (const p of simulate(levels, PROFILES[1], 0, pr).pace) expect(p.carAt).toBeLessThanOrEqual(30);
  });

  it('темп глав: район — к 21–26 уровню, машина и все ★★ — к концу главы; с ценами до 1.1.0 было быстрее', () => {
    expect(checkPace(runs[1], runs[4])).toEqual([]);
    const old = [0, EXTRA_MINUTES].map((extra) => simulate(levels, PROFILES[1], extra, OLD_PRICES));
    expect(checkPace(old[0], old[1]).length).toBeGreaterThan(0);
  });
});
