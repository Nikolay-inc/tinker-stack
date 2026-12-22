// SaveService — единая точка сохранения: load/save, версия формата, playerId.
// Сейчас данные лежат в localStorage; для облака достаточно подменить бэкенд (setBackend)
// на реализацию с тем же интерфейсом — остальной код игры не меняется.

import { defaultEconomy, normalizeEconomy, type Economy } from '../core/economy';

export const SAVE_VERSION = 15;
export const SAVE_KEY = 'tinker-stack.save';
export const MAX_LOG = 2000;

export interface Progress {
  /** Номер максимального открытого уровня. */
  unlocked: number;
  /** Лучшие звёзды по уровням. */
  stars: Record<number, number>;
  /** Сколько раз начинали каждый уровень. */
  attempts: Record<number, number>;
  /** Поражений подряд на уровне (сбрасывается победой). */
  lossStreak: Record<number, number>;
  /** Пропущенные уровни. */
  skipped: Record<number, boolean>;
  muted: boolean;
  /** Музыка включена и громкость музыки / эффектов 0…1 (v7, настройки устройства; музыка — с этапа 10.4). */
  musicOn: boolean;
  musicVolume: number;
  sfxVolume: number;
  /** Язык интерфейса (ru / en / uk); пусто — как в системе. */
  language: string;
  /** Вибрация (v11, настройка устройства, этап 10А.2). */
  vibration: boolean;
}

/** Профиль: постоянный случайный UUID — по нему потом привяжется облачный аккаунт. */
export interface Profile {
  playerId: string;
  createdAt: string;
  hintsUsed: number;
  /** Окно «войди или зарегистрируйся» после первой победы уже показывали. */
  accountAsked: boolean;
  /** Какие подсказки обучения уже показаны (каждая — один раз), src/tutorial.ts. */
  tipsSeen: string[];
  /** Имя игрока (v7); null — «Механик» по языку. nameAsked — окно «Как тебя зовут?» уже показывали. */
  name: string | null;
  nameAsked: boolean;
  /** Аватар — цвет комбинезона енота (src/core/avatars.ts). */
  avatar: number;
  /** Серия дней игры подряд, лучшая серия и последний день игры (YYYY-MM-DD по местному времени). */
  dayStreak: number;
  bestDayStreak: number;
  lastPlayDay: string;
}

export type EventType =
  | 'session'
  | 'start'
  | 'win'
  | 'lose'
  | 'abandon'
  | 'hint_used'
  | 'magnet_used'
  | 'extra_moves'
  | 'auto_ease'
  | 'level_skipped'
  | 'signup'
  | 'login'
  | 'logout'
  | 'account_prompt'
  | 'move'
  | 'earn_hint_click'
  | 'auto_hint'
  | 'workshop'
  | 'upgrade'
  | 'key_used'
  | 'spare_used'
  | 'hint_bought'
  | 'daily_reward'
  | 'shift_win'
  | 'order_claim'
  /** Картинка не загрузилась — игра перешла на графику в коде (этап 10Б.1), id — имя картинки. */
  | 'art_fallback'
  | 'crash_recover'
  // Реклама и покупки (этап 11.1, имена — как в Glowtrail).
  | 'ad_offer_show'
  | 'ad_unavailable'
  | 'ad_reward'
  | 'reward_claim'
  | 'ad_interstitial'
  | 'store_view'
  | 'store_unavailable'
  | 'purchase_start'
  | 'purchase_done'
  | 'purchase_restored'
  | 'purchase_fail'
  | 'restore'
  | 'starter_offer'
  | 'currency_earn'
  | 'privacy_options'
  // Скины (этап 11.2): покупка (item, currency, amount), надеть (item), получен в награду (item, source).
  | 'skin_buy'
  | 'skin_equip'
  | 'skin_grant';

export interface LogEvent {
  /** Время события, ISO. */
  t: string;
  ev: EventType;
  level?: number;
  attempt?: number;
  /** Длительность попытки, мс. */
  ms?: number;
  moves?: number;
  /** Лимит ходов на момент события. */
  limit?: number;
  stars?: number;
  undos?: number;
  /** Причина поражения: кончились ходы или ходов нет. */
  reason?: 'moves' | 'stuck';
  /** Серия поражений подряд. */
  streak?: number;
  /** Облегчение: step1/step2 — заранее посчитанный шаг (npm run ease); shelf/moves — запасной вариант (+1 полка / +3 хода). */
  ease?: 'shelf' | 'moves' | 'step1' | 'step2';
  added?: number;
  /** Награда за победу (событие win): монеты и новые болты. */
  coins?: number;
  bolts?: number;
  /** Способ хода (событие move): тап по двум полкам или перетаскивание. */
  method?: 'tap' | 'drag';
  /** Мастерская (событие workshop): что сделано, с чем, ступень и цена. */
  /** День календаря награды (событие daily_reward), 1–7. */
  day?: number;
  what?: 'building' | 'road' | 'decor' | 'car' | 'tuning' | 'challenge';
  /** Подсказка (событие hint_used): бесплатная на сегодня, из запаса или на уровне обучения (без лимита). */
  hint?: 'free' | 'bank' | 'tutorial';
  /** Прокачка (событие upgrade) — id бустера (magnet/shelf/key), step — новый уровень, price — монеты. */
  id?: string;
  step?: number;
  price?: number;
  currency?: 'coins' | 'bolts';
  /** Реклама (этап 11.1): место ролика, причина «нет ролика», источник (магазин, предложение), товар, итог, количество. */
  place?: string;
  error?: string;
  source?: string;
  product?: string;
  value?: string;
  amount?: number;
  item?: string;
}

export interface SaveData {
  version: number;
  profile: Profile;
  progress: Progress;
  /** Валюты (v2): монеты и болты, выданные награды. */
  economy: Economy;
  log: LogEvent[];
}

/** Хранилище «ключ → строка». */
export interface SaveBackend {
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
  /** Дописать отложенные записи на диск (Preferences в приложении); у остальных — нечего. */
  flush?(): Promise<void>;
}

/** localStorage; если он недоступен или бросает (приватный режим, квота) — игра работает без сохранения. */
export const localStorageBackend: SaveBackend = {
  read(key) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  write(key, value) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* хранилище недоступно — продолжаем в памяти */
    }
  },
  remove(key) {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      /* ничего */
    }
  },
};

/** Хранилище в памяти — для тестов. */
export function memoryBackend(initial: Record<string, string> = {}): SaveBackend & { dump(): Record<string, string> } {
  const mem = new Map(Object.entries(initial));
  return {
    read: (k) => mem.get(k) ?? null,
    write: (k, v) => void mem.set(k, v),
    remove: (k) => void mem.delete(k),
    dump: () => Object.fromEntries(mem),
  };
}

export const defaultProgress = (): Progress => ({ unlocked: 1, stars: {}, attempts: {}, lossStreak: {}, skipped: {}, muted: false, musicOn: true, musicVolume: 0.6, sfxVolume: 1, language: '', vibration: true });

/** Случайный UUID v4 (crypto.randomUUID, если есть). */
export function newPlayerId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    /* нет crypto — ниже запасной вариант */
  }
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[Math.floor(Math.random() * 4)]}${hex(3)}-${hex(12)}`;
}

export const defaultProfile = (): Profile => ({ playerId: newPlayerId(), createdAt: new Date().toISOString(), hintsUsed: 0, accountAsked: false, tipsSeen: [], name: null, nameAsked: false, avatar: 0, dayStreak: 0, bestDayStreak: 0, lastPlayDay: '' });

export const emptySave = (): SaveData => ({ version: SAVE_VERSION, profile: defaultProfile(), progress: defaultProgress(), economy: defaultEconomy(), log: [] });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function parse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function normalizeProgress(raw: unknown): Progress {
  const p = defaultProgress();
  if (!isObj(raw)) return p;
  if (typeof raw.unlocked === 'number' && raw.unlocked >= 1) p.unlocked = Math.floor(raw.unlocked);
  for (const key of ['stars', 'attempts', 'lossStreak', 'skipped'] as const) {
    if (isObj(raw[key])) (p as unknown as Record<string, unknown>)[key] = { ...(raw[key] as object) };
  }
  if (typeof raw.muted === 'boolean') p.muted = raw.muted;
  if (typeof raw.musicOn === 'boolean') p.musicOn = raw.musicOn;
  if (typeof raw.vibration === 'boolean') p.vibration = raw.vibration;
  for (const key of ['musicVolume', 'sfxVolume'] as const) {
    const v = raw[key];
    if (typeof v === 'number' && Number.isFinite(v)) p[key] = Math.max(0, Math.min(1, v));
  }
  if (typeof raw.language === 'string' && /^(ru|en|uk)?$/.test(raw.language)) p.language = raw.language;
  return p;
}

function normalizeProfile(raw: unknown): Profile {
  const p = defaultProfile();
  if (!isObj(raw)) return p;
  if (typeof raw.playerId === 'string' && raw.playerId.length >= 8) p.playerId = raw.playerId;
  if (typeof raw.createdAt === 'string') p.createdAt = raw.createdAt;
  if (typeof raw.hintsUsed === 'number' && raw.hintsUsed >= 0) p.hintsUsed = Math.floor(raw.hintsUsed);
  if (typeof raw.accountAsked === 'boolean') p.accountAsked = raw.accountAsked;
  if (Array.isArray(raw.tipsSeen)) p.tipsSeen = [...new Set(raw.tipsSeen.filter((x): x is string => typeof x === 'string'))];
  if (typeof raw.name === 'string' && raw.name.trim()) p.name = raw.name.slice(0, 16);
  if (typeof raw.nameAsked === 'boolean') p.nameAsked = raw.nameAsked;
  if (typeof raw.avatar === 'number' && Number.isInteger(raw.avatar) && raw.avatar >= 0) p.avatar = raw.avatar;
  for (const key of ['dayStreak', 'bestDayStreak'] as const) {
    const v = raw[key];
    if (typeof v === 'number' && v >= 0) p[key] = Math.floor(v);
  }
  if (typeof raw.lastPlayDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastPlayDay)) p.lastPlayDay = raw.lastPlayDay;
  return p;
}

function normalizeLog(raw: unknown): LogEvent[] {
  return Array.isArray(raw) ? raw.filter((e): e is LogEvent => isObj(e) && typeof e.ev === 'string').slice(-MAX_LOG) : [];
}

/**
 * Приводит сырые данные любой версии к текущей. Шаги идут цепочкой (v1 → v2 → …), поэтому любое старое
 * сохранение доходит до текущей версии; playerId не теряется.
 * v1 — профиль, прогресс и лог.
 * v2 — добавлен раздел economy (монеты и болты; у старого игрока — с нуля), progress.language (пусто — язык системы)
 *      и profile.tipsSeen (показанные подсказки обучения, у старого игрока — пусто).
 * v3 — болты считаются из звёзд (economy.boltsEarned → boltsBonus, в v2 болты не начислялись), economy.replays —
 *      повторы уровней без улучшения за день. Переводит normalizeEconomy.
 * v4 — economy.workshop: мастерская (постройки, дороги, украшения, машина мечты, награды испытаний); у старого
 *      игрока — пустая. Заполняет normalizeEconomy.
 * v5 — economy.upgrades: прокачка бустеров (магнит, запасная полка, ключ); у старого игрока — нули. Заполняет
 *      normalizeEconomy.
 * v6 — economy.hints: подсказки (запас и бесплатные за день); у старого игрока — запас 3, как у нового. Заполняет
 *      normalizeEconomy.
 * v7 — профиль: имя (nameAsked), аватар, серия дней; прогресс: музыка и громкость музыки и эффектов. У старого
 *      игрока — значения по умолчанию (normalizeProfile / normalizeProgress).
 * v8 — economy.daily (календарь на 7 дней) и economy.skins (редкие еноты); у старого игрока — пусто
 *      (normalizeEconomy).
 * v10 — economy.orders: заказы клиентов и очки репутации за них; у старого игрока — пусто.
 * v11 — progress.vibration: вибрация (по умолчанию включена).
 * v9 — economy.shift: «Смена из 14 заказов» (закрытые дни, награды, заказ дня); у старого игрока — пусто.
 * v12 — economy.shop: покупки и реклама (этап 11.1: «Без рекламы», стартовый набор, транзакции, счётчики роликов);
 *      у старого игрока — ничего не куплено (normalizeEconomy).
 * v13 — economy.style: скины деталей, стеллажа, лампы и машины (этап 11.2); у старого игрока — то, что есть сразу.
 * v14 — Украшения 2.0 (1.1): economy.workshop.decor { bought, legacy, placed } вместо { owned, placed } по слотам и
 *      economy.shop.decor (премиум). Старые покупки — в legacy по прежним ценам, на карте — ближайшие новые украшения
 *      на ближайших местах (normalizeDecor в src/core/decor.ts).
 * v15 — новые цены построек (1.1): economy.workshop.old — ступени и уровень репутации, полученные до обновления, по
 *      прежним ценам, поэтому баланс болтов не меняется (normalizeWorkshop).
 */
export function migrate(raw: unknown): SaveData {
  if (!isObj(raw) || typeof raw.version !== 'number') return emptySave();
  let data: Record<string, unknown> = { ...raw };
  if ((data.version as number) < 2) {
    // v1 → v2: экономики ещё не было — валюты с нуля, награды за уже пройденное не выдавались.
    data = { ...data, version: 2, economy: defaultEconomy() };
  }
  return {
    version: SAVE_VERSION,
    profile: normalizeProfile(data.profile),
    progress: normalizeProgress(data.progress),
    economy: normalizeEconomy(data.economy),
    log: normalizeLog(data.log),
  };
}

class SaveServiceImpl {
  private backend: SaveBackend = localStorageBackend;
  private cache: SaveData | null = null;
  private listeners = new Set<(data: SaveData) => void>();

  /** Подписка на каждое сохранение (облачная синхронизация). Возвращает функцию отписки. */
  subscribe(fn: (data: SaveData) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Заменить сохранение целиком (после слияния с облаком, выхода из аккаунта). */
  replace(data: SaveData) {
    this.save(migrate(JSON.parse(JSON.stringify(data))));
  }

  /** Подменить хранилище (облако, тесты). Сбрасывает кэш. */
  setBackend(backend: SaveBackend) {
    this.backend = backend;
    this.cache = null;
  }

  /** Загружает сохранение (из кэша, если уже загружено). Новому игроку сразу создаёт и сохраняет playerId. */
  load(): SaveData {
    if (this.cache) return this.cache;
    const raw = parse(this.backend.read(SAVE_KEY));
    const data = migrate(raw);
    if (!isObj(raw) || raw.version !== SAVE_VERSION) this.write(data);
    this.cache = data;
    return data;
  }

  save(data: SaveData) {
    const d = { ...data, version: SAVE_VERSION, log: data.log.slice(-MAX_LOG) };
    this.cache = d;
    this.write(d);
    for (const fn of this.listeners) fn(d);
  }

  /** Изменить сохранение функцией и записать. */
  update(fn: (data: SaveData) => void): SaveData {
    const d: SaveData = JSON.parse(JSON.stringify(this.load()));
    fn(d);
    this.save(d);
    return d;
  }

  /** Стереть прогресс и статистику. playerId сохраняется — это тот же игрок. */
  reset() {
    const playerId = this.load().profile.playerId;
    const fresh = emptySave();
    fresh.profile.playerId = playerId;
    this.save(fresh);
  }

  /** Дописать сохранение на диск сразу (приложение сворачивают, выход из игры). */
  flush(): Promise<void> {
    return this.backend.flush?.() ?? Promise.resolve();
  }

  private write(d: SaveData) {
    this.backend.write(SAVE_KEY, JSON.stringify(d));
  }
}

export const SaveService = new SaveServiceImpl();
