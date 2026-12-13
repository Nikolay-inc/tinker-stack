// Календарь на 7 дней (этап 9.2, по образцу ежедневной награды Glowtrail — DAILY / dailyDay / claimDaily):
// каждый день игры — награда: монеты или подсказки, на 7-й — редкий енот «Хром» (уже есть — 150 монет).
// Пропустил день — календарь начинается заново; после 7-го — снова с 1-го. Чистые функции без Phaser.

export type DailyReward = { coins: number } | { hints: number } | { skin: number; orCoins: number };

/** Редкий енот 7-го дня (id в AVATARS) — только из календаря. */
export const CALENDAR_SKIN = 6;

export const DAILY: readonly DailyReward[] = [
  { coins: 20 },
  { hints: 1 },
  { coins: 30 },
  { hints: 2 },
  { coins: 45 },
  { hints: 3 },
  { skin: CALENDAR_SKIN, orCoins: 150 },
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

/** Забрать награду: новое состояние, день и что выдать (скин уже есть — монеты). */
export function claimDailyCore(s: DailyState, today: string, ownsSkin: (id: number) => boolean): { daily: DailyState; day: number; reward: DailyReward; give: { coins?: number; hints?: number; skin?: number } } | null {
  const day = dailyDay(s, today);
  if (day === null) return null;
  const reward = DAILY[day - 1];
  const give = 'coins' in reward ? { coins: reward.coins } : 'hints' in reward ? { hints: reward.hints } : ownsSkin(reward.skin) ? { coins: reward.orCoins } : { skin: reward.skin };
  return { daily: { lastDay: today, streak: day }, day, reward, give };
}
