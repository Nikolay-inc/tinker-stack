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
import { buildingBoltsAt, CHALLENGE_ROAD_COINS, DISTRICT_AFTER, DISTRICT_MULT, DISTRICTS, PRICES, REP_TIERS, ROADS_PER_DISTRICT, UPGRADE_ORDER, type DistrictId, type Prices } from './workshopData';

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
}

export interface SimResult {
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
export function simulate(levels: ModelLevel[], p: Profile, extra: number, pr: Prices = PRICES, opts: { ads?: boolean } = {}): SimResult {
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
    if (g.kind === 'building') return open(g.district) && (g.step === 1 || [...bought].some((b) => b.kind === 'building' && b.district === g.district && b.index === g.index && b.step === g.step - 1));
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
        const tg = goals.filter((g): g is Extract<Goal, { kind: 'building' }> => g.kind === 'building' && g.step === 3 && ready(g)).sort((x, y) => y.bolts - x.bolts)[0];
        if (tg) {
          bought.add(tg);
          tuningsPending--;
          changed = true;
        }
      }
      const bolts = boltsEarned() - boltsSpent;
      const b = goals.filter((g): g is Extract<Goal, { kind: 'building' }> => g.kind === 'building' && ready(g)).sort((x, y) => x.step - y.step || x.bolts - y.bolts)[0];
      if (b && b.bolts <= bolts) {
        bought.add(b);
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
      shop();
      if (done % 30 === 0) {
        const d = DISTRICTS[done / 30 - 1];
        chapters.push({ chapter: done / 30, day, share: chapterShare(d), coinsLeft: coins, boltsLeft: boltsEarned() - boltsSpent });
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
      mark(k);
      if (tailDays === null && tailDone()) tailDays = k;
    }
  }
  const hour = buyTimes.filter((t) => t <= 60);
  let maxGap = 0;
  for (let i = 1; i < hour.length; i++) maxGap = Math.max(maxGap, hour[i] - hour[i - 1]);
  return { profile: p.id, extra, chapters, firstBuyAt, maxGapFirstHour: Math.round(maxGap * 10) / 10, tailDays, milestones, coinsTotal, boltsTotal: boltsEarned() };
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

/** Дни до «всё куплено» (90 уровней + «хвост»); null — не добрал за предел. */
export function progressDays(r: SimResult): number | null {
  return r.tailDays === null ? null : r.chapters[r.chapters.length - 1].day + r.tailDays;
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
