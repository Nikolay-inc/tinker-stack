// Правила рекламы и покупок без SDK и без Phaser (этап 11.1, перенесено из Glowtrail, покрыты тестами): когда можно
// предложить ролик, когда показать межуровневую рекламу, когда предложить стартовый набор. Числа — AD_DEFAULTS
// (в Glowtrail — Remote Config; здесь он появится на этапе 12.2, значения по умолчанию те же).

import type { ShopState } from '../core/shop';

/** Места роликов по выбору игрока: подсказка, «+5 ходов» на «Почти!», ×2 монеты в окне победы. */
export type RewardedPlace = 'hint' | 'extra_moves' | 'double_coins';
export const REWARDED_PLACES: readonly RewardedPlace[] = ['hint', 'extra_moves', 'double_coins'];

/** Своё правило места: выключатель и лимит в день (Infinity — только общий лимит). */
export interface PlaceRule {
  enabled: boolean;
  daily: number;
}

/** Числа рекламы — как значения по умолчанию Remote Config Glowtrail; межуровневая включена с 15-го уровня. */
export const AD_DEFAULTS = {
  ads_enabled: true,
  interstitial_enabled: true,
  ads_interstitial_from_level: 15,
  ads_interstitial_every_n_levels: 3,
  ads_interstitial_min_gap_sec: 180,
  ads_session_grace_sec: 180,
  rewarded_daily_cap: 12,
  rewarded_double_daily: 3,
  rewarded_moves_daily: 5,
} as const;

export type AdValues = { -readonly [K in keyof typeof AD_DEFAULTS]: (typeof AD_DEFAULTS)[K] extends boolean ? boolean : number };

export interface AdSettings {
  enabled: boolean;
  /** Межуровневая реклама включена. */
  interstitial: boolean;
  rewardedCap: number;
  fromLevel: number;
  everyN: number;
  minGapMs: number;
  graceMs: number;
  places: Record<RewardedPlace, PlaceRule>;
}

export function adSettings(r: AdValues = AD_DEFAULTS): AdSettings {
  const rule = (enabled: boolean, daily: number): PlaceRule => ({ enabled, daily: Math.max(0, Math.floor(daily)) });
  return {
    enabled: r.ads_enabled,
    interstitial: r.interstitial_enabled,
    rewardedCap: Math.floor(r.rewarded_daily_cap),
    fromLevel: Math.max(1, Math.floor(r.ads_interstitial_from_level)),
    everyN: Math.max(1, Math.floor(r.ads_interstitial_every_n_levels)),
    minGapMs: r.ads_interstitial_min_gap_sec * 1000,
    graceMs: r.ads_session_grace_sec * 1000,
    places: {
      hint: { enabled: true, daily: Infinity },
      extra_moves: rule(true, r.rewarded_moves_daily),
      double_coins: rule(true, r.rewarded_double_daily),
    },
  };
}

/** После досмотренного ролика межуровневой рекламы нет столько времени. */
export const AFTER_REWARDED_MS = 120_000;

// ---------------------------------------------------------------------------
// Ролики по выбору игрока: общий дневной лимит и лимиты мест

/** «Без рекламы» (отдельно или в стартовом наборе): награды за ролики — без просмотра, с теми же лимитами. */
export const freeRewards = (shop: ShopState) => shop.noAds || shop.starter;

/** Сколько роликов с наградой ещё можно сегодня (на все места вместе). */
export function rewardedLeft(shop: ShopState, today: string, cap: number): number {
  const used = shop.ads.day === today ? shop.ads.rewarded : 0;
  return Math.max(0, cap - used);
}

/** Сколько наград места получено сегодня. */
export const placeUsed = (shop: ShopState, place: RewardedPlace, today: string) => (shop.ads.day === today ? (shop.ads.places[place] ?? 0) : 0);

/** Сколько ещё можно сегодня в этом месте (с учётом общего лимита). */
export function placeLeft(shop: ShopState, place: RewardedPlace, today: string, s: AdSettings): number {
  const rule = s.places[place];
  if (!rule.enabled) return 0;
  return Math.min(rewardedLeft(shop, today, s.rewardedCap), rule.daily - placeUsed(shop, place, today));
}

export interface RewardedCtx {
  shop: ShopState;
  today: string;
  now: number;
  settings: AdSettings;
  /** Реклама вообще есть на этой платформе (в веб-версии — нет). */
  supported: boolean;
  /** До какого времени кнопки роликов спрятаны после неудачного показа. */
  retryAt: number;
  /** Ролик загружен SDK и готов к показу (по умолчанию — да). */
  loaded?: boolean;
  /** Когда началась текущая загрузка ролика (null — не грузится: ошибка, ждём повтора в фоне). */
  loadingSince?: number | null;
  /** Место (своё правило и лимит); без места — только общий лимит. */
  place?: RewardedPlace;
}

/** Сколько кнопка может быть «Ролик загружается»: не загрузился за 5 с — кнопки нет, пока ролик не загрузится. */
export const AD_LOADING_VISIBLE_MS = 5000;

/**
 * Что показать на месте ролика:
 * hidden — ничего (место выключено, лимит дня, реклама выключена или её нет на платформе; ролик не загрузился за
 * AD_LOADING_VISIBLE_MS или не показался — кнопка вернётся, когда SDK загрузит ролик, повтор в фоне раз в 30–60 с);
 * loading — неактивная кнопка «Ролик загружается» — только первые AD_LOADING_VISIBLE_MS загрузки;
 * ready — кнопка «Смотреть»; free — «Без рекламы»: кнопка «Забрать» без ролика (те же лимиты).
 */
export type RewardedState = 'hidden' | 'loading' | 'ready' | 'free';

export function rewardedState(c: RewardedCtx): RewardedState {
  const left = c.place ? placeLeft(c.shop, c.place, c.today, c.settings) : rewardedLeft(c.shop, c.today, c.settings.rewardedCap);
  if (left <= 0) return 'hidden';
  if (freeRewards(c.shop)) return 'free';
  if (!c.supported || !c.settings.enabled) return 'hidden';
  if (c.now < c.retryAt) return 'hidden';
  if (c.loaded !== false) return 'ready';
  return c.loadingSince != null && c.now - c.loadingSince < AD_LOADING_VISIBLE_MS ? 'loading' : 'hidden';
}

/** Предложить ли «… за ролик» (кнопка видна: готова, загружается первые 5 с или «Забрать»). */
export function rewardedAvailable(c: RewardedCtx): boolean {
  return rewardedState(c) !== 'hidden';
}

/** Награда за ролик выдана: +1 к дневному счётчику и счётчику места, время (пауза перед межуровневой). */
export function recordRewarded(shop: ShopState, today: string, now: number, place?: RewardedPlace): ShopState {
  const same = shop.ads.day === today;
  const rewarded = (same ? shop.ads.rewarded : 0) + 1;
  const places = { ...(same ? shop.ads.places : {}) };
  if (place) places[place] = (places[place] ?? 0) + 1;
  return { ...shop, ads: { ...shop.ads, day: today, rewarded, places, lastRewardedAt: now } };
}

// ---------------------------------------------------------------------------
// «+5 ходов» на экране «Почти!»

/** Сколько ходов даёт «+5 ходов» (бесплатно и за ролик). */
export const EXTRA_MOVES = 5;

/**
 * Как предложить «+5 ходов» (ходы кончились): первый раз за попытку — бесплатно (как до этапа 11), второй — за ролик,
 * если ролик доступен; дальше — нет.
 */
export function extraMovesOffer(c: { usedInAttempt: number; adReady: boolean }): 'free' | 'ad' | null {
  if (c.usedInAttempt === 0) return 'free';
  if (c.usedInAttempt === 1 && c.adReady) return 'ad';
  return null;
}

// ---------------------------------------------------------------------------
// Межуровневая реклама

export interface InterstitialCtx {
  shop: ShopState;
  settings: AdSettings;
  supported: boolean;
  /** Номер пройденного уровня (сквозной); заказ дня — 0 (рекламы нет). */
  levelNum: number;
  /** Чем закончился уровень: межуровневая — только после победы. */
  result: 'win' | 'lose' | 'skip';
  /** Обучение (уровни 1–10). */
  tutorial: boolean;
  /** Пройденный или следующий уровень — знакомство с новой механикой. */
  intro: boolean;
  now: number;
  /** Начало сессии (запуск или возврат из фона после долгого перерыва). */
  sessionStart: number;
}

export type InterstitialReason = 'ok' | 'disabled' | 'interstitial_off' | 'unsupported' | 'noads' | 'tutorial' | 'not_win' | 'early_level' | 'intro' | 'grace' | 'gap' | 'after_rewarded' | 'every_n';

/** Показать ли межуровневую рекламу по нажатию «Дальше» / «На трассу» в окне победы — и почему нет. */
export function interstitialDecision(c: InterstitialCtx): InterstitialReason {
  const s = c.settings;
  if (!s.enabled) return 'disabled';
  if (!s.interstitial) return 'interstitial_off';
  if (!c.supported) return 'unsupported';
  if (c.shop.noAds || c.shop.starter) return 'noads';
  if (c.tutorial) return 'tutorial';
  if (c.result !== 'win') return 'not_win';
  if (c.levelNum < s.fromLevel) return 'early_level';
  if (c.intro) return 'intro';
  if (c.now - c.sessionStart < s.graceMs) return 'grace';
  if (c.shop.ads.lastInterstitialAt && c.now - c.shop.ads.lastInterstitialAt < s.minGapMs) return 'gap';
  if (c.shop.ads.lastRewardedAt && c.now - c.shop.ads.lastRewardedAt < AFTER_REWARDED_MS) return 'after_rewarded';
  if (c.shop.ads.winsSince < s.everyN) return 'every_n';
  return 'ok';
}

/** Победа: счётчик «пройдено после межуровневой» растёт (уровни до fromLevel и обучение не считаются). */
export function recordWinForAds(shop: ShopState, levelNum: number, settings: AdSettings, tutorial: boolean): ShopState {
  if (tutorial || levelNum < settings.fromLevel) return shop;
  return { ...shop, ads: { ...shop.ads, winsSince: shop.ads.winsSince + 1 } };
}

/** Межуровневая показана: счётчик уровней с нуля, время показа. */
export function recordInterstitial(shop: ShopState, now: number): ShopState {
  return { ...shop, ads: { ...shop.ads, winsSince: 0, lastInterstitialAt: now } };
}

// ---------------------------------------------------------------------------
// Стартовый набор

export const STARTER = { fromLevel: 20, almostPerDay: 2, gapDays: 3, maxShows: 3 } as const;

function dayDiff(a: string, b: string): number {
  const t = (x: string) => Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/** Набор вообще можно купить: не куплен и «Без рекламы» ещё нет (иначе его не показываем). */
export const starterVisible = (shop: ShopState) => !shop.starter && !shop.noAds;

/**
 * Предложить стартовый набор: после победы на уровне 20 и дальше или после второго «Почти!» за день;
 * не чаще раза в 3 дня, всего не больше 3 раз; не показываем, если набор или «Без рекламы» уже куплены
 * и если покупок на платформе нет.
 */
export function starterOfferDue(c: { shop: ShopState; today: string; trigger: 'win' | 'almost'; levelNum: number; storeAvailable: boolean }): boolean {
  const s = c.shop;
  if (!c.storeAvailable || !starterVisible(s)) return false;
  if (s.starterOffer.shown >= STARTER.maxShows) return false;
  if (s.starterOffer.lastDay && dayDiff(s.starterOffer.lastDay, c.today) < STARTER.gapDays) return false;
  if (c.trigger === 'win') return c.levelNum >= STARTER.fromLevel;
  return s.almost.day === c.today && s.almost.count === STARTER.almostPerDay;
}

export const recordStarterOffer = (shop: ShopState, today: string): ShopState => ({ ...shop, starterOffer: { shown: shop.starterOffer.shown + 1, lastDay: today } });

/** Экран «Почти!» показан: счётчик за день. */
export const recordAlmost = (shop: ShopState, today: string): ShopState => ({ ...shop, almost: { day: today, count: (shop.almost.day === today ? shop.almost.count : 0) + 1 } });
