// Экономика (сохранение v2): две валюты — монеты и болты. Чистые функции без Phaser, по образцу Glowtrail.
// Баланс хранится как «заработано за всё время» и «потрачено за всё время»: при слиянии двух устройств
// берём максимум каждого счётчика — валюта не дублируется и не пропадает, баланс = разница.

export type Currency = 'coins' | 'bolts';

export interface Economy {
  coinsEarned: number;
  coinsSpent: number;
  boltsEarned: number;
  boltsSpent: number;
  /** За сколько звёзд уровня уже выдана награда (id уровня → звёзды; нет записи — ещё не выдавали). */
  paidStars: Record<string, number>;
}

export function defaultEconomy(): Economy {
  return { coinsEarned: 0, coinsSpent: 0, boltsEarned: 0, boltsSpent: 0, paidStars: {} };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Неотрицательное целое (мусор, NaN, дробь, минус — в 0 или вниз). */
const num = (v: unknown, def = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : def);

/** Экономика из сырых данных любой версии: неизвестное отбрасывается, потрачено не больше заработанного. */
export function normalizeEconomy(raw: unknown): Economy {
  const e = defaultEconomy();
  if (!isObj(raw)) return e;
  e.coinsEarned = num(raw.coinsEarned);
  e.coinsSpent = Math.min(num(raw.coinsSpent), e.coinsEarned);
  e.boltsEarned = num(raw.boltsEarned);
  e.boltsSpent = Math.min(num(raw.boltsSpent), e.boltsEarned);
  if (isObj(raw.paidStars)) for (const [k, v] of Object.entries(raw.paidStars)) if (num(v) > 0) e.paidStars[k] = Math.min(3, num(v));
  return e;
}

/** Слияние двух устройств: счётчики — максимум (потрачено не больше заработанного), выданные звёзды — максимум. */
export function mergeEconomy(local: Economy, cloud: Economy | null): Economy {
  if (!cloud) return local;
  const paidStars: Record<string, number> = { ...cloud.paidStars };
  for (const [k, v] of Object.entries(local.paidStars)) paidStars[k] = Math.max(paidStars[k] ?? 0, v);
  const coinsEarned = Math.max(local.coinsEarned, cloud.coinsEarned);
  const boltsEarned = Math.max(local.boltsEarned, cloud.boltsEarned);
  return {
    coinsEarned,
    coinsSpent: Math.min(coinsEarned, Math.max(local.coinsSpent, cloud.coinsSpent)),
    boltsEarned,
    boltsSpent: Math.min(boltsEarned, Math.max(local.boltsSpent, cloud.boltsSpent)),
    paidStars,
  };
}

/** Сколько валюты сейчас на руках. */
export function balance(e: Economy, c: Currency): number {
  return c === 'coins' ? e.coinsEarned - e.coinsSpent : e.boltsEarned - e.boltsSpent;
}

/** Начислить валюту (неположительное количество ничего не меняет). */
export function earn(e: Economy, c: Currency, amount: number): Economy {
  const n = num(amount);
  if (!n) return e;
  return c === 'coins' ? { ...e, coinsEarned: e.coinsEarned + n } : { ...e, boltsEarned: e.boltsEarned + n };
}

/** Потратить валюту; не хватает — null (ничего не списано). */
export function spend(e: Economy, c: Currency, amount: number): Economy | null {
  const n = num(amount);
  if (balance(e, c) < n) return null;
  return c === 'coins' ? { ...e, coinsSpent: e.coinsSpent + n } : { ...e, boltsSpent: e.boltsSpent + n };
}
