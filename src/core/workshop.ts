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
  CAR_TUNE,
  CHALLENGE_ROAD_COINS,
  DISTRICT_AFTER,
  DISTRICTS,
  FREE_FIRST,
  REPUTATION_BOLTS,
  REPUTATION_STEP,
  REP_TIERS,
  ROADS_PER_DISTRICT,
  buildingBolts,
  buildingBoltsAt,
  OLD_BOLTS,
  roadPrice,
  type DistrictId,
} from './workshopData';
import { decorRep, decorSpent, defaultDecor, mergeDecor, normalizeDecor, type Decor } from './decor';

export const MAX_STEP = 3;
export const ROAD_MAX = 3;

export interface Workshop {
  /** id постройки → ступень 1–3 (нет записи — руины). */
  buildings: Record<string, number>;
  /** «район:номер» → ступень дороги 1–3 (нет записи — грунт). */
  roads: Record<string, number>;
  /** Украшения 2.0: куплено, что где стоит (decor.ts). */
  decor: Decor;
  /** Район → сколько этапов машины мечты собрано (0–8). */
  car: Record<string, number>;
  /**
   * Награды испытаний: полученные (id уровня), какая постройка получила бесплатный тюнинг за испытание
   * (id уровня → постройка) и какой шаг дороги выдан бесплатно (id уровня → «район:номер:ступень»).
   */
  challenges: { earned: string[]; tuned: Record<string, string>; roads: Record<string, string> };
  /**
   * Получено до 1.1.0, по прежним ценам (OLD_BOLTS): сколько ступеней постройки уже было куплено и какой был уровень
   * репутации. Баланс болтов считается из состояния — без этого новые цены пересчитали бы и старые покупки.
   */
  old: { steps: Record<string, number>; levels: number };
  /** Развёрнутые постройки: id → отражена (false — развернул и вернул: при слиянии выбор этого устройства важнее). */
  flip: Record<string, boolean>;
}

export const defaultWorkshop = (): Workshop => ({ buildings: {}, roads: {}, decor: defaultDecor(), car: {}, challenges: { earned: [], tuned: {}, roads: {} }, old: { steps: {}, levels: 0 }, flip: {} });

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

/** Постройка развёрнута в другую сторону («Украсить»): только вид, бесплатно, в любой ступени. */
export const buildingFlipped = (w: Workshop, id: string) => !!w.flip[id];
export const flipBuilding = (w: Workshop, id: string): Workshop => (buildingDef(id) ? { ...w, flip: { ...w.flip, [id]: !w.flip[id] } } : w);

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
// Машина мечты

export const carStage = (w: Workshop, d: DistrictId) => Math.min(CAR_STAGES.length, w.car[d] ?? 0);
export const carDone = (w: Workshop, d: DistrictId) => carStage(w, d) >= CAR_STAGES.length;
/** Постройка, которую этап i (0…7) ждёт на ★★★, или null — хватает восстановленных (CAR_TUNE). */
export const carStageBuilding = (d: DistrictId, i: number): string | null => CAR_TUNE[d][CAR_STAGES[i]] ?? null;
/** Какой этап машины (0…7) открывает эта постройка на ★★★, или null. */
export function carStageOfBuilding(id: string): number | null {
  const def = buildingDef(id);
  if (!def) return null;
  const i = CAR_STAGES.findIndex((_, k) => carStageBuilding(def.district, k) === id);
  return i < 0 ? null : i;
}
/** Чего не хватает этапу i: сколько построек восстановить (null — хватает) и какую прокачать до ★★★ (null — готова или не нужна). */
export function carBlock(w: Workshop, d: DistrictId, i: number): { restore: number | null; building: string | null } {
  const b = carStageBuilding(d, i);
  return { restore: restoredCount(w, d) < CAR_NEED[i] ? CAR_NEED[i] : null, building: b && buildingStep(w, b) < MAX_STEP ? b : null };
}
/** Чего ждёт следующий этап; null — машина готова. */
export const carNextBlock = (w: Workshop, d: DistrictId) => (carDone(w, d) ? null : carBlock(w, d, carStage(w, d)));
/** Следующий этап можно собрать прямо сейчас. Уже собранное не проверяется: у игроков, ушедших дальше, этапы остаются. */
export const carReady = (w: Workshop, d: DistrictId) => {
  const b = carNextBlock(w, d);
  return b !== null && b.restore === null && b.building === null;
};

/** Собрать следующий этап машины (бесплатно, когда выполнены его условия — carReady). */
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
  return n + decorRep(w.decor);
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
  return { points, level, into: points - level * REPUTATION_STEP, step: REPUTATION_STEP, bolts: repLevelBolts(w, level) + tierBolts, tier, next: REP_TIERS[tier + 1] ?? null };
}
/** Болты за уровни репутации с первого по level: полученные до 1.1.0 — по прежней награде. */
export const repLevelBolts = (w: Workshop, level: number) => Math.min(level, w.old.levels) * OLD_BOLTS.repBolts + Math.max(0, level - w.old.levels) * REPUTATION_BOLTS;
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

/** Сколько заплачено за купленную ступень: до 1.1.0 — по прежней цене. */
function paidBolts(w: Workshop, b: BuildingDef, step: 1 | 2 | 3): number {
  if (step === 1 && b.id === FREE_FIRST) return 0;
  return step <= (w.old.steps[b.id] ?? 0) ? buildingBoltsAt(OLD_BOLTS, b.district, b.index, step) : stepBolts(b.id, step);
}

/** Болты, потраченные на постройки и украшения за болты (подарки испытаний — бесплатно). */
export function workshopBolts(w: Workshop): number {
  const free = new Set(Object.values(w.challenges.tuned));
  let sum = 0;
  for (const b of ALL_BUILDINGS) {
    const s = buildingStep(w, b.id);
    for (let k = 1; k <= s; k++) if (!(k === 3 && free.has(b.id))) sum += paidBolts(w, b, k as 1 | 2 | 3);
  }
  return sum + decorSpent(w.decor, 'bolts');
}

/** Монеты, потраченные на дороги и украшения (шаги дорог за испытания — бесплатно). */
export function workshopCoins(w: Workshop): number {
  const free = new Set(Object.values(w.challenges.roads));
  let sum = 0;
  for (const [key, s] of Object.entries(w.roads)) {
    const [d] = key.split(':') as [DistrictId];
    for (let k = 0; k < Math.min(ROAD_MAX, s); k++) if (!free.has(`${key}:${k}`)) sum += roadPrice(d, k);
  }
  return sum + decorSpent(w.decor, 'coins');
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

/**
 * Мастерская из сырых данных: неизвестное и мусор отбрасываются, ступени — в пределах. Нет поля old — сохранение до
 * 1.1.0: всё купленное и нынешний уровень репутации (orderPoints — очки заказов) считаются по прежним ценам.
 */
export function normalizeWorkshop(raw: unknown, orderPoints = 0): Workshop {
  const w = defaultWorkshop();
  if (!isObj(raw)) return w;
  if (isObj(raw.buildings)) for (const [k, v] of Object.entries(raw.buildings)) if (buildingDef(k) && int(v)) w.buildings[k] = Math.min(MAX_STEP, int(v));
  if (isObj(raw.roads)) for (const [k, v] of Object.entries(raw.roads)) if (validRoad(k) && int(v)) w.roads[k] = Math.min(ROAD_MAX, int(v));
  w.decor = normalizeDecor(raw.decor);
  if (isObj(raw.flip)) for (const [k, v] of Object.entries(raw.flip)) if (buildingDef(k) && typeof v === 'boolean') w.flip[k] = v;
  if (isObj(raw.car)) for (const [k, v] of Object.entries(raw.car)) if (isDistrict(k) && int(v)) w.car[k] = Math.min(CAR_STAGES.length, int(v));
  if (isObj(raw.challenges)) {
    const c = raw.challenges;
    const earned = Array.isArray(c.earned) ? c.earned.filter((x): x is string => typeof x === 'string' && !!x) : [];
    w.challenges.earned = [...new Set(earned)];
    if (isObj(c.tuned)) for (const [k, v] of Object.entries(c.tuned)) if (w.challenges.earned.includes(k) && typeof v === 'string' && buildingDef(v)) w.challenges.tuned[k] = v;
    if (isObj(c.roads)) for (const [k, v] of Object.entries(c.roads)) if (w.challenges.earned.includes(k) && typeof v === 'string' && validRoad(v.split(':').slice(0, 2).join(':'))) w.challenges.roads[k] = v;
  }
  if (isObj(raw.old)) {
    if (isObj(raw.old.steps)) for (const [k, v] of Object.entries(raw.old.steps)) if (int(v) && w.buildings[k]) w.old.steps[k] = Math.min(w.buildings[k], int(v));
    w.old.levels = int(raw.old.levels);
  } else w.old = { steps: { ...w.buildings }, levels: reputation(w, orderPoints).level };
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
    decor: mergeDecor(local.decor, cloud.decor),
    car: maxRec(local.car, cloud.car),
    challenges: {
      earned: [...new Set([...local.challenges.earned, ...cloud.challenges.earned])],
      tuned: { ...cloud.challenges.tuned, ...local.challenges.tuned },
      roads: { ...cloud.challenges.roads, ...local.challenges.roads },
    },
    old: { steps: maxRec(local.old.steps, cloud.old.steps), levels: Math.max(local.old.levels, cloud.old.levels) },
    flip: { ...cloud.flip, ...local.flip },
  };
}
