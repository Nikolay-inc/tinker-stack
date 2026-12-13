// «Смена из 14 заказов» (этап 9.3, по образцу «Тропы из 14 фонарей» — trail.ts Glowtrail): каждый день — свой
// «заказ дня» (уровень); пройденный день закрывает бланк смены. Смена — две недели с понедельника по воскресенье
// следующей недели (по местной дате, одинаково для всех — от PERIOD_EPOCH). Награды — за число закрытых дней
// в смене (не обязательно подряд): 3, 6 и 14, каждая — один раз за смену. Новая смена — бланки чистые, награды
// остались. Серии и «заморозки» Glowtrail здесь нет: дни подряд считает профиль (dayStreak).
// Чистые функции без Phaser; запись в сохранение и лог — src/shift.ts, окно — src/ui/shiftPanel.ts.
// Дни хранятся множеством: слияние устройств — объединение, пройти один день дважды нельзя.

export interface ShiftState {
  /** Закрытые дни (YYYY-MM-DD), по возрастанию. */
  done: string[];
  /** Полученные награды смен: начало смены (понедельник) → пороги (3, 6, 14). */
  claims: Record<string, number[]>;
  /** Заказ дня: на какой день и с какого уровня он собран (тот же весь день, даже если игрок прошёл дальше). */
  pick: { day: string; levelId: number } | null;
}

export const defaultShift = (): ShiftState => ({ done: [], claims: {}, pick: null });

export const PERIOD_DAYS = 14;
/** Начало первой смены — понедельник. */
export const PERIOD_EPOCH = '2026-11-30';
export const MILESTONES = [3, 6, 14] as const;
export type Milestone = (typeof MILESTONES)[number];
/** Награды (в модели экономики — тоже). */
/** Монеты за заказ дня — по миру (подобраны под «хвост» экономики, npm run sim-economy). */
export const SHIFT_COINS: Record<'garage' | 'scrapyard' | 'factory', number> = { garage: 10, scrapyard: 12, factory: 15 };
/** Награды порогов смены: 3 — подсказки, 6 — монеты, 14 — монеты и болты. */
export const MILESTONE_REWARD: Record<Milestone, { coins?: number; hints?: number; bolts?: number }> = {
  3: { hints: 2 },
  6: { coins: 40 },
  14: { coins: 100, bolts: 6 },
};

/** Сколько смен помним полученные награды и сколько дней — закрытые дни. */
const CLAIMS_KEEP = 8;
const DAYS_KEEP = 400;

// --- даты (YYYY-MM-DD; арифметика по календарю, переход на летнее время не мешает)

export function dayNum(day: string): number {
  return Math.round(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86_400_000);
}
export function dayFromNum(n: number): string {
  const d = new Date(n * 86_400_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
export const addDays = (day: string, n: number) => dayFromNum(dayNum(day) + n);
export const isValidDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayFromNum(dayNum(s)) === s;

/** Начало смены, в которую попадает день (понедельник). */
export function periodStart(day: string): string {
  const n = dayNum(day) - dayNum(PERIOD_EPOCH);
  return addDays(PERIOD_EPOCH, Math.floor(n / PERIOD_DAYS) * PERIOD_DAYS);
}

/** 14 дней смены по порядку (Пн … Вс, Пн … Вс). */
export const periodDays = (start: string) => Array.from({ length: PERIOD_DAYS }, (_, i) => addDays(start, i));

/** Сколько дней до конца смены, считая сегодняшний. */
export const daysLeft = (today: string) => dayNum(periodStart(today)) + PERIOD_DAYS - dayNum(today);

/** Сколько дней закрыто в смене дня today (не позже today). */
export function closedCount(s: ShiftState, today: string): number {
  const start = periodStart(today);
  return s.done.filter((d) => d >= start && d <= today).length;
}

export const doneOn = (s: ShiftState, day: string) => s.done.includes(day);

/** Пороги, которых достигли, но награду ещё не получили. */
export function pendingMilestones(s: ShiftState, today: string): Milestone[] {
  const got = new Set(s.claims[periodStart(today)] ?? []);
  const n = closedCount(s, today);
  return MILESTONES.filter((m) => n >= m && !got.has(m));
}

const sortDays = (xs: Iterable<string>) => [...new Set(xs)].filter(isValidDay).sort().slice(-DAYS_KEEP);
const sortClaims = (c: Record<string, number[]>) => {
  const keys = Object.keys(c).filter(isValidDay).sort().slice(-CLAIMS_KEEP);
  return Object.fromEntries(keys.map((k) => [k, [...new Set(c[k].filter((m) => (MILESTONES as readonly number[]).includes(m)))].sort((a, b) => a - b)]));
};

export function normalizeShift(raw: unknown): ShiftState {
  const s = defaultShift();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return s;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.done)) s.done = sortDays(r.done as string[]);
  if (typeof r.claims === 'object' && r.claims !== null && !Array.isArray(r.claims)) {
    const c: Record<string, number[]> = {};
    for (const [k, v] of Object.entries(r.claims as Record<string, unknown>)) if (Array.isArray(v)) c[k] = v.filter((x): x is number => typeof x === 'number');
    s.claims = sortClaims(c);
  }
  const p = r.pick as Record<string, unknown> | null | undefined;
  if (p && isValidDay(p.day) && typeof p.levelId === 'number' && Number.isInteger(p.levelId)) s.pick = { day: p.day, levelId: p.levelId };
  return s;
}

/** Слияние устройств: закрытые дни и награды — объединение, заказ дня — более поздний. */
export function mergeShift(a: ShiftState, b: ShiftState): ShiftState {
  const claims: Record<string, number[]> = { ...a.claims };
  for (const [k, v] of Object.entries(b.claims)) claims[k] = [...(claims[k] ?? []), ...v];
  const pick = !a.pick ? b.pick : !b.pick ? a.pick : a.pick.day >= b.pick.day ? a.pick : b.pick;
  return { done: sortDays([...a.done, ...b.done]), claims: sortClaims(claims), pick: pick ? { ...pick } : null };
}

export interface ShiftWin {
  state: ShiftState;
  /** Номер закрытого дня в смене (1–14) и достигнутые этим пороги (уже отмечены полученными). */
  count: number;
  milestones: Milestone[];
}

/** Заказ дня пройден. null — сегодня уже закрыт (награда — только за первое прохождение дня). */
export function completeShift(s: ShiftState, today: string): ShiftWin | null {
  if (doneOn(s, today)) return null;
  const state: ShiftState = { ...s, done: sortDays([...s.done, today]) };
  const milestones = pendingMilestones(state, today);
  const period = periodStart(today);
  if (milestones.length) state.claims = sortClaims({ ...state.claims, [period]: [...(state.claims[period] ?? []), ...milestones] });
  return { state, count: closedCount(state, today), milestones };
}

/** Номер дня от начала смен (1, 2, …) — подпись «Заказ дня №N» и зерно перестановки. */
export const shiftNumber = (day: string) => dayNum(day) - dayNum(PERIOD_EPOCH) + 1;
