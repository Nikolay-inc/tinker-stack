// Заказы клиентов (этап 9.4, по образцу заданий жителей — quests.ts и questState.ts Glowtrail): 3 заказа в день
// (лёгкий, средний, трудный; награды — монеты, болты, болты) и большой заказ на неделю (монеты). Каждый заказ даёт
// очки репутации мастерской (src/core/workshop.ts, reputation). Заказы выбираются детерминированно по дню и только
// из того, что игрок уже видел: магнит, смена, ржавчина, ящики, замки, очередь — после первого уровня с ними;
// «улучши результат» — только если есть что улучшать. Прогресс копится от событий игры. Чистые функции.

export type OrderKind = 'win' | 'stars' | 'three' | 'gears' | 'wheels' | 'nohint' | 'magnet' | 'shift' | 'improve' | 'rust' | 'box' | 'lock' | 'queue';
export const ORDER_KINDS: readonly OrderKind[] = ['win', 'stars', 'three', 'gears', 'wheels', 'nohint', 'magnet', 'shift', 'improve', 'rust', 'box', 'lock', 'queue'];

/** Клиенты мастерской; сторож свалки приходит, когда игрок видел её механики. */
export type ClientId = 'grandpa' | 'courier' | 'racer' | 'farmer' | 'watchman';
export const CLIENTS: readonly ClientId[] = ['grandpa', 'courier', 'racer', 'farmer', 'watchman'];

/** Кто просит заказ этого вида (по характеру: дед — седан и ржавчина, курьер — быстро, гонщица — звёзды и магнит…). */
export const CLIENT_OF: Record<OrderKind, ClientId> = {
  win: 'grandpa',
  three: 'grandpa',
  improve: 'grandpa',
  rust: 'grandpa',
  nohint: 'courier',
  shift: 'courier',
  stars: 'racer',
  magnet: 'racer',
  gears: 'farmer',
  wheels: 'farmer',
  box: 'watchman',
  lock: 'watchman',
  queue: 'watchman',
};

export interface Order {
  /** Уникален в пределах дня/недели. */
  id: string;
  kind: OrderKind;
  target: number;
  progress: number;
  reward: { coins: number } | { bolts: number };
  /** Большой заказ недели. */
  big?: boolean;
  client: ClientId;
  claimed: boolean;
}

export interface OrdersState {
  day: string;
  daily: Order[];
  /** Неделя (понедельник YYYY-MM-DD) и большой заказ. */
  week: string;
  weekly: Order | null;
  /** Очки репутации за все забранные заказы (только растут; слияние — максимум). */
  points: number;
  /** Последняя ступень репутации, о которой игрок узнал (окно «Новая ступень» — один раз). */
  tierSeen: number;
  /** Уровень репутации, о котором игрок уже знает (1.1.0); null — старое сохранение: считаем, что знает о нынешнем. */
  levelSeen: number | null;
}

export const defaultOrders = (): OrdersState => ({ day: '', daily: [], week: '', weekly: null, points: 0, tierSeen: 0, levelSeen: 0 });

/**
 * Награды: лёгкий — монеты, средний и трудный — болты; большой — монеты. Очки репутации: дневной — 1, большой — 3.
 * Монет немного — они держат «хвост» экономики (npm run sim-economy).
 */
export const DAILY_REWARDS: readonly Order['reward'][] = [{ coins: 10 }, { bolts: 2 }, { bolts: 3 }];
export const WEEKLY_COINS = 40;
export const DAILY_POINTS = 1;
export const WEEKLY_POINTS = 3;

/** Что игрок уже видел (по пройденным уровням) — от этого зависят виды заказов. */
export interface OrderContext {
  magnet: boolean;
  shift: boolean;
  rust: boolean;
  box: boolean;
  lock: boolean;
  queue: boolean;
  /** Есть пройденный уровень меньше чем на 3 звезды. */
  improvable: boolean;
}

type Need = keyof OrderContext | null;
type PoolItem = [OrderKind, number, Need];

const POOLS: Record<'easy' | 'mid' | 'hard' | 'weekly', PoolItem[]> = {
  easy: [
    ['win', 2, null],
    ['stars', 4, null],
    ['gears', 6, null],
  ],
  mid: [
    ['win', 4, null],
    ['stars', 7, null],
    ['wheels', 2, null],
    ['nohint', 2, null],
    ['magnet', 2, 'magnet'],
    ['shift', 1, 'shift'],
  ],
  hard: [
    ['three', 2, null],
    ['wheels', 4, null],
    ['improve', 1, 'improvable'],
    ['rust', 2, 'rust'],
    ['box', 2, 'box'],
    ['lock', 2, 'lock'],
    ['queue', 2, 'queue'],
  ],
  weekly: [
    ['win', 15, null],
    ['stars', 35, null],
    ['three', 8, null],
    ['wheels', 20, null],
  ],
};
const TIERS = ['easy', 'mid', 'hard'] as const;

const allowed = (need: Need, ctx: OrderContext) => need === null || !!ctx[need];

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let s = (h >>> 0) % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const make = (item: PoolItem, id: string, reward: Order['reward'], big = false): Order => ({
  id,
  kind: item[0],
  target: item[1],
  progress: 0,
  reward,
  big: big || undefined,
  client: CLIENT_OF[item[0]],
  claimed: false,
});

/** Три заказа дня — по возможности от разных клиентов. */
export function dailyOrders(day: string, ctx: OrderContext): Order[] {
  const rnd = rng(`d:${day}`);
  const clients = new Set<ClientId>();
  return TIERS.map((tier, i) => {
    const pool = POOLS[tier].filter((p) => allowed(p[2], ctx));
    const fresh = pool.filter((p) => !clients.has(CLIENT_OF[p[0]]));
    const from = fresh.length ? fresh : pool;
    const item = from[Math.floor(rnd() * from.length)];
    clients.add(CLIENT_OF[item[0]]);
    return make(item, `${day}:${i}:${item[0]}`, DAILY_REWARDS[i]);
  });
}

/** Понедельник недели дня. */
export function weekOf(day: string): string {
  const d = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function weeklyOrder(week: string, ctx: OrderContext): Order {
  const rnd = rng(`w:${week}`);
  const pool = POOLS.weekly.filter((p) => allowed(p[2], ctx));
  const item = pool[Math.floor(rnd() * pool.length)];
  return make(item, `${week}:w:${item[0]}`, { coins: WEEKLY_COINS }, true);
}

/** Новый день / неделя — новые заказы (незабранные старые пропадают). */
export function ensureOrders(s: OrdersState, today: string, ctx: OrderContext): OrdersState {
  let q = s;
  if (q.day !== today) q = { ...q, day: today, daily: dailyOrders(today, ctx) };
  const week = weekOf(today);
  if (q.week !== week) q = { ...q, week, weekly: weeklyOrder(week, ctx) };
  return q;
}

// ---------------------------------------------------------------------------
// События игры → прогресс

export type OrderEvent =
  | { type: 'win'; stars: number; improved: boolean; hint: boolean; rust: boolean; box: boolean; lock: boolean; queue: boolean }
  /** Слияние: собрана деталь ранга rank (2 — шестерёнка, 3 — колесо). */
  | { type: 'merge'; rank: number }
  | { type: 'magnet' }
  | { type: 'shift' };

function gain(kind: OrderKind, ev: OrderEvent): number {
  if (ev.type === 'merge') return (kind === 'gears' && ev.rank === 2) || (kind === 'wheels' && ev.rank === 3) ? 1 : 0;
  if (ev.type === 'magnet') return kind === 'magnet' ? 1 : 0;
  if (ev.type === 'shift') return kind === 'shift' ? 1 : 0;
  switch (kind) {
    case 'win':
      return 1;
    case 'stars':
      return ev.stars;
    case 'three':
      return ev.stars >= 3 ? 1 : 0;
    case 'improve':
      return ev.improved ? 1 : 0;
    case 'nohint':
      return ev.hint ? 0 : 1;
    case 'rust':
    case 'box':
    case 'lock':
    case 'queue':
      return ev[kind] ? 1 : 0;
    default:
      return 0;
  }
}

export const isDone = (q: Order) => q.progress >= q.target;
const all = (s: OrdersState) => [...s.daily, ...(s.weekly ? [s.weekly] : [])];

/** Применить событие; возвращает заказы, которые только что выполнены. */
export function applyOrderEvent(s: OrdersState, ev: OrderEvent): { state: OrdersState; completed: Order[] } {
  const completed: Order[] = [];
  let changed = false;
  const step = (q: Order): Order => {
    if (q.claimed || isDone(q)) return q;
    const g = gain(q.kind, ev);
    if (!g) return q;
    changed = true;
    const n = { ...q, progress: Math.min(q.target, q.progress + g) };
    if (isDone(n)) completed.push(n);
    return n;
  };
  const daily = s.daily.map(step);
  const weekly = s.weekly ? step(s.weekly) : null;
  return { state: changed ? { ...s, daily, weekly } : s, completed };
}

/** Сколько выполненных, но не забранных заказов (значок на вкладке и кнопке). */
export const ordersReady = (s: OrdersState) => all(s).filter((q) => isDone(q) && !q.claimed).length;

/** Забрать награду заказа: монеты или болты и очки репутации. */
export function claimOrder(s: OrdersState, id: string): { state: OrdersState; reward: Order['reward']; points: number } | null {
  const q = all(s).find((x) => x.id === id);
  if (!q || q.claimed || !isDone(q)) return null;
  const mark = (x: Order) => (x.id === id ? { ...x, claimed: true } : x);
  const points = q.big ? WEEKLY_POINTS : DAILY_POINTS;
  return { state: { ...s, daily: s.daily.map(mark), weekly: s.weekly ? mark(s.weekly) : null, points: s.points + points }, reward: q.reward, points };
}

// ---------------------------------------------------------------------------
// Сохранение

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function normalizeOrder(raw: unknown): Order | null {
  if (!isObj(raw) || !ORDER_KINDS.includes(raw.kind as OrderKind)) return null;
  const r = isObj(raw.reward) ? raw.reward : {};
  const reward = 'bolts' in r ? { bolts: num(r.bolts) } : { coins: num(r.coins) };
  const target = Math.max(1, num(raw.target));
  const kind = raw.kind as OrderKind;
  return {
    id: str(raw.id) || kind,
    kind,
    target,
    progress: Math.min(target, num(raw.progress)),
    reward,
    big: raw.big === true || undefined,
    client: CLIENTS.includes(raw.client as ClientId) ? (raw.client as ClientId) : CLIENT_OF[kind],
    claimed: raw.claimed === true,
  };
}

export function normalizeOrders(raw: unknown): OrdersState {
  const q = defaultOrders();
  if (!isObj(raw)) return { ...q, levelSeen: null };
  q.day = str(raw.day);
  q.daily = Array.isArray(raw.daily) ? raw.daily.map(normalizeOrder).filter((x): x is Order => !!x).slice(0, 3) : [];
  q.week = str(raw.week);
  q.weekly = normalizeOrder(raw.weekly);
  q.points = num(raw.points);
  q.tierSeen = num(raw.tierSeen);
  q.levelSeen = typeof raw.levelSeen === 'number' ? num(raw.levelSeen) : null;
  return q;
}

/** Слияние заказов одного дня/недели: прогресс — максимум, забрано — если забрано где-то. */
function mergeList(a: Order[], b: Order[]): Order[] {
  return a.map((x) => {
    const y = b.find((o) => o.id === x.id);
    return y ? { ...x, progress: Math.max(x.progress, y.progress), claimed: x.claimed || y.claimed } : x;
  });
}

/** Слияние устройств: заказы — по более позднему дню/неделе (в один день — поштучно), очки и ступень — максимум. */
export function mergeOrders(a: OrdersState, b: OrdersState): OrdersState {
  const daySrc = a.day === b.day ? { day: a.day, daily: mergeList(a.daily, b.daily) } : a.day > b.day ? { day: a.day, daily: a.daily } : { day: b.day, daily: b.daily };
  const weekSrc =
    a.week === b.week
      ? { week: a.week, weekly: a.weekly && b.weekly ? mergeList([a.weekly], [b.weekly])[0] : (a.weekly ?? b.weekly) }
      : a.week > b.week
        ? { week: a.week, weekly: a.weekly }
        : { week: b.week, weekly: b.weekly };
  return { ...daySrc, ...weekSrc, points: Math.max(a.points, b.points), tierSeen: Math.max(a.tierSeen, b.tierSeen), levelSeen: a.levelSeen === null ? b.levelSeen : b.levelSeen === null ? a.levelSeen : Math.max(a.levelSeen, b.levelSeen) };
}
