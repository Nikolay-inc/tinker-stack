// Каталог украшений (Украшения 2.0, версия 1.1) и правила расстановки — чистые функции без Phaser.
//
// Украшение не привязано к месту: купленное лежит на складе, ставится в любой район на любое свободное место своего
// вида, переставляется и убирается бесплатно. За монеты и болты — сколько угодно штук, премиум (реальные деньги) —
// один раз и ставится без ограничений. Состояние — economy.workshop.decor (Decor), владение премиумом —
// economy.shop.decor (транзакции стора). Места дворов — decorPlaces.ts.

import { OLD_SLOTS, DECOR_PLACES, placeKind, PLACES, placesOf, type PlaceKind } from './decorPlaces';
import { DISTRICTS, OLD_DECOR_SLOTS, oldDecorPrice, oldDecorType, oldDecorVariants, type DistrictId, type OldDecorType } from './workshopData';

export type DecorCategory = 'green' | 'light' | 'flags' | 'retro';
export const DECOR_CATEGORIES: readonly DecorCategory[] = ['green', 'light', 'flags', 'retro'];

export interface DecorItem {
  id: string;
  category: DecorCategory;
  /** На какие места подходит; первый — основной (размер рисунка — по нему). */
  fits: readonly PlaceKind[];
  coins?: number;
  bolts?: number;
  /** Товар стора (без префикса bundle id) — только у премиума. */
  product?: DecorProduct;
}

export const DECOR_PRODUCTS = ['decor_lights_arch', 'decor_retro_jukebox', 'decor_neon_arch', 'decor_tyre_fountain', 'decor_gold_car', 'decor_rocket_garage'] as const;
export type DecorProduct = (typeof DECOR_PRODUCTS)[number];

/** Малое можно поставить и на большое место, большое на малое — нет. */
const SMALL: readonly PlaceKind[] = ['small', 'large'];
const LARGE: readonly PlaceKind[] = ['large'];
const ROAD: readonly PlaceKind[] = ['road'];
const it = (id: string, category: DecorCategory, fits: readonly PlaceKind[], price: Pick<DecorItem, 'coins' | 'bolts' | 'product'>): DecorItem => ({ id, category, fits, ...price });

/** Каталог по порядку показа: обычные по категориям, премиум — в конце. Цены — вместе с npm run sim-economy. */
export const DECOR: readonly DecorItem[] = [
  it('plant_tyre_bed', 'green', SMALL, { coins: 15 }),
  it('plant_tyre_bed_2', 'green', SMALL, { coins: 20 }),
  it('plant_tyre_bed_3', 'green', SMALL, { coins: 25 }),
  it('plant_tyre_bed_4', 'green', SMALL, { coins: 30 }),
  it('plant_pot', 'green', SMALL, { coins: 20 }),
  it('plant_bush', 'green', LARGE, { coins: 15 }),
  it('plant_barrel_palm', 'green', LARGE, { bolts: 4 }),
  it('plant_flower_car', 'green', LARGE, { bolts: 6 }),
  // Варианты машины — часть за монеты: болты конечны, а монетам после уровня 90 нужны траты.
  it('plant_flower_car_2', 'green', LARGE, { coins: 90 }),
  it('plant_flower_car_3', 'green', LARGE, { bolts: 7 }),
  it('plant_flower_car_4', 'green', LARGE, { coins: 120 }),
  it('light_lamp', 'light', SMALL, { coins: 30 }),
  it('light_bulbs_road', 'light', ROAD, { coins: 55 }),
  it('light_neon_sign', 'light', LARGE, { bolts: 6 }),
  it('light_fire_barrel', 'light', SMALL, { bolts: 3 }),
  it('flag_bunting_road', 'flags', ROAD, { coins: 25 }),
  it('flag_banner_road', 'flags', ROAD, { bolts: 5 }),
  it('sign_arrow', 'flags', SMALL, { coins: 10 }),
  it('sign_retro_board', 'flags', LARGE, { coins: 55 }),
  it('retro_cone_set', 'retro', SMALL, { coins: 10 }),
  it('retro_bench', 'retro', SMALL, { coins: 25 }),
  it('retro_soda', 'retro', LARGE, { bolts: 5 }),
  it('retro_pump', 'retro', LARGE, { bolts: 5 }),
  it('prem_lights_arch', 'light', ROAD, { product: 'decor_lights_arch' }),
  it('prem_retro_jukebox', 'retro', LARGE, { product: 'decor_retro_jukebox' }),
  it('prem_neon_arch', 'light', ROAD, { product: 'decor_neon_arch' }),
  it('prem_tyre_fountain', 'green', LARGE, { product: 'decor_tyre_fountain' }),
  it('prem_gold_car', 'retro', LARGE, { product: 'decor_gold_car' }),
  it('prem_rocket_garage', 'flags', LARGE, { product: 'decor_rocket_garage' }),
];
const BY_ID = new Map(DECOR.map((d) => [d.id, d]));
export const decorItem = (id: string): DecorItem | undefined => BY_ID.get(id);
export const isPremiumDecor = (id: string) => !!BY_ID.get(id)?.product;
export const decorOfProduct = (key: string): DecorItem | undefined => DECOR.find((d) => d.product === key);
export const PREMIUM_DECOR = DECOR.filter((d) => d.product);

/** Вкладки каталога: всё, премиум и категории (премиум виден и в своей тематической). */
export type DecorTab = 'all' | 'premium' | DecorCategory;
export const DECOR_TABS: readonly DecorTab[] = ['all', 'premium', ...DECOR_CATEGORIES];
export const decorOfTab = (tab: DecorTab): DecorItem[] => DECOR.filter((d) => tab === 'all' || (tab === 'premium' ? !!d.product : d.category === tab));

export const decorPrice = (d: DecorItem): { currency: 'coins' | 'bolts'; amount: number } | null => (d.coins ? { currency: 'coins', amount: d.coins } : d.bolts ? { currency: 'bolts', amount: d.bolts } : null);

/** Монеты за самое простое украшение на каждом месте района — цель «украшено всё» модели экономики. */
export const simplestDecorPrices = (): number[] =>
  Array.from({ length: PLACES }, (_, slot) => Math.min(...DECOR.filter((d) => d.coins && d.fits[0] === placeKind(slot)).map((d) => d.coins!)));

// ---------------------------------------------------------------------------
// Состояние

export interface Decor {
  /** Склад и карта вместе: сколько штук куплено за монеты и болты (id → число). */
  bought: Record<string, number>;
  /**
   * Покупки до 1.1 — «район:слот:вариант»: каждая стала новым украшением (legacyId). Хранятся как были: потраченное
   * считается по старым ценам, и баланс после переноса не меняется, а слияние устройств — объединение.
   */
  legacy: string[];
  /** Что стоит: район → номер места → id. */
  placed: Record<string, Record<string, string>>;
  /** Что развёрнуто (отражено по горизонтали): район → номера мест. */
  flipped: Record<string, number[]>;
}
export const defaultDecor = (): Decor => ({ bought: {}, legacy: [], placed: {}, flipped: {} });

/** Больше стольких купленных репутацию не растят: иначе болты можно бесконечно менять на дешёвые конусы. */
export const DECOR_REP_MAX = 72;

const legacyCount = (d: Decor, id: string) => d.legacy.reduce((n, k) => n + Number(legacyId(k) === id), 0);
/** Сколько штук у игрока (премиум — без счёта, владение — shop.decor). */
export const decorCount = (d: Decor, id: string) => (d.bought[id] ?? 0) + legacyCount(d, id);
/** Сколько стоит на карте (во всех районах). */
export const decorPlacedCount = (d: Decor, id: string) => Object.values(d.placed).reduce((n, m) => n + Object.values(m).filter((x) => x === id).length, 0);
/** Есть что поставить без покупки. */
export const decorInStock = (d: Decor, id: string, premium: readonly string[]) => (isPremiumDecor(id) ? premium.includes(id) : decorCount(d, id) > decorPlacedCount(d, id));
export const decorAt = (d: Decor, district: DistrictId, slot: number): string | null => d.placed[district]?.[slot] ?? null;
/** Украшение на этом месте развёрнуто в другую сторону. */
export const decorFlipped = (d: Decor, district: DistrictId, slot: number) => !!d.flipped[district]?.includes(slot);
export const decorFits = (id: string, slot: number) => slot >= 0 && slot < PLACES && !!BY_ID.get(id)?.fits.includes(placeKind(slot));
/** Свободные места района, куда подходит украшение. */
export const freePlaces = (d: Decor, district: DistrictId, id: string): number[] =>
  Array.from({ length: PLACES }, (_, s) => s).filter((s) => decorFits(id, s) && !decorAt(d, district, s));

/** Очки репутации за украшения: старые — все, новые — пока всего не больше DECOR_REP_MAX. */
export function decorRep(d: Decor): number {
  const n = Object.values(d.bought).reduce((a, b) => a + b, 0);
  return d.legacy.length + Math.min(n, Math.max(0, DECOR_REP_MAX - d.legacy.length));
}

/** Потрачено на украшения. */
export function decorSpent(d: Decor, currency: 'coins' | 'bolts'): number {
  let sum = 0;
  for (const [id, n] of Object.entries(d.bought)) sum += (BY_ID.get(id)?.[currency] ?? 0) * n;
  for (const key of d.legacy) {
    const [dist, , v] = key.split(':');
    const p = oldDecorPrice(dist as DistrictId, Number(v));
    if (p.currency === currency) sum += p.amount;
  }
  return sum;
}

export type PlaceError = 'bad' | 'locked' | 'unfit' | 'taken' | 'notOwned' | 'notEnoughCoins' | 'notEnoughBolts';
export interface PlaceResult {
  decor: Decor;
  bought: { currency: 'coins' | 'bolts'; amount: number } | null;
}

const withPlace = (d: Decor, district: string, slot: number, id: string | null, flip = false): Decor => {
  const m = { ...d.placed[district] };
  if (id) m[slot] = id;
  else delete m[slot];
  const { [district]: was = [], ...flipped } = d.flipped;
  const now = was.filter((s) => s !== slot);
  if (id && flip) now.push(slot);
  if (now.length) flipped[district] = now;
  return { ...d, placed: { ...d.placed, [district]: m }, flipped };
};

/**
 * Поставить украшение: есть на складе (или премиум куплен) — бесплатно, иначе купить ещё одно. На занятое место —
 * только с replace («Заменить»): прежнее уходит на склад.
 */
export function placeDecor(
  d: Decor,
  district: DistrictId,
  slot: number,
  id: string,
  have: { coins: number; bolts: number; premium: readonly string[] },
  open: readonly DistrictId[],
  replace = false,
): PlaceResult | PlaceError {
  const item = BY_ID.get(id);
  if (!item || !Number.isInteger(slot) || slot < 0 || slot >= PLACES) return 'bad';
  if (!open.includes(district)) return 'locked';
  if (!decorFits(id, slot)) return 'unfit';
  if (decorAt(d, district, slot) && !replace) return 'taken';
  // При замене прежнее сначала уходит на склад (то же самое украшение встаёт обратно, а не покупается второй раз).
  const base = withPlace(d, district, slot, null);
  if (decorInStock(base, id, have.premium)) return { decor: withPlace(base, district, slot, id), bought: null };
  const price = decorPrice(item);
  if (!price) return 'notOwned';
  if (have[price.currency] < price.amount) return price.currency === 'coins' ? 'notEnoughCoins' : 'notEnoughBolts';
  const next = { ...base, bought: { ...base.bought, [id]: (base.bought[id] ?? 0) + 1 } };
  return { decor: withPlace(next, district, slot, id), bought: price };
}

/** Переставить на свободное место того же района (развёрнутое остаётся развёрнутым). */
export function moveDecor(d: Decor, district: DistrictId, from: number, to: number): Decor | PlaceError {
  const id = decorAt(d, district, from);
  if (!id) return 'bad';
  if (!decorFits(id, to)) return 'unfit';
  if (from !== to && decorAt(d, district, to)) return 'taken';
  return withPlace(withPlace(d, district, from, null), district, to, id, decorFlipped(d, district, from));
}

/** Развернуть стоящее украшение в другую сторону; бесплатно и сколько угодно раз. */
export function flipDecor(d: Decor, district: DistrictId, slot: number): Decor | null {
  const id = decorAt(d, district, slot);
  return id ? withPlace(d, district, slot, id, !decorFlipped(d, district, slot)) : null;
}

/** Убрать на склад: украшение остаётся у игрока. */
export const storeDecor = (d: Decor, district: DistrictId, slot: number): Decor => withPlace(d, district, slot, null);

// ---------------------------------------------------------------------------
// Перенос старых украшений (сохранения до v14)

/** Старый тип и вариант (чётный — за монеты, нечётный — за болты) → ближайшее новое украшение (только с картинкой: ненарисованные скрыты). */
const FROM_OLD: Record<OldDecorType, readonly [coins: string, bolts: string]> = {
  barrel: ['light_fire_barrel', 'plant_barrel_palm'],
  canister: ['light_fire_barrel', 'plant_barrel_palm'],
  'tyre-bed': ['plant_tyre_bed', 'plant_flower_car'],
  sign: ['sign_arrow', 'sign_retro_board'],
  neon: ['light_neon_sign', 'light_neon_sign'],
  flags: ['flag_bunting_road', 'flag_banner_road'],
  toolbox: ['light_lamp', 'sign_retro_board'],
  cone: ['retro_cone_set', 'retro_cone_set'],
};
/** Старая покупка «район:слот:вариант» → id нового украшения. */
export function legacyId(key: string): string {
  const [, s, v] = key.split(':').map(Number);
  // Дорогая вывеска за монеты — большой ретро-щит, а не стрелка.
  if (oldDecorType(s) === 'sign' && v >= 2) return 'sign_retro_board';
  return FROM_OLD[oldDecorType(s)][v % 2];
}
const isDistrict = (d: string): d is DistrictId => (DISTRICTS as readonly string[]).includes(d);
const validLegacy = (k: string) => {
  const [d, s, v, extra] = k.split(':');
  return extra === undefined && isDistrict(d) && /^\d+$/.test(s) && /^\d+$/.test(v) && Number(s) < OLD_DECOR_SLOTS && Number(v) < oldDecorVariants(Number(s));
};

/** Стоявшее в старых слотах — на ближайшие свободные подходящие места; места нет — остаётся на складе. */
function placeLegacy(d: Decor, placed: Record<string, unknown>): Decor {
  let out = d;
  for (let slot = 0; slot < OLD_DECOR_SLOTS; slot++)
    for (const district of DISTRICTS) {
      const v = placed[`${district}:${slot}`];
      const key = `${district}:${slot}:${v}`;
      if (typeof v !== 'number' || !d.legacy.includes(key)) continue;
      const id = legacyId(key);
      const [x, y] = OLD_SLOTS[district][slot];
      const at = placesOf(DECOR_PLACES[district]);
      // Сначала места основного вида (малое не занимает большое, пока есть малые).
      const main = decorItem(id)!.fits[0];
      const best = freePlaces(out, district, id)
        .map((s) => ({ s, k: Number(at[s].kind !== main), dist: Math.hypot(at[s].x - x, at[s].base - y) }))
        .sort((a, b) => a.k - b.k || a.dist - b.dist)[0];
      if (best) out = withPlace(out, district, best.s, id);
    }
  return out;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Украшения из сырых данных: старый вид (owned/placed) переносится, мусор отбрасывается. */
export function normalizeDecor(raw: unknown): Decor {
  const d = defaultDecor();
  if (!isObj(raw)) return d;
  const keys = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && validLegacy(x)))] : []);
  if (Array.isArray(raw.owned)) {
    d.legacy = keys(raw.owned);
    return placeLegacy(d, isObj(raw.placed) ? raw.placed : {});
  }
  d.legacy = keys(raw.legacy);
  if (isObj(raw.bought))
    for (const [id, n] of Object.entries(raw.bought)) if (decorItem(id) && !isPremiumDecor(id) && typeof n === 'number' && Number.isFinite(n) && n >= 1) d.bought[id] = Math.min(9999, Math.floor(n));
  if (isObj(raw.placed))
    for (const district of DISTRICTS) {
      const m = raw.placed[district];
      if (!isObj(m)) continue;
      for (const [s, id] of Object.entries(m)) if (/^\d+$/.test(s) && typeof id === 'string' && decorFits(id, Number(s))) (d.placed[district] ??= {})[s] = id;
    }
  if (isObj(raw.flipped))
    for (const district of DISTRICTS) {
      const l = raw.flipped[district];
      if (Array.isArray(l)) d.flipped[district] = l.filter((s): s is number => Number.isInteger(s));
    }
  return settleDecor(d);
}

/** Стоит не больше, чем куплено: лишнее возвращается на склад. premium — купленный премиум (null — не проверять). */
export function settleDecor(d: Decor, premium: readonly string[] | null = null): Decor {
  const left = new Map<string, number>();
  const placed: Decor['placed'] = {};
  for (const [district, m] of Object.entries(d.placed))
    for (const [s, id] of Object.entries(m)) {
      if (isPremiumDecor(id)) {
        if (premium && !premium.includes(id)) continue;
      } else {
        const n = left.get(id) ?? decorCount(d, id);
        if (n <= 0) continue;
        left.set(id, n - 1);
      }
      (placed[district] ??= {})[s] = id;
    }
  const flipped: Decor['flipped'] = {};
  for (const [district, l] of Object.entries(d.flipped)) {
    const on = [...new Set(l)].filter((s) => placed[district]?.[s]);
    if (on.length) flipped[district] = on;
  }
  return { ...d, placed, flipped };
}

/**
 * Слияние устройств: куплено — максимум по каждому, старые покупки — объединение, на местах — как на этом устройстве,
 * а свободные места добирают облачное, на что хватает штук (переставленное здесь на старом месте не воскресает).
 */
export function mergeDecor(local: Decor, cloud: Decor): Decor {
  const bought = { ...cloud.bought };
  for (const [id, n] of Object.entries(local.bought)) bought[id] = Math.max(bought[id] ?? 0, n);
  let out: Decor = settleDecor({ bought, legacy: [...new Set([...local.legacy, ...cloud.legacy])], placed: local.placed, flipped: local.flipped });
  const mine = out;
  for (const district of DISTRICTS)
    for (const [s, id] of Object.entries(cloud.placed[district] ?? {})) {
      const slot = Number(s);
      if (!decorFits(id, slot) || decorAt(out, district, slot)) continue;
      const free = isPremiumDecor(id) ? !Object.values(mine.placed[district] ?? {}).includes(id) : decorCount(out, id) > decorPlacedCount(out, id);
      if (free) out = withPlace(out, district, slot, id, decorFlipped(cloud, district, slot));
    }
  return out;
}
