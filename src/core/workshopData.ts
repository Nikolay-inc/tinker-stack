// Цены мастерской и прокачки (раздел «Мастерская вместо деревни» в docs/PLAN.md). Сейчас ими пользуется модель
// экономики (npm run sim-economy, src/core/economyModel.ts); мастерская (этап 6) и бустеры (этап 7) возьмут их отсюда.
// Цифры подобраны симуляцией под цели экономики — менять вместе с npm run sim-economy.

import { simplestDecorPrices } from './decor';
import { skinBoltPrices, skinCoinPrices } from './skins';

/** Районы мастерской: «Гараж» — сразу, «Свалка» — после уровня 30, «Завод» — после уровня 60. */
export const DISTRICTS = ['garage', 'scrapyard', 'factory'] as const;
export type DistrictId = (typeof DISTRICTS)[number];
export const DISTRICT_AFTER: Record<DistrictId, number> = { garage: 0, scrapyard: 30, factory: 60 };
/** Цены в монетах растут с районом (как streetPrice в Glowtrail). */
export const DISTRICT_MULT: Record<DistrictId, number> = { garage: 1, scrapyard: 1.25, factory: 1.5 };
/** Болты за главу не растут (2 за звезду), поэтому постройки во всех районах стоят одинаково (1.1.0). */
export const BOLTS_MULT: Record<DistrictId, number> = { garage: 1, scrapyard: 1, factory: 1 };

/** Постройки района (по 10): «Руины» → «Восстановлено» → «Улучшено» → «Тюнинг» — всё за болты. */
export const BUILDINGS: Record<DistrictId, readonly string[]> = {
  garage: ['workbench', 'lift', 'tyres', 'welding', 'compressor', 'racks', 'paint-corner', 'radio-room', 'storage', 'neon-sign'],
  scrapyard: ['press', 'magnet-crane', 'tyre-piles', 'guard-trailer', 'dog-house', 'gates', 'sorting-belt', 'containers', 'bus-cafe', 'floodlights'],
  factory: ['conveyor', 'paint-booth', 'dyno', 'race-box', 'car-wash', 'hangar', 'gantry-crane', 'retro-museum', 'billboard', 'hq-trailer'],
};
/** Болты за восстановление постройки (по порядку построек района, до множителя района). */
export const RESTORE_BOLTS: readonly number[] = [3, 6, 6, 6, 7, 8, 8, 9, 12, 13];
/**
 * Улучшение — чуть дороже восстановления, тюнинг — вдвое (1.1.0, темп глав PACE_GOALS в economyModel.ts): район
 * восстановлен к 21–26 уровню главы, все ★★ — к её концу, ★★★ всех построек — долгая цель на перепрохождения.
 */
export const UPGRADE_K = 1.1;
export const TUNING_K = 2;

/** Цена ступени постройки в болтах (step: 1 — восстановить, 2 — улучшить, 3 — тюнинг). */
export function buildingBolts(d: DistrictId, index: number, step: 1 | 2 | 3): number {
  return buildingBoltsAt(PRICES, d, index, step);
}

/**
 * Репутация (аналог уюта): каждые REPUTATION_STEP купленных ступеней построек и украшений дают REPUTATION_BOLTS
 * болтов — без неё болтов из звёзд не хватит на тюнинг (их не больше 2 × 3 звезды × 90 уровней).
 */
export const REPUTATION_STEP = 5;
export const REPUTATION_BOLTS = 2;
/**
 * Ступени репутации (этап 9.4): с какого уровня репутации (уровень = очки / REPUTATION_STEP; очки — купленные ступени
 * построек, украшения и заказы клиентов) и сколько болтов дают один раз (болты, а не монеты: монеты держат «хвост»
 * экономики, npm run sim-economy). Не хранятся — их добавляет balance вместе с болтами за уровни.
 */
export const REP_TIERS: readonly { level: number; bolts: number }[] = [
  { level: 0, bolts: 0 },
  { level: 6, bolts: 10 },
  { level: 12, bolts: 15 },
  { level: 20, bolts: 20 },
  { level: 30, bolts: 30 },
];

/**
 * Цены построек и болты за уровень репутации до 1.1.0. По ним считаются ступени и уровни, полученные до обновления
 * (Workshop.old): купленное не дорожает и баланс болтов не меняется.
 */
export const OLD_BOLTS = {
  restore: [4, 5, 6, 6, 7, 8, 9, 9, 10, 11] as readonly number[],
  upgradeK: 1.5,
  tuningK: 0.4,
  boltsMult: { garage: 1, scrapyard: 1.05, factory: 1.1 } as Record<DistrictId, number>,
  repBolts: 6,
};

/** Подъездные дороги: 4 на район, ступени грунт → щебень → асфальт → разметка с фонарями, за монеты. */
export const ROADS_PER_DISTRICT = 4;
export const ROAD_PRICES: readonly number[] = [30, 55, 90];
export const roadPrice = (d: DistrictId, step: number) => Math.round((ROAD_PRICES[step] * DISTRICT_MULT[d]) / 5) * 5;

/**
 * Старые украшения (до 1.1): слот «район:слот» со своим типом и 3–5 вариантами. Покупки старых сохранений остаются в
 * decor.legacy с прежними ценами — баланс после переноса не меняется; новый каталог — src/core/decor.ts.
 */
export const OLD_DECOR_SLOTS = 24;
const OLD_DECOR_COINS: readonly (number | null)[] = [15, null, 30, null, 55];
const OLD_DECOR_BOLTS: readonly (number | null)[] = [null, 3, null, 6, null];
export const oldDecorVariants = (slot: number) => [3, 4, 3, 5, 4][slot % 5];
export function oldDecorPrice(d: DistrictId, variant: number): { currency: 'coins' | 'bolts'; amount: number } {
  const bolts = OLD_DECOR_BOLTS[variant];
  if (bolts) return { currency: 'bolts', amount: bolts };
  return { currency: 'coins', amount: Math.round(((OLD_DECOR_COINS[variant] ?? 15) * DISTRICT_MULT[d]) / 5) * 5 };
}
export const OLD_DECOR_TYPES = ['barrel', 'canister', 'tyre-bed', 'sign', 'neon', 'flags', 'toolbox', 'cone'] as const;
export type OldDecorType = (typeof OLD_DECOR_TYPES)[number];
export const oldDecorType = (slot: number): OldDecorType => OLD_DECOR_TYPES[slot % OLD_DECOR_TYPES.length];

/** Первое восстановление (верстак «Гаража») — бесплатное: его показывает рука при первом входе в мастерскую. */
export const FREE_FIRST = 'workbench';

/**
 * Машина мечты района: этапы восстановления по порядку; этап k открывается, когда восстановлено CAR_NEED[k] построек
 * района, а поздние этапы (1.1.0) — ещё и когда постройка из CAR_TUNE прокачана до ★★★: прокачка нужна для машины.
 * Этапы бесплатные — награда за район; последний («выезд») — машина уезжает на трассу.
 */
export const CAR_STAGES = ['body', 'frame', 'engine', 'wheels', 'paint', 'chrome', 'lights', 'drive'] as const;
export type CarStage = (typeof CAR_STAGES)[number];
export const CAR_NEED: readonly number[] = [1, 2, 3, 4, 4, 4, 4, 10];
/**
 * Какая постройка на ★★★ открывает этап. Пары — по названиям этапов, которые видит игрок (carStageKey): второй из
 * поздних — «Колёса», третий — «Хром и стёкла», у болида — «Аэродинамика».
 */
export const CAR_TUNE: Record<DistrictId, Partial<Record<CarStage, string>>> = {
  garage: { paint: 'paint-corner', chrome: 'compressor', lights: 'neon-sign', drive: 'lift' },
  scrapyard: { paint: 'containers', chrome: 'tyre-piles', lights: 'floodlights', drive: 'gates' },
  factory: { paint: 'paint-booth', chrome: 'car-wash', lights: 'race-box', drive: 'dyno' },
};
export const CAR_OF: Record<DistrictId, 'sedan' | 'pickup' | 'racer'> = { garage: 'sedan', scrapyard: 'pickup', factory: 'racer' };

/** Награда испытания: шаг дороги; если все дороги открытых районов уже с разметкой — монеты вместо него. */
export const CHALLENGE_ROAD_COINS = 100;

/**
 * Прокачка (этап 7) — окно «Инструменты» в мастерской: заряды магнита за попытку 1 → 2 → 3, места запасной полки
 * 0 → 1 → 2, ключи за попытку 0 → 1 → 2. UPGRADE_VALUES — что даёт уровень прокачки (0 — не куплено),
 * UPGRADE_PRICES[id][k] — цена перехода на уровень k + 1, в монетах.
 */
export const UPGRADES = ['magnet', 'shelf', 'key'] as const;
export type UpgradeId = (typeof UPGRADES)[number];
export const UPGRADE_VALUES: Record<UpgradeId, readonly number[]> = {
  magnet: [1, 2, 3],
  shelf: [0, 1, 2],
  key: [0, 1, 2],
};
export const UPGRADE_PRICES: Record<UpgradeId, readonly number[]> = {
  magnet: [150, 380],
  shelf: [120, 350],
  key: [130, 380],
};
/** С какого уровня бустер можно применить: магнит — где он есть на уровне (с 6-го), запасная полка — после обучения, ключ — где есть помеха (ржавчина с 21-го). */
export const SPARE_FROM_LEVEL = 11;
/** В каком порядке прокачку обычно берут (модель экономики). */
export const UPGRADE_ORDER: readonly { id: UpgradeId; level: number }[] = [
  { id: 'shelf', level: 1 },
  { id: 'key', level: 1 },
  { id: 'magnet', level: 1 },
  { id: 'shelf', level: 2 },
  { id: 'magnet', level: 2 },
  { id: 'key', level: 2 },
];


/** Все цены одним объектом — модель экономики принимает их параметром (подбор цен, тесты). */
export interface Prices {
  restore: readonly number[];
  upgradeK: number;
  tuningK: number;
  boltsMult: Record<DistrictId, number>;
  repStep: number;
  repBolts: number;
  roads: readonly number[];
  /** Монеты за украшение в каждом месте района (самое простое подходящее) — по порядку мест. */
  decor: readonly number[];
  upgrades: Record<UpgradeId, readonly number[]>;
  /** Скины за монеты и за болты (этап 11.2, каталог src/core/skins.ts); в «хвост» не входят, считаются отдельно. */
  skins: readonly number[];
  skinBolts: readonly number[];
}

export const PRICES: Prices = {
  restore: RESTORE_BOLTS,
  upgradeK: UPGRADE_K,
  tuningK: TUNING_K,
  boltsMult: BOLTS_MULT,
  repStep: REPUTATION_STEP,
  repBolts: REPUTATION_BOLTS,
  roads: ROAD_PRICES,
  get decor() {
    return simplestDecorPrices();
  },
  upgrades: UPGRADE_PRICES,
  // Геттеры: skins.ts сам берёт CAR_STAGES отсюда — каталог читается при обращении, а не при загрузке модуля.
  get skins() {
    return skinCoinPrices();
  },
  get skinBolts() {
    return skinBoltPrices();
  },
};

/** Цена ступени постройки при заданных ценах. */
export function buildingBoltsAt(pr: Pick<Prices, 'restore' | 'upgradeK' | 'tuningK' | 'boltsMult'>, d: DistrictId, index: number, step: 1 | 2 | 3): number {
  const base = pr.restore[index] * pr.boltsMult[d];
  return Math.max(1, Math.round(base * (step === 1 ? 1 : step === 2 ? pr.upgradeK : pr.tuningK)));
}
