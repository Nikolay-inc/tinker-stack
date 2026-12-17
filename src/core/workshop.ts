// Мастерская (этап 6, по образцу «Деревни 2.0» Glowtrail: src/core/village.ts и villageData.ts) — чистые функции.
// Три района по 10 построек, ступени «Руины» (0) → «Восстановлено» (1) → «Улучшено» (2) → «Тюнинг» (3) за болты;
// подъездные дороги и украшения; машина мечты; награды испытаний; репутация. Цены — workshopData.ts.
//
// Потраченное на мастерскую не хранится счётчиком, а считается из её состояния (что построено и куплено), как свет
// построек в Glowtrail: при слиянии двух устройств уровни построек берутся по максимуму, купленное — объединением,
// и валюта не теряется и не удваивается.

import {
  BUILDINGS,
  CAR_NEED,
  CAR_STAGES,
  CHALLENGE_ROAD_COINS,
  DECOR_SLOTS,
  DISTRICT_AFTER,
  DISTRICTS,
  FREE_FIRST,
  REPUTATION_BOLTS,
  REPUTATION_STEP,
  REP_TIERS,
  ROADS_PER_DISTRICT,
  buildingBolts,
  decorVariantPrice,
  decorVariants,
  roadPrice,
  type DistrictId,
} from './workshopData';

export const MAX_STEP = 3;
export const ROAD_MAX = 3;

export interface Workshop {
  /** id постройки → ступень 1–3 (нет записи — руины). */
  buildings: Record<string, number>;
  /** «район:номер» → ступень дороги 1–3 (нет записи — грунт). */
  roads: Record<string, number>;
  /** Украшения: купленные варианты «район:слот:вариант» и что стоит в слоте «район:слот» → вариант. */
  decor: { owned: string[]; placed: Record<string, number> };
  /** Район → сколько этапов машины мечты собрано (0–8). */
  car: Record<string, number>;
  /**
   * Награды испытаний: полученные (id уровня), какая постройка получила бесплатный тюнинг за испытание
   * (id уровня → постройка) и какой шаг дороги выдан бесплатно (id уровня → «район:номер:ступень»).
   */
  challenges: { earned: string[]; tuned: Record<string, string>; roads: Record<string, string> };
}

export const defaultWorkshop = (): Workshop => ({ buildings: {}, roads: {}, decor: { owned: [], placed: {} }, car: {}, challenges: { earned: [], tuned: {}, roads: {} } });

// ---------------------------------------------------------------------------
// Районы и постройки

export interface BuildingDef {
  id: string;
  district: DistrictId;
  /** Порядок восстановления в районе (0–9). */
  index: number;
}

export const ALL_BUILDINGS: readonly BuildingDef[] = DISTRICTS.flatMap((d) => BUILDINGS[d].map((id, index) => ({ id, district: d, index })));
export const buildingDef = (id: string): BuildingDef | undefined => ALL_BUILDINGS.find((b) => b.id === id);
export const districtBuildings = (d: DistrictId) => ALL_BUILDINGS.filter((b) => b.district === d);

/** Прогресс уровней — для открытия районов. */
export interface ProgressLike {
  stars: Record<string | number, number>;
  skipped?: Record<string | number, boolean>;
}

/** Район открыт: «Гараж» — сразу, «Свалка» — после уровня 30, «Завод» — после 60 (пройден или пропущен). */
export function districtOpen(d: DistrictId, p: ProgressLike): boolean {
  const after = DISTRICT_AFTER[d];
  return after === 0 || (p.stars[after] ?? 0) > 0 || !!p.skipped?.[after];
}
export const openDistricts = (p: ProgressLike): DistrictId[] => DISTRICTS.filter((d) => districtOpen(d, p));

/** Ступень постройки: 0 — руины, 1 — восстановлено, 2 — улучшено, 3 — тюнинг. */
export const buildingStep = (w: Workshop, id: string) => Math.min(MAX_STEP, w.buildings[id] ?? 0);
export const restoredCount = (w: Workshop, d: DistrictId) => districtBuildings(d).filter((b) => buildingStep(w, b.id) > 0).length;

/** Цена ступени в болтах (первое восстановление — бесплатно). */
export function stepBolts(id: string, step: 1 | 2 | 3): number {
  const b = buildingDef(id);
  if (!b) return 0;
  if (step === 1 && id === FREE_FIRST) return 0;
  return buildingBolts(b.district, b.index, step);
}

/** Следующая постройка района для восстановления (по порядку) или null — все восстановлены. */
export const nextToRestore = (w: Workshop, d: DistrictId): BuildingDef | null => districtBuildings(d).find((b) => buildingStep(w, b.id) === 0) ?? null;

/** Следующая ступень постройки и её цена или null — уже тюнинг. */
export function nextStep(w: Workshop, id: string): { step: 1 | 2 | 3; bolts: number } | null {
  const s = buildingStep(w, id);
  if (s >= MAX_STEP) return null;
  const step = (s + 1) as 1 | 2 | 3;
  return { step, bolts: stepBolts(id, step) };
}

export type BuyError = 'locked' | 'notNext' | 'maxed' | 'notEnoughBolts' | 'notEnoughCoins' | 'bad';

/**
 * Следующая ступень постройки: восстановить можно только следующую по порядку в районе, улучшить и
 * тюнинговать — любую восстановленную. bolts — баланс болтов, open — открытые районы.
 */
export function buyStep(w: Workshop, id: string, bolts: number, open: readonly DistrictId[]): { workshop: Workshop; step: 1 | 2 | 3; bolts: number } | BuyError {
  const def = buildingDef(id);
  if (!def) return 'bad';
  if (!open.includes(def.district)) return 'locked';
  const n = nextStep(w, id);
  if (!n) return 'maxed';
  if (n.step === 1 && nextToRestore(w, def.district)?.id !== id) return 'notNext';
  if (bolts < n.bolts) return 'notEnoughBolts';
  return { workshop: { ...w, buildings: { ...w.buildings, [id]: n.step } }, step: n.step, bolts: n.bolts };
}

// ---------------------------------------------------------------------------
// Дорога двора (одна на район, 10В.6): четыре участка от въезда; покрытие — грунт (0) → щебень (1) → асфальт (2) →
// разметка с фонарями (3). Кладут участками по порядку: сначала весь щебень от въезда, потом асфальт и т. д.

export const roadKey = (d: DistrictId, i: number) => `${d}:${i}`;
export const roadStep = (w: Workshop, d: DistrictId, i: number) => Math.min(ROAD_MAX, w.roads[roadKey(d, i)] ?? 0);
/** Покрытие участков дороги района (от въезда). */
export const roadSteps = (w: Workshop, d: DistrictId) => Array.from({ length: ROADS_PER_DISTRICT }, (_, i) => roadStep(w, d, i));
/** Следующий участок: самый неготовый, а из равных — ближе к въезду; null — вся дорога с разметкой. */
export function roadNext(w: Workshop, d: DistrictId): { i: number; step: number } | null {
  let best: { i: number; step: number } | null = null;
  roadSteps(w, d).forEach((s, i) => {
    if (s < ROAD_MAX && (!best || s < best.step)) best = { i, step: s };
  });
  return best;
}
/** Цена следующего участка в монетах или null — дорога готова. */
export function roadNextPrice(w: Workshop, d: DistrictId): number | null {
  const n = roadNext(w, d);
  return n ? roadPrice(d, n.step) : null;
}

export function buyRoad(w: Workshop, d: DistrictId, coins: number, open: readonly DistrictId[]): { workshop: Workshop; coins: number; i: number; step: number } | BuyError {
  if (!open.includes(d)) return 'locked';
  const n = roadNext(w, d);
  if (!n) return 'maxed';
  const price = roadPrice(d, n.step);
  if (coins < price) return 'notEnoughCoins';
  return { workshop: { ...w, roads: { ...w.roads, [roadKey(d, n.i)]: n.step + 1 } }, coins: price, i: n.i, step: n.step + 1 };
}

// ---------------------------------------------------------------------------
// Украшения: в слоте 3–5 вариантов, купленный остаётся навсегда, смена и снятие бесплатны

export const decorKey = (d: DistrictId, slot: number, variant: number) => `${d}:${slot}:${variant}`;
export const slotKey = (d: DistrictId, slot: number) => `${d}:${slot}`;
export const decorOwned = (w: Workshop, d: DistrictId, slot: number, variant: number) => w.decor.owned.includes(decorKey(d, slot, variant));
/** Что стоит в слоте: номер варианта или −1 (пусто). */
export const decorPlaced = (w: Workshop, d: DistrictId, slot: number) => w.decor.placed[slotKey(d, slot)] ?? -1;

/** Поставить вариант: купленный — бесплатно, иначе купить (монеты или болты) и сразу поставить. */
export function placeDecor(
  w: Workshop,
  d: DistrictId,
  slot: number,
  variant: number,
  have: { coins: number; bolts: number },
  open: readonly DistrictId[],
): { workshop: Workshop; bought: { currency: 'coins' | 'bolts'; amount: number } | null } | BuyError {
  if (slot < 0 || slot >= DECOR_SLOTS || variant < 0 || variant >= decorVariants(slot)) return 'bad';
  if (!open.includes(d)) return 'locked';
  const placed = { ...w.decor.placed, [slotKey(d, slot)]: variant };
  if (decorOwned(w, d, slot, variant)) return { workshop: { ...w, decor: { ...w.decor, placed } }, bought: null };
  const price = decorVariantPrice(d, variant);
  if (have[price.currency] < price.amount) return price.currency === 'coins' ? 'notEnoughCoins' : 'notEnoughBolts';
  return { workshop: { ...w, decor: { owned: [...w.decor.owned, decorKey(d, slot, variant)], placed } }, bought: price };
}

/** Убрать украшение из слота (купленное остаётся). */
export function clearDecor(w: Workshop, d: DistrictId, slot: number): Workshop {
  const placed = { ...w.decor.placed };
  delete placed[slotKey(d, slot)];
  return { ...w, decor: { ...w.decor, placed } };
}

// ---------------------------------------------------------------------------
// Машина мечты

export const carStage = (w: Workshop, d: DistrictId) => Math.min(CAR_STAGES.length, w.car[d] ?? 0);
export const carDone = (w: Workshop, d: DistrictId) => carStage(w, d) >= CAR_STAGES.length;
/** Сколько построек района нужно восстановить для следующего этапа (null — машина готова). */
export const carNextNeed = (w: Workshop, d: DistrictId): number | null => (carDone(w, d) ? null : CAR_NEED[carStage(w, d)]);
/** Следующий этап можно собрать прямо сейчас. */
export const carReady = (w: Workshop, d: DistrictId) => {
  const need = carNextNeed(w, d);
  return need !== null && restoredCount(w, d) >= need;
};

/** Собрать следующий этап машины (бесплатно, когда хватает восстановленных построек). */
export function buildCarStage(w: Workshop, d: DistrictId, open: readonly DistrictId[]): Workshop | 'locked' | 'done' | 'notYet' {
  if (!open.includes(d)) return 'locked';
  if (carDone(w, d)) return 'done';
  if (!carReady(w, d)) return 'notYet';
  return { ...w, car: { ...w.car, [d]: carStage(w, d) + 1 } };
}

// ---------------------------------------------------------------------------
// Репутация: каждые REPUTATION_STEP купленных ступеней построек и украшений — REPUTATION_BOLTS болтов

export function reputationSteps(w: Workshop): number {
  let n = 0;
  for (const b of ALL_BUILDINGS) n += buildingStep(w, b.id);
  return n + w.decor.owned.length;
}
export interface Reputation {
  /** Очки: ступени построек, украшения, заказы клиентов. */
  points: number;
  level: number;
  into: number;
  step: number;
  /** Болты за уровни репутации и за достигнутые ступени. */
  bolts: number;
  /** Ступень (индекс REP_TIERS) и следующая ступень (или null). */
  tier: number;
  next: { level: number; bolts: number } | null;
}
/** Репутация мастерской; orderPoints — очки забранных заказов клиентов (economy.orders.points). */
export function reputation(w: Workshop, orderPoints = 0): Reputation {
  const points = reputationSteps(w) + orderPoints;
  const level = Math.floor(points / REPUTATION_STEP);
  const tier = repTierOf(level);
  const tierBolts = REP_TIERS.slice(0, tier + 1).reduce((s, x) => s + x.bolts, 0);
  return { points, level, into: points - level * REPUTATION_STEP, step: REPUTATION_STEP, bolts: level * REPUTATION_BOLTS + tierBolts, tier, next: REP_TIERS[tier + 1] ?? null };
}
/** Ступень репутации по уровню. */
export const repTierOf = (level: number) => REP_TIERS.reduce((t, x, i) => (level >= x.level ? i : t), 0);
export const reputationBolts = (w: Workshop, orderPoints = 0) => reputation(w, orderPoints).bolts;

// ---------------------------------------------------------------------------
// Награды испытаний (10, 20, 30 мира): шаг дороги — сразу, тюнинг постройки — на выбор игрока

/** Бесплатный участок дороги: следующий участок самой простой дороги открытых районов (по порядку районов). */
function freeRoadStep(w: Workshop, open: readonly DistrictId[]): { key: string; step: number } | null {
  let best: { key: string; step: number } | null = null;
  for (const d of open) {
    const n = roadNext(w, d);
    if (n && (!best || n.step < best.step)) best = { key: roadKey(d, n.i), step: n.step };
  }
  return best;
}

/** Победа на испытании: шаг дороги (или монеты, если все дороги готовы) и ожидающий тюнинг. null — уже выдано. */
export function earnChallenge(w: Workshop, levelId: string, open: readonly DistrictId[]): { workshop: Workshop; road: string | null; coins: number } | null {
  if (w.challenges.earned.includes(levelId)) return null;
  const r = freeRoadStep(w, open);
  const ch = { ...w.challenges, earned: [...w.challenges.earned, levelId] };
  if (!r) return { workshop: { ...w, challenges: ch }, road: null, coins: CHALLENGE_ROAD_COINS };
  return {
    workshop: { ...w, roads: { ...w.roads, [r.key]: r.step + 1 }, challenges: { ...ch, roads: { ...ch.roads, [levelId]: `${r.key}:${r.step}` } } },
    road: r.key,
    coins: 0,
  };
}

/** Испытания, за которые тюнинг ещё не выбран (по порядку получения). */
export const tuningsPending = (w: Workshop): string[] => w.challenges.earned.filter((id) => !(id in w.challenges.tuned));
/** Постройки, которым можно подарить тюнинг: улучшенные (ступень 2) в открытых районах. */
export const tuningCandidates = (w: Workshop, open: readonly DistrictId[]): string[] => ALL_BUILDINGS.filter((b) => open.includes(b.district) && buildingStep(w, b.id) === 2).map((b) => b.id);

/** Бесплатный тюнинг выбранной постройки (тратит самый ранний ожидающий подарок). */
export function freeTuning(w: Workshop, id: string): Workshop | 'none' | 'notUpgraded' {
  const pending = tuningsPending(w);
  if (!pending.length) return 'none';
  if (buildingStep(w, id) !== 2) return 'notUpgraded';
  return { ...w, buildings: { ...w.buildings, [id]: 3 }, challenges: { ...w.challenges, tuned: { ...w.challenges.tuned, [pending[0]]: id } } };
}

// ---------------------------------------------------------------------------
// Сколько потрачено (из состояния)

/** Болты, потраченные на постройки и украшения за болты (подарки испытаний — бесплатно). */
export function workshopBolts(w: Workshop): number {
  const free = new Set(Object.values(w.challenges.tuned));
  let sum = 0;
  for (const b of ALL_BUILDINGS) {
    const s = buildingStep(w, b.id);
    for (let k = 1; k <= s; k++) if (!(k === 3 && free.has(b.id))) sum += stepBolts(b.id, k as 1 | 2 | 3);
  }
  for (const key of w.decor.owned) {
    const [d, , v] = key.split(':');
    const p = decorVariantPrice(d as DistrictId, Number(v));
    if (p.currency === 'bolts') sum += p.amount;
  }
  return sum;
}

/** Монеты, потраченные на дороги и украшения (шаги дорог за испытания — бесплатно). */
export function workshopCoins(w: Workshop): number {
  const free = new Set(Object.values(w.challenges.roads));
  let sum = 0;
  for (const [key, s] of Object.entries(w.roads)) {
    const [d] = key.split(':') as [DistrictId];
    for (let k = 0; k < Math.min(ROAD_MAX, s); k++) if (!free.has(`${key}:${k}`)) sum += roadPrice(d, k);
  }
  for (const key of w.decor.owned) {
    const [d, , v] = key.split(':');
    const p = decorVariantPrice(d as DistrictId, Number(v));
    if (p.currency === 'coins') sum += p.amount;
  }
  return sum;
}

// ---------------------------------------------------------------------------
// Сохранение: проверка сырых данных и слияние устройств

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const isDistrict = (d: string): d is DistrictId => (DISTRICTS as readonly string[]).includes(d);
const validRoad = (k: string) => {
  const [d, i, extra] = k.split(':');
  return extra === undefined && isDistrict(d) && /^\d+$/.test(i) && Number(i) < ROADS_PER_DISTRICT;
};
const validDecor = (k: string) => {
  const [d, s, v, extra] = k.split(':');
  return extra === undefined && isDistrict(d) && /^\d+$/.test(s) && /^\d+$/.test(v) && Number(s) < DECOR_SLOTS && Number(v) < decorVariants(Number(s));
};

/** Мастерская из сырых данных: неизвестное и мусор отбрасываются, ступени — в пределах. */
export function normalizeWorkshop(raw: unknown): Workshop {
  const w = defaultWorkshop();
  if (!isObj(raw)) return w;
  if (isObj(raw.buildings)) for (const [k, v] of Object.entries(raw.buildings)) if (buildingDef(k) && int(v)) w.buildings[k] = Math.min(MAX_STEP, int(v));
  if (isObj(raw.roads)) for (const [k, v] of Object.entries(raw.roads)) if (validRoad(k) && int(v)) w.roads[k] = Math.min(ROAD_MAX, int(v));
  if (isObj(raw.decor)) {
    const owned = Array.isArray(raw.decor.owned) ? raw.decor.owned.filter((x): x is string => typeof x === 'string' && validDecor(x)) : [];
    w.decor.owned = [...new Set(owned)];
    if (isObj(raw.decor.placed)) for (const [k, v] of Object.entries(raw.decor.placed)) if (typeof v === 'number' && w.decor.owned.includes(`${k}:${v}`)) w.decor.placed[k] = v;
  }
  if (isObj(raw.car)) for (const [k, v] of Object.entries(raw.car)) if (isDistrict(k) && int(v)) w.car[k] = Math.min(CAR_STAGES.length, int(v));
  if (isObj(raw.challenges)) {
    const c = raw.challenges;
    const earned = Array.isArray(c.earned) ? c.earned.filter((x): x is string => typeof x === 'string' && !!x) : [];
    w.challenges.earned = [...new Set(earned)];
    if (isObj(c.tuned)) for (const [k, v] of Object.entries(c.tuned)) if (w.challenges.earned.includes(k) && typeof v === 'string' && buildingDef(v)) w.challenges.tuned[k] = v;
    if (isObj(c.roads)) for (const [k, v] of Object.entries(c.roads)) if (w.challenges.earned.includes(k) && typeof v === 'string' && validRoad(v.split(':').slice(0, 2).join(':'))) w.challenges.roads[k] = v;
  }
  return w;
}

/** Слияние двух устройств: ступени — максимум, купленное и подарки — объединение, что стоит в слотах — как здесь. */
export function mergeWorkshop(local: Workshop, cloud: Workshop): Workshop {
  const maxRec = (a: Record<string, number>, b: Record<string, number>) => {
    const out = { ...b };
    for (const [k, v] of Object.entries(a)) out[k] = Math.max(out[k] ?? 0, v);
    return out;
  };
  return {
    buildings: maxRec(local.buildings, cloud.buildings),
    roads: maxRec(local.roads, cloud.roads),
    decor: { owned: [...new Set([...local.decor.owned, ...cloud.decor.owned])], placed: { ...cloud.decor.placed, ...local.decor.placed } },
    car: maxRec(local.car, cloud.car),
    challenges: {
      earned: [...new Set([...local.challenges.earned, ...cloud.challenges.earned])],
      tuned: { ...cloud.challenges.tuned, ...local.challenges.tuned },
      roads: { ...cloud.challenges.roads, ...local.challenges.roads },
    },
  };
}
