// Модель экономики на 90 уровней (по образцу economyModel из Glowtrail, урезано под Tinker Stack): данные и
// симуляция без отрисовки — npm run sim-economy и тесты. Доходы: монеты за уровни (10 + 5 за звезду, новые звёзды
// по 5, повтор без улучшения 6 → 3 → 1 → 0 в день), болты за звёзды (2 за звезду лучшего результата) и за
// репутацию. Расходы — мастерская (постройки за болты, дороги и украшения за монеты), прокачка, скины.
// Уровни экономика не блокирует никогда: проход уровня ни от чего не зависит, покупки только ускоряют и украшают.

import { DAILY_POINTS, DAILY_REWARDS as DAILY_ORDER_REWARDS, WEEKLY_COINS, WEEKLY_POINTS } from './orders';
import { MILESTONE_REWARD, SHIFT_COINS, type Milestone } from './shift';
import { AD_DEFAULTS } from '../monetization/rules';
import { DAILY } from './calendar';
import { BOLTS_PER_STAR, COINS_PER_STAR, FIRST_WIN_COINS, REPLAY_COINS } from './economy';
import { DECOR_REP_MAX } from './decor';
import { BUILDINGS, buildingBoltsAt, CAR_NEED, CAR_STAGES, CAR_TUNE, CHALLENGE_ROAD_COINS, DISTRICT_AFTER, DISTRICT_MULT, DISTRICTS, PRICES, REP_TIERS, ROADS_PER_DISTRICT, UPGRADE_ORDER, type DistrictId, type Prices } from './workshopData';

const round5 = (x: number) => Math.round(x / 5) * 5;

// ---------------------------------------------------------------------------
// Уровни и игроки

export interface ModelLevel {
  num: number;
  /** Целевой минимум ходов по плану — мера сложности. */
  target: number;
  challenge: boolean;
}

export interface Profile {
  id: 'weak' | 'average' | 'strong';
  /** Средние звёзды за первое прохождение и потолок при перепрохождении. */
  stars: number;
  maxStars: number;
  /** Время уровня относительно среднего. */
  speed: number;
}

export const PROFILES: readonly Profile[] = [
  { id: 'weak', stars: 1.8, maxStars: 2.6, speed: 1.25 },
  { id: 'average', stars: 2.4, maxStars: 2.9, speed: 1 },
  { id: 'strong', stars: 2.9, maxStars: 3, speed: 0.85 },
];

/** Минут в день на новые уровни; плюс extra — перепрохождения (0 или 15). */
export const NEW_LEVEL_MINUTES = 20;
export const EXTRA_MINUTES = 15;

/** Ожидаемое время уровня с поражениями: минимум 8 ходов ≈ 1,6 мин, 20 ходов ≈ 3,8 мин (с проигрышами). */
export function levelMinutes(l: ModelLevel, p: Profile): number {
  const base = 0.5 + l.target * 0.13;
  const lose = Math.min(0.45, Math.max(0.03, (l.target - 8) * 0.025 + (l.challenge ? 0.08 : 0) + (p.id === 'weak' ? 0.08 : p.id === 'strong' ? -0.04 : 0)));
  return base * p.speed * (1 + (0.6 * lose) / (1 - lose));
}

/**
 * Звёзды по уровням со средним mean: сложные уровни получают меньше; округление — с переносом ошибки
 * (детерминированно, средний итог совпадает с профилем).
 */
export function starsFor(levels: ModelLevel[], mean: number): number[] {
  const avg = levels.reduce((s, l) => s + l.target, 0) / levels.length;
  let err = 0;
  return levels.map((l) => {
    const want = Math.max(1, Math.min(3, mean + (avg - l.target) * 0.06)) + err;
    const s = Math.max(1, Math.min(3, Math.round(want)));
    err = want - s;
    return s;
  });
}

// ---------------------------------------------------------------------------
// Цели покупок

type Goal =
  | { kind: 'building'; district: DistrictId; index: number; step: 1 | 2 | 3; bolts: number }
  | { kind: 'road'; district: DistrictId; road: number; step: number; coins: number }
  | { kind: 'decor'; district: DistrictId; slot: number; coins: number }
  | { kind: 'upgrade'; id: string; level: number; coins: number }
  | { kind: 'skin'; index: number; coins: number; bolts: number };

/** Все цели района (постройки — по ступеням, дороги, украшения по одному в слоте). */
function districtGoals(d: DistrictId, pr: Prices): Goal[] {
  const out: Goal[] = [];
  for (const step of [1, 2, 3] as const) for (let i = 0; i < 10; i++) out.push({ kind: 'building', district: d, index: i, step, bolts: buildingBoltsAt(pr, d, i, step) });
  for (let step = 0; step < pr.roads.length; step++) for (let r = 0; r < ROADS_PER_DISTRICT; r++) out.push({ kind: 'road', district: d, road: r, step, coins: round5(pr.roads[step] * DISTRICT_MULT[d]) });
  pr.decor.forEach((coins, slot) => out.push({ kind: 'decor', district: d, slot, coins }));
  return out;
}

export function allGoals(pr: Prices = PRICES): Goal[] {
  return [
    ...DISTRICTS.flatMap((d) => districtGoals(d, pr)),
    ...UPGRADE_ORDER.map((u) => ({ kind: 'upgrade' as const, id: u.id, level: u.level, coins: pr.upgrades[u.id][u.level - 1] })),
    ...pr.skins.map((coins, index) => ({ kind: 'skin' as const, index, coins, bolts: 0 })),
    ...pr.skinBolts.map((bolts, index) => ({ kind: 'skin' as const, index: pr.skins.length + index, coins: 0, bolts })),
  ];
}

/** Сколько всего стоит мастерская района — для таблицы цен. */
export function priceTable(pr: Prices = PRICES) {
  return DISTRICTS.map((d) => {
    const g = districtGoals(d, pr);
    const sum = (f: (x: Goal) => boolean, key: 'bolts' | 'coins') => g.filter(f).reduce((s, x) => s + ((x as unknown as Record<string, number>)[key] ?? 0), 0);
    return {
      district: d,
      restore: sum((x) => x.kind === 'building' && x.step === 1, 'bolts'),
      upgrade: sum((x) => x.kind === 'building' && x.step === 2, 'bolts'),
      tuning: sum((x) => x.kind === 'building' && x.step === 3, 'bolts'),
      roads: sum((x) => x.kind === 'road', 'coins'),
      decor: sum((x) => x.kind === 'decor', 'coins'),
    };
  });
}

// ---------------------------------------------------------------------------
// Симуляция

export interface ChapterSummary {
  chapter: number;
  /** День, в который пройден последний уровень главы (с 1). */
  day: number;
  /** Доля восстановленных и улучшенных построек района главы (20 ступеней) к её концу. */
  share: number;
  /** Монет и болтов на руках в конце главы. */
  coinsLeft: number;
  boltsLeft: number;
  /** На что ушли монеты к концу главы (по всей игре): участки дорог из 36, украшения из 120, ступени прокачки из 6. */
  coinGoods: { roads: number; decor: number; upgrades: number };
}

/** Мастерская района главы после её уровня level (1–30; 0 — глава только началась, новое ещё не покупали). */
export interface PaceShot {
  level: number;
  restored: number;
  upgraded: number;
  tuned: number;
  car: number;
  boltsLeft: number;
}

/** Темп главы (часть Д задания 1.1.0): снимки и на каком уровне главы что закончено (null — позже уровня 90 и «хвоста»). */
export interface ChapterPace {
  chapter: number;
  /** Сколько построек района можно восстановить на остаток прошлой главы, сразу как район открылся. */
  startAffordable: number;
  shots: PaceShot[];
  /** Уровень (сквозной, с начала главы: 30 — конец главы, 45 — середина следующей; в «хвосте» — Infinity). */
  restoredAt: number | null;
  carAt: number | null;
  upgradedAt: number | null;
  tunedAt: number | null;
}

/**
 * Как игрок тратит болты. car — собирает машину мечты, как подсказывает цель в шапке мастерской: восстанавливает по
 * порядку, а когда этап машины ждёт ★★★ — копит на неё; потом добивает район, старые районы — после нового.
 * restore — сначала всё восстановить, потом всё улучшить, потом тюнинг (дешёвое первым).
 * mix — обычный игрок (по умолчанию): как car, но каждая вторая покупка — самое дешёвое улучшение до ★★ «по пути».
 */
export type BuyPlan = 'car' | 'restore' | 'mix';

export interface SimOptions {
  ads?: boolean;
  plan?: BuyPlan;
  /** Правило машины: tune — поздние этапы ждут ★★★ (Г1), count — старое, только число восстановленных. */
  carRule?: 'tune' | 'count';
}

/** Старое правило машины (до 1.1.0) — для сравнения «до и после». */
const OLD_CAR_NEED: readonly number[] = [1, 2, 3, 4, 6, 7, 8, 10];

export interface SimResult {
  pace: ChapterPace[];
  profile: Profile['id'];
  extra: number;
  chapters: ChapterSummary[];
  /** Минута игры, когда сделана первая покупка в мастерской. */
  firstBuyAt: number | null;
  /** Самая длинная пауза между покупками в первый час игры (минуты). */
  maxGapFirstHour: number;
  /** Дней «добирания» после уровня 90 (только перепрохождения) до покупки всего, кроме скинов; null — за 400 дней не добрал. */
  tailDays: number | null;
  /** Вехи хвоста (день после уровня 90, 0 — уже к концу): все тюнинги, все дороги, по украшению в каждом слоте, прокачка, скины. */
  milestones: { tuning: number | null; roads: number | null; decor: number | null; upgrades: number | null; skins: number | null };
  coinsTotal: number;
  boltsTotal: number;
}

/** Дней «добирать» не дольше — дальше считаем, что игрок не дойдёт. */
export const TAIL_MAX_DAYS = 400;

/**
 * opts.ads — «смотрит все ролики» (этап 11.1, по образцу Glowtrail): каждый день удваивает монеты первых побед
 * (первое прохождение и улучшение результата; за повтор ×2 не предлагается) — до rewarded_double_daily (3);
 * подсказка и «+5 ходов» за ролик монет не дают. Обычные профили роликов не смотрят — кривые и цели бесплатного игрока не меняются.
 */
export function simulate(levels: ModelLevel[], p: Profile, extra: number, pr: Prices = PRICES, opts: SimOptions = {}): SimResult {
  const adsPerDay = opts.ads ? AD_DEFAULTS.rewarded_double_daily : 0;
  const n = levels.length;
  const first = starsFor(levels, p.stars);
  const cap = starsFor(levels, p.maxStars).map((c, i) => Math.max(c, first[i]));
  const stars: number[] = new Array(n).fill(0);
  let coins = 0;
  let coinsTotal = 0;
  let boltsSpent = 0;
  let boltsBonus = 0;
  /** Сколько наград репутации уже выдано. */
  let repGiven = 0;
  const boltsEarned = () => stars.reduce((s, x) => s + BOLTS_PER_STAR * x, 0) + boltsBonus;
  const goals = allGoals(pr);
  const bought = new Set<Goal>();
  const plan = opts.plan ?? 'mix';
  /** План mix: следующая покупка — улучшение «по пути». */
  let aside = false;
  const oldCar = opts.carRule === 'count';
  type BGoal = Extract<Goal, { kind: 'building' }>;
  const bGoals = goals.filter((g): g is BGoal => g.kind === 'building');
  /** Ступени построек района: 10 чисел 0–3. */
  const steps = Object.fromEntries(DISTRICTS.map((d) => [d, new Array<number>(10).fill(0)])) as Record<DistrictId, number[]>;
  const count = (d: DistrictId, step: number) => steps[d].filter((x) => x >= step).length;
  const bGoal = (d: DistrictId, index: number, step: number) => bGoals.find((g) => g.district === d && g.index === index && g.step === step)!;
  /** Этапы машины собираются сами, как только открылись (они бесплатные). */
  const cars = Object.fromEntries(DISTRICTS.map((d) => [d, 0])) as Record<DistrictId, number>;
  const carTarget = (d: DistrictId) => {
    const id = oldCar ? undefined : CAR_TUNE[d][CAR_STAGES[cars[d]]];
    return id === undefined ? null : BUILDINGS[d].indexOf(id);
  };
  const buildCars = () => {
    for (const d of DISTRICTS)
      for (; cars[d] < CAR_STAGES.length; cars[d]++) {
        const t = carTarget(d);
        if (count(d, 1) < (oldCar ? OLD_CAR_NEED : CAR_NEED)[cars[d]] || (t !== null && steps[d][t] < 3)) break;
      }
  };
  const buyBuilding = (g: BGoal) => {
    bought.add(g);
    steps[g.district][g.index] = g.step;
    buildCars();
    aside = !aside;
  };
  /** Главная цель: следующая постройка или ★★★ для машины нового района, потом остальное. */
  const mainGoal = (opened: readonly DistrictId[], avail: BGoal[]): BGoal | undefined => {
    for (const d of opened) {
      if (cars[d] >= CAR_STAGES.length) continue;
      const t = carTarget(d);
      const next = steps[d].indexOf(0);
      if (t !== null && steps[d][t] > 0 && steps[d][t] < 3) return bGoal(d, t, steps[d][t] + 1);
      if (next >= 0) return bGoal(d, next, 1);
    }
    // Машины собраны: восстановить оставшееся, ★★ нового района, ★★ старых, потом ★★★ — старых районов вперёд.
    return [...avail].sort((x, y) => x.step - y.step || (x.step === 3 ? 1 : -1) * (DISTRICTS.indexOf(x.district) - DISTRICTS.indexOf(y.district)) || x.bolts - y.bolts)[0];
  };
  /** На что игрок сейчас копит болты (план car): машина нового района, потом район, потом старые районы. */
  const wanted = (bolts: number): BGoal | undefined => {
    const avail = bGoals.filter(ready).sort((x, y) => x.step - y.step || x.bolts - y.bolts);
    if (plan === 'restore') return avail[0];
    const opened = DISTRICTS.filter(open).reverse();
    if (plan === 'mix' && aside) {
      const up = avail.find((g) => g.step === 2 && g.district === opened[0]);
      // На улучшение ещё не хватает, а главную цель уже можно купить — игрок не ждёт.
      const main = mainGoal(opened, avail);
      if (up && (up.bolts <= bolts || !main || main.bolts > bolts)) return up;
    }
    return mainGoal(opened, avail);
  };
  let minute = 0;
  let day = 1;
  let firstBuyAt: number | null = null;
  const buyTimes: number[] = [];
  let done = 0;
  const open = (d: DistrictId) => done >= DISTRICT_AFTER[d];
  /** Бесплатные тюнинги испытаний, ещё не отданные постройке. */
  let tuningsPending = 0;

  /** Доступна ли цель: район открыт, предыдущая ступень куплена. */
  const ready = (g: Goal): boolean => {
    if (bought.has(g)) return false;
    if (g.kind === 'building') return open(g.district) && steps[g.district][g.index] === g.step - 1 && (g.step > 1 || steps[g.district].indexOf(0) === g.index);
    // Дорога двора кладётся участками по порядку (10В.6): участок r ступени s — после участка r − 1 той же ступени,
    // первый — после последнего участка прошлой ступени.
    if (g.kind === 'road') {
      const has = (road: number, step: number) => [...bought].some((b) => b.kind === 'road' && b.district === g.district && b.road === road && b.step === step);
      return open(g.district) && (g.road > 0 ? has(g.road - 1, g.step) : g.step === 0 || has(ROADS_PER_DISTRICT - 1, g.step - 1));
    }
    if (g.kind === 'decor') return open(g.district);
    if (g.kind === 'upgrade') return g.level === 1 || [...bought].some((b) => b.kind === 'upgrade' && b.id === g.id && b.level === g.level - 1);
    return true;
  };

  /** Покупки «пока хватает»: болты — сначала восстановление, потом улучшение, тюнинг (дешёвое первым), потом скины за болты; монеты — дешёвое первым, скины — в последнюю очередь. */
  const shop = () => {
    for (let changed = true; changed; ) {
      changed = false;
      // Подарок испытания: тюнинг самой дорогой улучшенной постройки — бесплатно.
      if (tuningsPending) {
        // Пока машина ждёт ★★★ — подарок ей, иначе самой дорогой улучшенной постройке.
        const waits = DISTRICTS.filter((d) => open(d) && plan !== 'restore' && carTarget(d) !== null);
        const ups = bGoals.filter((g) => g.step === 3 && ready(g)).sort((x, y) => y.bolts - x.bolts);
        const tg = waits.length ? ups.find((g) => waits.some((d) => g.district === d && g.index === carTarget(d))) : ups[0];
        if (tg) {
          buyBuilding(tg);
          tuningsPending--;
          changed = true;
        }
      }
      const bolts = boltsEarned() - boltsSpent;
      const b = wanted(bolts);
      if (b && b.bolts <= bolts) {
        buyBuilding(b);
        boltsSpent += b.bolts;
        changed = true;
      }
      // Скины за болты (этап 11.2) — только когда все постройки куплены: болты конечны, сначала мастерская.
      const sb = b ? undefined : goals.filter((g): g is Extract<Goal, { kind: 'skin' }> => g.kind === 'skin' && g.bolts > 0 && ready(g)).sort((x, y) => x.bolts - y.bolts)[0];
      if (sb && sb.bolts <= boltsEarned() - boltsSpent) {
        bought.add(sb);
        boltsSpent += sb.bolts;
        changed = true;
      }
      const c = goals
        .filter((g) => g.kind !== 'building' && !(g.kind === 'skin' && g.bolts > 0) && ready(g))
        .sort((x, y) => Number(x.kind === 'skin') - Number(y.kind === 'skin') || (x as { coins: number }).coins - (y as { coins: number }).coins)[0] as { coins: number; kind: string } | undefined;
      if (c && c.coins <= coins) {
        bought.add(c as Goal);
        coins -= c.coins;
        changed = true;
      }
      if (changed) {
        if (firstBuyAt === null) firstBuyAt = minute;
        buyTimes.push(minute);
        // Репутация: каждые REPUTATION_STEP ступеней построек и украшений — болты.
        giveRep();
      }
    }
  };

  // Заказы клиентов (этап 9.4): после обучения игрок выполняет лёгкий и средний заказ дня (по очку репутации;
  // трудный не считаем) и большой заказ недели (монеты, 3 очка); ступени репутации — болты.
  let orderPoints = 0;
  let tierGiven = 0;
  let orderDay = 0;
  function giveRep() {
    const n = (kind: Goal['kind']) => [...bought].filter((g) => g.kind === kind).length;
    const steps = n('building') + Math.min(DECOR_REP_MAX, n('decor')) + orderPoints;
    const level = Math.floor(steps / pr.repStep);
    for (; repGiven < level; repGiven++) boltsBonus += pr.repBolts;
    for (; tierGiven + 1 < REP_TIERS.length && level >= REP_TIERS[tierGiven + 1].level; tierGiven++) boltsBonus += REP_TIERS[tierGiven + 1].bolts;
  }
  const claimOrders = () => {
    if (done < 10) return;
    for (const r of DAILY_ORDER_REWARDS.slice(0, 2)) {
      if ('coins' in r) earnCoins(r.coins);
      else boltsBonus += r.bolts;
    }
    orderPoints += 2 * DAILY_POINTS;
    if (orderDay % 7 === 6) {
      earnCoins(WEEKLY_COINS);
      orderPoints += WEEKLY_POINTS;
    }
    orderDay++;
    giveRep();
  };
  const earnCoins = (c: number) => {
    coins += c;
    coinsTotal += c;
  };
  // «×2 монеты» за ролик в окне победы (этап 11.1): только у профиля «смотрит все ролики». Покупки за деньги
  // в модели не считаем (необязательны).
  let doublesLeft = 0;
  const winCoins = (c: number) => {
    earnCoins(c);
    if (c > 0 && doublesLeft > 0) {
      doublesLeft--;
      earnCoins(c);
    }
  };
  const replays: Record<number, number> = {};
  const chapters: ChapterSummary[] = [];
  // Награда дня (этап 9.2): игрок заходит каждый день — календарь идёт по кругу; скины 7-го дня (енот «Хром»,
  // золотая покраска — этап 11.2) — в первые недели по одному, дальше вместо них монеты. Подсказки не считаем.
  let calendarDay = 0;
  const claimCalendar = () => {
    const r = DAILY[calendarDay % 7];
    if ('coins' in r) earnCoins(r.coins);
    else if ('skins' in r && Math.floor(calendarDay / 7) >= r.skins.length) earnCoins(r.orCoins);
    calendarDay++;
  };
  // «Смена из 14 заказов» (этап 9.3): после обучения игрок закрывает заказ дня каждый день — монеты мира
  // и награды смены за 6 и 14 дней (подсказки за 3 не считаем); болты за 14 дней — в бонус.
  let shiftDay = 0;
  const claimShift = () => {
    if (done < 10) return;
    const world = done >= 60 ? 'factory' : done >= 30 ? 'scrapyard' : 'garage';
    earnCoins(SHIFT_COINS[world]);
    shiftDay = (shiftDay % 14) + 1;
    const m = MILESTONE_REWARD[shiftDay as Milestone];
    if (m) {
      earnCoins(m.coins ?? 0);
      boltsBonus += m.bolts ?? 0;
    }
  };
  // Темп глав: снимок после каждого 10-го уровня и уровни, на которых что закончено.
  const pace: ChapterPace[] = [];
  const shot = (p: ChapterPace, level: number) => {
    const d = DISTRICTS[p.chapter - 1];
    p.shots.push({ level, restored: count(d, 1), upgraded: count(d, 2), tuned: count(d, 3), car: cars[d], boltsLeft: boltsEarned() - boltsSpent });
  };
  const openChapter = (chapter: number) => {
    const d = DISTRICTS[chapter - 1];
    let left = boltsEarned() - boltsSpent;
    let n = 0;
    while (n < 10 && left >= bGoal(d, n, 1).bolts) left -= bGoal(d, n++, 1).bolts;
    const p: ChapterPace = { chapter, startAffordable: n, shots: [], restoredAt: null, carAt: null, upgradedAt: null, tunedAt: null };
    pace.push(p);
    shot(p, 0);
  };
  const markPace = (tail = false) => {
    for (const p of pace) {
      const d = DISTRICTS[p.chapter - 1];
      const at = tail ? Infinity : done - (p.chapter - 1) * 30;
      if (p.restoredAt === null && count(d, 1) === 10) p.restoredAt = at;
      if (p.carAt === null && cars[d] >= CAR_STAGES.length) p.carAt = at;
      if (p.upgradedAt === null && count(d, 2) === 10) p.upgradedAt = at;
      if (p.tunedAt === null && count(d, 3) === 10) p.tunedAt = at;
    }
  };
  const kindCount = (kind: Goal['kind']) => [...bought].filter((g) => g.kind === kind).length;
  const chapterShare = (d: DistrictId) => [...bought].filter((g) => g.kind === 'building' && g.district === d && g.step <= 2).length / 20;

  const playExtra = () => {
    let left = extra;
    for (const k of Object.keys(replays)) delete replays[Number(k)];
    while (left > 0) {
      // Сначала — уровни, где можно добрать звёзды; потом — повторы ради монет (сначала ещё не повторённые сегодня).
      const passed = Array.from({ length: done }, (_, i) => i);
      const improve = passed.find((i) => stars[i] < cap[i]);
      if (improve !== undefined) {
        const t = levelMinutes(levels[improve], p);
        left -= t;
        minute += t;
        winCoins(COINS_PER_STAR * (cap[improve] - stars[improve]));
        stars[improve] = cap[improve];
      } else {
        if (!passed.length) break;
        const i = passed.reduce((best, x) => ((replays[x] ?? 0) < (replays[best] ?? 0) ? x : best), passed[0]);
        const t = levelMinutes(levels[i], p) * 0.8;
        left -= t;
        minute += t;
        earnCoins(REPLAY_COINS[Math.min(replays[i] ?? 0, REPLAY_COINS.length - 1)]);
        replays[i] = (replays[i] ?? 0) + 1;
      }
      shop();
    }
  };

  // Верстак «Гаража» восстанавливается бесплатно.
  const freeFirst = bGoal('garage', 0, 1);
  freeFirst.bolts = 0;
  openChapter(1);
  while (done < n) {
    doublesLeft = adsPerDay;
    claimCalendar();
    // Заказы вчерашнего дня забираются при следующем заходе в мастерскую.
    claimOrders();
    let left = NEW_LEVEL_MINUTES;
    while (left > 0 && done < n) {
      const t = levelMinutes(levels[done], p);
      left -= t;
      minute += t;
      stars[done] = first[done];
      winCoins(FIRST_WIN_COINS + COINS_PER_STAR * first[done]);
      done++;
      // Испытание: шаг самой простой дороги сразу (все готовы — монеты) и ожидающий тюнинг (этап 6.4).
      if (levels[done - 1].challenge) {
        const r = goals.filter((g) => g.kind === 'road' && ready(g)).sort((x, y) => (x as { step: number }).step - (y as { step: number }).step)[0];
        if (r) bought.add(r);
        else earnCoins(CHALLENGE_ROAD_COINS);
        tuningsPending++;
      }
      // Район только что открылся: сколько в нём можно восстановить на старый остаток (до покупок).
      if (done < n && done % 30 === 0) openChapter(done / 30 + 1);
      shop();
      markPace();
      if (done % 10 === 0) shot(pace[Math.ceil(done / 30) - 1], ((done - 1) % 30) + 1);
      if (done % 30 === 0) {
        const d = DISTRICTS[done / 30 - 1];
        chapters.push({ chapter: done / 30, day, share: chapterShare(d), coinsLeft: coins, boltsLeft: boltsEarned() - boltsSpent, coinGoods: { roads: kindCount('road'), decor: kindCount('decor'), upgrades: kindCount('upgrade') } });
      }
    }
    claimShift();
    if (extra > 0) playExtra();
    day++;
  }

  // «Хвост»: после уровня 90 — только перепрохождения extra минут в день.
  const allOf = (f: (g: Goal) => boolean) => goals.filter(f).every((g) => bought.has(g));
  const checks = {
    tuning: () => allOf((g) => g.kind === 'building'),
    roads: () => allOf((g) => g.kind === 'road'),
    decor: () => allOf((g) => g.kind === 'decor'),
    upgrades: () => allOf((g) => g.kind === 'upgrade'),
    skins: () => allOf((g) => g.kind === 'skin'),
  };
  const milestones: SimResult['milestones'] = { tuning: null, roads: null, decor: null, upgrades: null, skins: null };
  const mark = (k: number) => {
    for (const key of Object.keys(checks) as (keyof typeof checks)[]) if (milestones[key] === null && checks[key]()) milestones[key] = k;
  };
  mark(0);
  let tailDays: number | null = null;
  const tailDone = () => checks.tuning() && checks.roads() && checks.decor() && checks.upgrades();
  if (tailDone()) tailDays = 0;
  // Добираем, пока не наступят все вехи (скины — тоже, хотя в «хвост» не входят).
  if (extra > 0) {
    for (let k = 1; k <= TAIL_MAX_DAYS && Object.values(milestones).some((v) => v === null); k++) {
      doublesLeft = adsPerDay;
      claimCalendar();
      claimShift();
      claimOrders();
      shop();
      playExtra();
      markPace(true);
      mark(k);
      if (tailDays === null && tailDone()) tailDays = k;
    }
  }
  const hour = buyTimes.filter((t) => t <= 60);
  let maxGap = 0;
  for (let i = 1; i < hour.length; i++) maxGap = Math.max(maxGap, hour[i] - hour[i - 1]);
  return { pace, profile: p.id, extra, chapters, firstBuyAt, maxGapFirstHour: Math.round(maxGap * 10) / 10, tailDays, milestones, coinsTotal, boltsTotal: boltsEarned() };
}

// ---------------------------------------------------------------------------
// Цели экономики (проверяют npm run sim-economy и тест)

export const GOALS = {
  /** Средний без перепрохождений: доля восстановленных и улучшенных построек района к концу каждой главы — не меньше. */
  averageShare: 0.85,
  /** Слабый без перепрохождений — не меньше. */
  weakShare: 0.75,
  /** Первая покупка — не позже (минута игры, средний). */
  firstBuy: 20,
  /** Пауза между покупками в первый час — не дольше (минуты, слабый и средний). */
  maxGap: 8,
  /** «Хвост» среднего с 15 мин в день: не меньше 14 дней и не дольше 45. */
  tail: [14, 45] as const,
};

/**
 * Дни до «куплено всё за монеты» — дороги, украшения, прокачка (90 уровней + «хвост»); null — не добрал за предел.
 * Ролики удваивают монеты, а ★★★ построек ждут болтов — с болтами сравнение роликов ничего бы не показало.
 */
export function progressDays(r: SimResult): number | null {
  const m = [r.milestones.roads, r.milestones.decor, r.milestones.upgrades];
  return m.some((x) => x === null) ? null : r.chapters[r.chapters.length - 1].day + Math.max(...(m as number[]));
}

/** На сколько процентов «смотрит все ролики» быстрее бесплатного (дни бесплатного / дни с роликами − 1). */
export function adSpeedup(free: SimResult, ads: SimResult): number | null {
  const a = progressDays(free);
  const b = progressDays(ads);
  return a === null || b === null || b === 0 ? null : (a / b - 1) * 100;
}

/** Цель профиля «смотрит все ролики» (средний, 15 мин в день): быстрее бесплатного на 25–35 %, но не вдвое (как в Glowtrail). */
export const ALL_ADS_SPEEDUP = { min: 25, max: 35 } as const;

/** Нарушенные цели (пусто — всё выполнено). */
export function checkGoals(runs: SimResult[]): string[] {
  const get = (id: Profile['id'], extra: number) => runs.find((r) => r.profile === id && r.extra === extra)!;
  const out: string[] = [];
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const avg0 = get('average', 0);
  const weak0 = get('weak', 0);
  for (const c of avg0.chapters) if (c.share < GOALS.averageShare) out.push(`средний без перепрохождений: глава ${c.chapter} — ${pct(c.share)} построек (нужно ≥ ${pct(GOALS.averageShare)})`);
  for (const c of weak0.chapters) if (c.share < GOALS.weakShare) out.push(`слабый без перепрохождений: глава ${c.chapter} — ${pct(c.share)} построек (нужно ≥ ${pct(GOALS.weakShare)})`);
  if (avg0.firstBuyAt === null || avg0.firstBuyAt > GOALS.firstBuy) out.push(`первая покупка у среднего — на ${Math.round(avg0.firstBuyAt ?? Infinity)} мин (нужно ≤ ${GOALS.firstBuy})`);
  for (const r of [avg0, weak0]) if (r.maxGapFirstHour > GOALS.maxGap) out.push(`${r.profile}: пауза между покупками в первый час ${r.maxGapFirstHour} мин (нужно ≤ ${GOALS.maxGap})`);
  const avg15 = get('average', EXTRA_MINUTES);
  if (avg15.tailDays === null || avg15.tailDays < GOALS.tail[0] || avg15.tailDays > GOALS.tail[1]) out.push(`«хвост» среднего с ${EXTRA_MINUTES} мин: ${avg15.tailDays ?? '> ' + TAIL_MAX_DAYS} дн. (нужно ${GOALS.tail[0]}–${GOALS.tail[1]})`);
  return out;
}

// ---------------------------------------------------------------------------
// Темп глав (часть Д задания 1.1.0): прогресс внутри главы — не слишком быстрый и не слишком медленный

/** Цели темпа для среднего без перепрохождений; уровни — от начала главы. */
export const PACE_GOALS = {
  /** В начале глав 2 и 3 на старый остаток — не больше стольких построек. */
  startAffordable: 3,
  /** Все постройки главы восстановлены (≈ 70–85 % главы). */
  restored: [21, 26] as const,
  /** Машина главы собрана (≈ 80–100 %: последний этап ждёт все 10 построек, поэтому нижняя граница — не строже восстановления). */
  car: [24, 30] as const,
  /** Все ★★ — не позже конца главы. */
  upgraded: 30,
  /** Пауза между покупками в первый час, мин. */
  maxGap: 5,
};

/** Нарушенные цели темпа (пусто — всё выполнено). avg0 — средний без перепрохождений, avg15 — с перепрохождениями. */
export function checkPace(avg0: SimResult, avg15: SimResult): string[] {
  const out: string[] = [];
  const at = (v: number | null) => (v === null || v === Infinity ? 'после уровня 90' : `на уровне ${v}`);
  const between = (v: number | null, [lo, hi]: readonly [number, number]) => v !== null && v >= lo && v <= hi;
  for (const p of avg0.pace) {
    const c = `глава ${p.chapter}`;
    if (p.chapter > 1 && p.startAffordable > PACE_GOALS.startAffordable) out.push(`${c}: на старый остаток сразу восстанавливается ${p.startAffordable} (нужно ≤ ${PACE_GOALS.startAffordable})`);
    if (!between(p.restoredAt, PACE_GOALS.restored)) out.push(`${c}: всё восстановлено ${at(p.restoredAt)} (нужно ${PACE_GOALS.restored.join('–')})`);
    if (!between(p.carAt, PACE_GOALS.car)) out.push(`${c}: машина готова ${at(p.carAt)} (нужно ${PACE_GOALS.car.join('–')})`);
    if (p.upgradedAt === null || p.upgradedAt > PACE_GOALS.upgraded) out.push(`${c}: все ★★ ${at(p.upgradedAt)} (нужно ≤ ${PACE_GOALS.upgraded})`);
  }
  if (avg0.maxGapFirstHour > PACE_GOALS.maxGap) out.push(`пауза в первый час ${avg0.maxGapFirstHour} мин (нужно ≤ ${PACE_GOALS.maxGap})`);
  if (avg15.milestones.tuning === null || avg15.milestones.tuning > GOALS.tail[1]) out.push(`все ★★★ с ${EXTRA_MINUTES} мин в день — ${avg15.milestones.tuning ?? '> ' + TAIL_MAX_DAYS} дн. после уровня 90 (нужно ≤ ${GOALS.tail[1]})`);
  return out;
}

/**
 * Предложенные цены болтов (часть Д): ждут согласия заказчика, в игре пока действуют PRICES. Показать —
 * npm run sim-economy -- --proposal. Дороже всего ★★★, репутация даёт меньше болтов, цены районов ровные: доход болтов
 * от главы к главе не растёт, и с множителями 1,6 и 2,3 «Свалка» и «Завод» не достраиваются.
 */
export const PROPOSED_PRICES: Prices = {
  ...PRICES,
  restore: [3, 6, 6, 6, 7, 8, 8, 9, 12, 13],
  upgradeK: 1.1,
  tuningK: 2,
  boltsMult: { garage: 1, scrapyard: 1, factory: 1 },
  repBolts: 2,
};
