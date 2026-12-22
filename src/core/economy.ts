// Экономика (сохранение v3): две валюты — монеты и болты. Чистые функции без Phaser, по образцу Glowtrail.
//
// Монеты копятся: «заработано за всё время» и «потрачено за всё время», баланс — разница; при слиянии двух устройств
// берём максимум каждого счётчика — валюта не дублируется и не пропадает. За победу: первое прохождение — 10 + 5
// за звезду, переигровка — 5 за каждую новую звезду, повтор без улучшения — 6 → 3 → 1 → 0 монет в день.
//
// Болты не хранятся: они считаются из лучших результатов уровней (2 за звезду) плюс бонусные (на будущее — награды
// мастерской и заданий) минус потраченные. Поэтому переигровка добавляет только разницу, а слияние с облаком
// не может «удвоить» болты.
//
// Подсказки (v6, как в Glowtrail): 3 бесплатные в день (день — местный, счётчик freeUsed за freeDay) и запас bank
// (3 у нового игрока, покупка — 30 монет за штуку). Сначала тратятся бесплатные, потом запас. На уровнях обучения
// (1–10) подсказка бесплатна и без лимита — это решает игра, а не экономика.
//
// Прокачка бустеров (v5, окно «Инструменты»): хранится только уровень каждого бустера, потраченные монеты считаются
// из уровней (upgradesCoins) — слияние устройств берёт максимум уровня и не теряет и не удваивает монеты.
//
// Мастерская (v4, src/core/workshop.ts) тоже не ведёт счётчиков трат: потраченное на постройки, дороги и украшения
// считается из её состояния, а репутация добавляет болты.

import { defaultDaily, type DailyState } from './calendar';
import { defaultOrders, mergeOrders, normalizeOrders, type OrdersState } from './orders';
import { defaultShift, mergeShift, normalizeShift, type ShiftState } from './shift';
import { settleDecor } from './decor';
import { defaultShop, mergeShop, normalizeShop, type ShopState } from './shop';
import { defaultStyle, mergeStyle, normalizeStyle, type StyleState } from './skins';
import { defaultWorkshop, mergeWorkshop, normalizeWorkshop, reputationBolts, workshopBolts, workshopCoins, type Workshop } from './workshop';
import { UPGRADE_PRICES, UPGRADE_VALUES, UPGRADES, type UpgradeId } from './workshopData';

export type Currency = 'coins' | 'bolts';

export interface Economy {
  coinsEarned: number;
  coinsSpent: number;
  /** Болты сверх заработанных звёздами (награды, не связанные с уровнями). */
  boltsBonus: number;
  boltsSpent: number;
  /** За сколько звёзд уровня уже выданы монеты (id уровня → звёзды; нет записи — уровень ещё не проходили). */
  paidStars: Record<string, number>;
  /** Повторы уровней без улучшения за день: награда убывает 6 → 3 → 1 → 0, сброс раз в сутки. */
  replays: { day: string; counts: Record<string, number> };
  /** Мастерская: постройки, дороги, украшения, машина мечты, награды испытаний. */
  workshop: Workshop;
  /** Прокачка бустеров: уровень каждого (0 — не куплено), см. UPGRADE_VALUES. */
  upgrades: Record<UpgradeId, number>;
  /** Подсказки: запас и сколько бесплатных потрачено в день freeDay. */
  hints: { bank: number; freeDay: string; freeUsed: number };
  /** Календарь на 7 дней (v8, src/core/calendar.ts): последний день награды и её номер. */
  daily: DailyState;
  /** Еноты, полученные не за звёзды (календарь — v8, одежда енота из магазина — этап 11.2). */
  skins: number[];
  /** «Смена из 14 заказов» (v9, src/core/shift.ts): закрытые дни, награды смен, заказ дня. */
  shift: ShiftState;
  /** Заказы клиентов (v10, src/core/orders.ts): заказы дня и недели, очки репутации за заказы. */
  orders: OrdersState;
  /** Покупки и реклама (v12, src/core/shop.ts): «Без рекламы», стартовый набор, транзакции, счётчики роликов. */
  shop: ShopState;
  /** Скины (v13, src/core/skins.ts): купленные и надетые детали, стеллаж, лампа, машина (одежда енота — skins). */
  style: StyleState;
}

/** Подсказки: запас у нового игрока, бесплатных в день, цена одной в монетах. */
export const START_HINTS = 3;
export const FREE_HINTS_PER_DAY = 3;
export const HINT_PRICE = 30;

const noUpgrades = (): Record<UpgradeId, number> => ({ magnet: 0, shelf: 0, key: 0 });
const maxLevel = (id: UpgradeId) => UPGRADE_VALUES[id].length - 1;

/** Монеты за первое прохождение и за каждую звезду. */
export const FIRST_WIN_COINS = 10;
export const COINS_PER_STAR = 5;
/** Монеты за повтор уровня без улучшения: 1-й, 2-й, 3-й, дальше — за день. */
export const REPLAY_COINS: readonly number[] = [6, 3, 1, 0];
/** Болтов за звезду (по лучшему результату уровня). */
export const BOLTS_PER_STAR = 2;

export function defaultEconomy(): Economy {
  return { coinsEarned: 0, coinsSpent: 0, boltsBonus: 0, boltsSpent: 0, paidStars: {}, replays: { day: '', counts: {} }, workshop: defaultWorkshop(), upgrades: noUpgrades(), hints: { bank: START_HINTS, freeDay: '', freeUsed: 0 }, daily: defaultDaily(), skins: [], shift: defaultShift(), orders: defaultOrders(), shop: defaultShop(), style: defaultStyle() };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Неотрицательное целое (мусор, NaN, дробь, минус — в 0 или вниз). */
const num = (v: unknown, def = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : def);

/** Местный день «ГГГГ-ММ-ДД» — граница сброса повторов. */
export function localDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Болты, заработанные звёздами: 2 за каждую звезду лучшего результата уровня. */
export function boltsOfStars(stars: Record<string | number, number>): number {
  return Object.values(stars).reduce((n, s) => n + BOLTS_PER_STAR * Math.min(3, num(s)), 0);
}

/**
 * Экономика из сырых данных любой версии: неизвестное отбрасывается, монет потрачено не больше заработанного.
 * У v2 болты хранились счётчиком boltsEarned — он становится бонусом (в v2 болты ещё нигде не начислялись).
 */
export function normalizeEconomy(raw: unknown): Economy {
  const e = defaultEconomy();
  if (!isObj(raw)) return e;
  e.coinsEarned = num(raw.coinsEarned);
  e.coinsSpent = Math.min(num(raw.coinsSpent), e.coinsEarned);
  e.boltsBonus = num(raw.boltsBonus ?? raw.boltsEarned);
  e.boltsSpent = num(raw.boltsSpent);
  if (isObj(raw.paidStars)) for (const [k, v] of Object.entries(raw.paidStars)) if (num(v) > 0) e.paidStars[k] = Math.min(3, num(v));
  if (isObj(raw.replays) && typeof raw.replays.day === 'string' && isObj(raw.replays.counts)) {
    e.replays.day = raw.replays.day;
    for (const [k, v] of Object.entries(raw.replays.counts)) if (num(v) > 0) e.replays.counts[k] = num(v);
  }
  if (isObj(raw.upgrades)) for (const id of UPGRADES) e.upgrades[id] = Math.min(maxLevel(id), num(raw.upgrades[id]));
  if (isObj(raw.hints))
    e.hints = {
      bank: num(raw.hints.bank, START_HINTS),
      freeDay: typeof raw.hints.freeDay === 'string' ? raw.hints.freeDay : '',
      freeUsed: Math.min(FREE_HINTS_PER_DAY, num(raw.hints.freeUsed)),
    };
  if (isObj(raw.daily) && typeof raw.daily.lastDay === 'string' && /^(\d{4}-\d{2}-\d{2})?$/.test(raw.daily.lastDay))
    e.daily = { lastDay: raw.daily.lastDay, streak: Math.min(7, num(raw.daily.streak)) };
  e.shift = normalizeShift(raw.shift);
  e.orders = normalizeOrders(raw.orders);
  e.workshop = normalizeWorkshop(raw.workshop, e.orders.points);
  e.shop = normalizeShop(raw.shop);
  // Премиум-украшение стоит, только пока оно куплено.
  e.workshop.decor = settleDecor(e.workshop.decor, e.shop.decor);
  e.style = normalizeStyle(raw.style);
  if (Array.isArray(raw.skins)) e.skins = [...new Set(raw.skins.filter((x): x is number => Number.isInteger(x) && x >= 0))];
  return e;
}

/** Слияние двух устройств: счётчики и выданные звёзды — максимум; повторы — за более поздний день (в один день — максимум). */
export function mergeEconomy(local: Economy, cloud: Economy | null): Economy {
  if (!cloud) return local;
  const paidStars: Record<string, number> = { ...cloud.paidStars };
  for (const [k, v] of Object.entries(local.paidStars)) paidStars[k] = Math.max(paidStars[k] ?? 0, v);
  const coinsEarned = Math.max(local.coinsEarned, cloud.coinsEarned);
  let replays = local.replays.day >= cloud.replays.day ? local.replays : cloud.replays;
  if (local.replays.day === cloud.replays.day) {
    const counts: Record<string, number> = { ...cloud.replays.counts };
    for (const [k, v] of Object.entries(local.replays.counts)) counts[k] = Math.max(counts[k] ?? 0, v);
    replays = { day: local.replays.day, counts };
  }
  return {
    coinsEarned,
    coinsSpent: Math.min(coinsEarned, Math.max(local.coinsSpent, cloud.coinsSpent)),
    boltsBonus: Math.max(local.boltsBonus, cloud.boltsBonus),
    boltsSpent: Math.max(local.boltsSpent, cloud.boltsSpent),
    paidStars,
    replays: { day: replays.day, counts: { ...replays.counts } },
    workshop: mergeWorkshop(local.workshop, cloud.workshop),
    upgrades: Object.fromEntries(UPGRADES.map((id) => [id, Math.max(local.upgrades[id], cloud.upgrades[id])])) as Record<UpgradeId, number>,
    hints: mergeHints(local.hints, cloud.hints),
    // Календарь — по более позднему дню награды, редкие еноты — объединение.
    daily: { ...(local.daily.lastDay >= cloud.daily.lastDay ? local.daily : cloud.daily) },
    skins: [...new Set([...local.skins, ...cloud.skins])],
    shift: mergeShift(local.shift, cloud.shift),
    orders: mergeOrders(local.orders, cloud.orders),
    shop: mergeShop(local.shop, cloud.shop),
    style: mergeStyle(local.style, cloud.style),
  };
}

/** Подсказки двух устройств: запас — максимум, бесплатные за день — по более позднему дню (в один день — максимум). */
function mergeHints(a: Economy['hints'], b: Economy['hints']): Economy['hints'] {
  const later = a.freeDay >= b.freeDay ? a : b;
  const freeUsed = a.freeDay === b.freeDay ? Math.max(a.freeUsed, b.freeUsed) : later.freeUsed;
  return { bank: Math.max(a.bank, b.bank), freeDay: later.freeDay, freeUsed };
}

/** Сколько валюты сейчас на руках. Для болтов нужны лучшие звёзды уровней (progress.stars). */
export function balance(e: Economy, c: Currency, stars: Record<string | number, number> = {}): number {
  // Не меньше нуля — на случай несогласованных данных после слияния устройств.
  // Репутация (болты за уровни и ступени) считается из мастерской и очков заказов — не хранится.
  if (c === 'coins') return Math.max(0, e.coinsEarned - e.coinsSpent - workshopCoins(e.workshop) - upgradesCoins(e.upgrades));
  return Math.max(0, boltsOfStars(stars) + e.boltsBonus + reputationBolts(e.workshop, e.orders.points) - e.boltsSpent - workshopBolts(e.workshop));
}

/** Начислить валюту (неположительное количество ничего не меняет). Болты — в бонус. */
export function earn(e: Economy, c: Currency, amount: number): Economy {
  const n = num(amount);
  if (!n) return e;
  return c === 'coins' ? { ...e, coinsEarned: e.coinsEarned + n } : { ...e, boltsBonus: e.boltsBonus + n };
}

/** Потратить валюту; не хватает — null (ничего не списано). */
export function spend(e: Economy, c: Currency, amount: number, stars: Record<string | number, number> = {}): Economy | null {
  const n = num(amount);
  if (balance(e, c, stars) < n) return null;
  return c === 'coins' ? { ...e, coinsSpent: e.coinsSpent + n } : { ...e, boltsSpent: e.boltsSpent + n };
}

// ---------------------------------------------------------------------------
// Прокачка бустеров (окно «Инструменты»)

/** Что даёт прокачка сейчас: заряды магнита, места запасной полки, ключи. */
export const upgradeValue = (e: Economy, id: UpgradeId) => UPGRADE_VALUES[id][e.upgrades[id]];
/** Цена следующего уровня; null — прокачано до конца. */
export const upgradePrice = (e: Economy, id: UpgradeId): number | null => UPGRADE_PRICES[id][e.upgrades[id]] ?? null;

/** Монеты, потраченные на прокачку (из уровней). */
export function upgradesCoins(u: Record<UpgradeId, number>): number {
  let n = 0;
  for (const id of UPGRADES) for (let k = 0; k < u[id]; k++) n += UPGRADE_PRICES[id][k] ?? 0;
  return n;
}

export function buyUpgrade(e: Economy, id: UpgradeId): Economy | 'maxed' | 'notEnoughCoins' {
  const price = upgradePrice(e, id);
  if (price === null) return 'maxed';
  if (balance(e, 'coins') < price) return 'notEnoughCoins';
  return { ...e, upgrades: { ...e.upgrades, [id]: e.upgrades[id] + 1 } };
}

/** Бустеры на попытку по прокачке (initialState их ещё сверяет с уровнем). */
export function boostersOf(e: Economy): { magnets: number; spare: number; keys: number } {
  return { magnets: upgradeValue(e, 'magnet'), spare: upgradeValue(e, 'shelf'), keys: upgradeValue(e, 'key') };
}

// ---------------------------------------------------------------------------
// Подсказки

/** Бесплатных подсказок осталось на сегодня (today — localDay). */
export function freeHintsLeft(e: Economy, today: string): number {
  return e.hints.freeDay === today ? Math.max(0, FREE_HINTS_PER_DAY - e.hints.freeUsed) : FREE_HINTS_PER_DAY;
}

/** Всего подсказок можно взять сейчас: бесплатные на сегодня и запас. */
export const hintsAvailable = (e: Economy, today: string) => freeHintsLeft(e, today) + e.hints.bank;

/** Потратить подсказку: сначала бесплатную на сегодня, потом из запаса; нет ни одной — null. */
export function useHint(e: Economy, today: string): { e: Economy; from: 'free' | 'bank' } | null {
  if (freeHintsLeft(e, today) > 0) {
    const used = e.hints.freeDay === today ? e.hints.freeUsed + 1 : 1;
    return { e: { ...e, hints: { ...e.hints, freeDay: today, freeUsed: used } }, from: 'free' };
  }
  if (e.hints.bank > 0) return { e: { ...e, hints: { ...e.hints, bank: e.hints.bank - 1 } }, from: 'bank' };
  return null;
}

/** Купить подсказку в запас за монеты; не хватает — null. */
export function buyHint(e: Economy): Economy | null {
  const paid = spend(e, 'coins', HINT_PRICE);
  return paid && { ...paid, hints: { ...paid.hints, bank: paid.hints.bank + 1 } };
}

// ---------------------------------------------------------------------------
// Награда за победу

/** Монеты за победу с улучшением: первое прохождение — 10 + 5 за звезду, переигровка — 5 за каждую новую звезду. */
export function coinsForWin(paid: number | undefined, stars: number): number {
  if (paid === undefined) return FIRST_WIN_COINS + COINS_PER_STAR * stars;
  return COINS_PER_STAR * Math.max(0, stars - paid);
}

/** Сколько монет даст следующий повтор уровня без улучшения сегодня. */
export function replayCoinsNext(e: Economy, levelId: string, today: string): number {
  const n = e.replays.day === today ? (e.replays.counts[levelId] ?? 0) : 0;
  return REPLAY_COINS[Math.min(n, REPLAY_COINS.length - 1)];
}

export type WinKind = 'first' | 'better' | 'replay';

export interface WinReward {
  economy: Economy;
  coins: number;
  /** Новые болты: 2 за каждую звезду сверх прежнего лучшего результата. */
  bolts: number;
  kind: WinKind;
}

/**
 * Победа на уровне: монеты (первое прохождение, новые звёзды или убывающий повтор) и прирост болтов.
 * best — прежний лучший результат уровня (звёзды из progress), stars — звёзды этой победы.
 */
export function applyWin(e: Economy, levelId: string, stars: number, best: number, today: string): WinReward {
  const paid = e.paidStars[levelId];
  const bolts = BOLTS_PER_STAR * Math.max(0, stars - best);
  if (paid === undefined || stars > paid) {
    const coins = coinsForWin(paid, stars);
    return { economy: { ...e, coinsEarned: e.coinsEarned + coins, paidStars: { ...e.paidStars, [levelId]: Math.max(paid ?? 0, stars) } }, coins, bolts, kind: paid === undefined ? 'first' : 'better' };
  }
  const coins = replayCoinsNext(e, levelId, today);
  const counts = e.replays.day === today ? { ...e.replays.counts } : {};
  counts[levelId] = (counts[levelId] ?? 0) + 1;
  return { economy: { ...e, coinsEarned: e.coinsEarned + coins, replays: { day: today, counts } }, coins, bolts, kind: 'replay' };
}

/** Сколько ещё можно получить за уровень, доведя его до 3 звёзд: монеты и болты (для подсказок «где заработать»). */
export function improveReward(stars: number): { coins: number; bolts: number } {
  const left = Math.max(0, 3 - stars);
  return { coins: COINS_PER_STAR * left, bolts: BOLTS_PER_STAR * left };
}

export interface Improve {
  /** Номер уровня. */
  num: number;
  coins: number;
  bolts: number;
  /** Новый (ещё не пройденный) уровень. */
  fresh: boolean;
}

/**
 * Где заработать (для окон «Не хватает…» и «Где заработать»): пройденные уровни, где меньше 3 звёзд, — сначала
 * с наибольшей наградой, при равенстве — ранние; если мест не хватило — следующий непройденный открытый уровень.
 * levels — номера готовых уровней по порядку.
 */
export function improveSuggestions(levels: number[], p: { stars: Record<number, number>; skipped: Record<number, boolean>; unlocked: number }, limit = 2): Improve[] {
  const out: Improve[] = [];
  for (const num of levels) {
    const stars = p.stars[num] ?? 0;
    if (stars > 0 && stars < 3) out.push({ num, ...improveReward(stars), fresh: false });
  }
  out.sort((a, b) => b.coins - a.coins || a.num - b.num);
  const res = out.slice(0, limit);
  const next = levels.find((n) => n <= p.unlocked && !(p.stars[n] > 0) && !p.skipped[n]);
  if (next !== undefined && res.length < limit) res.push({ num: next, coins: FIRST_WIN_COINS + 3 * COINS_PER_STAR, bolts: 3 * BOLTS_PER_STAR, fresh: true });
  return res;
}
