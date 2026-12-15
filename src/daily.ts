// Награда дня поверх сохранения (этап 9.2): какой сегодня день календаря и забрать награду. Правила — чистые
// функции src/core/calendar.ts; здесь — сегодняшний день, начисление (монеты, подсказки в запас, скин календаря),
// сохранение и событие лога daily_reward.

import { claimDailyCore, dailyDay, type DailyReward } from './core/calendar';
import { earn, localDay } from './core/economy';
import { grantSkin, ownsSkin } from './core/skins';
import { SaveService } from './save/SaveService';

const today = () => localDay(new Date());

/** Сегодняшний день календаря (1–7) или null — сегодня награда уже получена. */
export const dailyAvailable = (): number | null => dailyDay(SaveService.load().economy.daily, today());

/** Номер дня, который забран последним (для окна, когда награда уже получена), 0 — ни разу. */
export const dailyStreak = (): number => {
  const d = SaveService.load().economy.daily;
  return d.lastDay === today() ? d.streak : 0;
};

/** Забрать награду дня: что выдано (скин уже был — монеты); уже получена — null. */
export function claimDaily(): { day: number; reward: DailyReward; give: { coins?: number; hints?: number; skin?: string } } | null {
  const e = SaveService.load().economy;
  const res = claimDailyCore(e.daily, today(), (id) => ownsSkin(e, id));
  if (!res) return null;
  SaveService.update((d) => {
    d.economy.daily = res.daily;
    if (res.give.coins) d.economy = earn(d.economy, 'coins', res.give.coins);
    if (res.give.hints) d.economy.hints = { ...d.economy.hints, bank: d.economy.hints.bank + res.give.hints };
    if (res.give.skin) d.economy = grantSkin(d.economy, res.give.skin);
    d.log.push({ t: new Date().toISOString(), ev: 'daily_reward', day: res.day, ...(res.give.coins ? { coins: res.give.coins } : {}), ...(res.give.skin ? { item: res.give.skin } : {}) });
  });
  return { day: res.day, reward: res.reward, give: res.give };
}
