import { beforeEach, describe, expect, it } from 'vitest';
import { claimDailyCore, DAILY, dailyDay, defaultDaily } from '../src/core/calendar';
import { CALENDAR_SKINS } from '../src/core/skins';

const CALENDAR_SKIN = 6;
import { isAvatarUnlocked } from '../src/core/avatars';
import { defaultEconomy, mergeEconomy, normalizeEconomy } from '../src/core/economy';
import { memoryBackend, migrate, SaveService } from '../src/save/SaveService';

beforeEach(() => SaveService.setBackend(memoryBackend()));

describe('календарь на 7 дней (этап 9.2)', () => {
  it('награды: монеты и подсказки, на 7-й — редкий енот или 150 монет', () => {
    expect(DAILY).toHaveLength(7);
    expect(DAILY.filter((r) => 'coins' in r).length).toBeGreaterThan(0);
    expect(DAILY.filter((r) => 'hints' in r).length).toBeGreaterThan(0);
    expect(DAILY[6]).toEqual({ skins: CALENDAR_SKINS, orCoins: 150 });
    expect(CALENDAR_SKINS).toEqual(['outfit-chrome', 'car-gold']);
  });

  it('дни подряд — 1, 2, …, 7, снова 1; сегодня уже забрано — null; пропуск — заново', () => {
    let s = defaultDaily();
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'];
    const got: number[] = [];
    for (const d of days) {
      const r = claimDailyCore(s, d, () => false)!;
      got.push(r.day);
      s = r.daily;
      expect(dailyDay(s, d)).toBeNull();
      expect(claimDailyCore(s, d, () => false)).toBeNull();
    }
    expect(got).toEqual([1, 2, 3, 4, 5, 6, 7, 1]);
    expect(dailyDay({ lastDay: '2026-12-03', streak: 3 }, '2026-12-05')).toBe(1);
    // Через границу года.
    expect(dailyDay({ lastDay: '2026-12-31', streak: 2 }, '2027-01-01')).toBe(3);
  });

  it('7-й день: скины календаря по очереди (енот, покраска), все есть — монеты', () => {
    const s = { lastDay: '2026-12-06', streak: 6 };
    expect(claimDailyCore(s, '2026-12-07', () => false)!.give).toEqual({ skin: 'outfit-chrome' });
    expect(claimDailyCore(s, '2026-12-07', (id) => id === 'outfit-chrome')!.give).toEqual({ skin: 'car-gold' });
    expect(claimDailyCore(s, '2026-12-07', () => true)!.give).toEqual({ coins: 150 });
    expect(claimDailyCore({ lastDay: '2026-12-01', streak: 1 }, '2026-12-02', () => false)!.give).toEqual({ hints: 1 });
  });

  it('редкий енот открывается только из календаря, не за звёзды', () => {
    expect(isAvatarUnlocked(CALENDAR_SKIN, 10_000)).toBe(false);
    expect(isAvatarUnlocked(CALENDAR_SKIN, 0, [CALENDAR_SKIN])).toBe(true);
  });

  it('сохранение и слияние: календарь — по более позднему дню, еноты — объединение, мусор отброшен', () => {
    expect(migrate({ version: 7, profile: {}, progress: {}, economy: {}, log: [] }).economy.daily).toEqual(defaultDaily());
    const e = normalizeEconomy({ daily: { lastDay: 'вчера', streak: 99 }, skins: [6, 6, -1, 'x'] });
    expect(e.daily).toEqual(defaultDaily());
    expect(e.skins).toEqual([6]);
    const a = { ...defaultEconomy(), daily: { lastDay: '2026-12-05', streak: 2 }, skins: [6] };
    const b = { ...defaultEconomy(), daily: { lastDay: '2026-12-06', streak: 4 }, skins: [] };
    const m = mergeEconomy(a, b);
    expect(m.daily).toEqual({ lastDay: '2026-12-06', streak: 4 });
    expect(m.skins).toEqual([6]);
  });
});
