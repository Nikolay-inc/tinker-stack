// Календарь на 7 дней (этап 9.2, по образцу ежедневной награды Glowtrail — DAILY / dailyDay / claimDaily):
// каждый день игры — награда: монеты или подсказки, на 7-й — скин календаря по очереди (CALENDAR_SKINS: енот «Хром»,
// потом золотая покраска машины — этап 11.2), все уже есть — 150 монет.
// Пропустил день — календарь начинается заново; после 7-го — снова с 1-го. Чистые функции без Phaser.

import { CALENDAR_SKINS } from './skins';

export type DailyReward = { coins: number } | { hints: number } | { skins: readonly string[]; orCoins: number };

export const DAILY: readonly DailyReward[] = [
  { coins: 20 },
  { hints: 1 },
  { coins: 30 },
  { hints: 2 },
  { coins: 45 },
  { hints: 3 },
  { skins: CALENDAR_SKINS, orCoins: 150 },
];

export interface DailyState {
  /** Последний день, когда забрана награда (YYYY-MM-DD), и номер этого дня календаря 1–7. */
  lastDay: string;
  streak: number;
}

export const defaultDaily = (): DailyState => ({ lastDay: '', streak: 0 });

function dayDiff(a: string, b: string): number {
  const t = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/** Какой день календаря (1–7) сегодня; null — сегодня награда уже получена. */
export function dailyDay(s: DailyState, today: string): number | null {
  if (s.lastDay === today) return null;
  if (!s.lastDay || dayDiff(s.lastDay, today) !== 1) return 1;
  return (s.streak % 7) + 1;
}

/** Что на самом деле выдаст награда: скин календаря — первый, которого ещё нет; все есть — монеты. */
export function rewardNow(r: DailyReward, ownsSkin: (id: string) => boolean): { coins?: number; hints?: number; skin?: string } {
  if ('coins' in r) return { coins: r.coins };
  if ('hints' in r) return { hints: r.hints };
  const skin = r.skins.find((id) => !ownsSkin(id));
  return skin ? { skin } : { coins: r.orCoins };
}

/** Забрать награду: новое состояние, день и что выдать (скины уже есть — монеты). */
export function claimDailyCore(s: DailyState, today: string, ownsSkin: (id: string) => boolean): { daily: DailyState; day: number; reward: DailyReward; give: { coins?: number; hints?: number; skin?: string } } | null {
  const day = dailyDay(s, today);
  if (day === null) return null;
  const reward = DAILY[day - 1];
  const give = rewardNow(reward, ownsSkin);
  return { daily: { lastDay: today, streak: day }, day, reward, give };
}
