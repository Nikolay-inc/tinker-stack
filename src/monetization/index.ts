// Реклама и покупки в игре (этап 11.1, перенесено из Glowtrail): связывает правила (rules.ts), SDK за интерфейсами
// (ads.ts, store.ts) и сохранение. Ролики — только по выбору игрока (подсказка, «+5 ходов», ×2 монеты), общий дневной
// лимит и лимиты мест (AD_DEFAULTS); «Без рекламы» — те же награды без просмотра. Межуровневая — после окна победы
// с 15-го уровня. Покупки — «Без рекламы», стартовый набор, подсказки, монеты; потребляемые начисляются один раз на
// транзакцию. Всё пишется в лог (ad_offer_show, ad_reward, ad_unavailable, reward_claim, ad_interstitial, store_view,
// purchase_*, restore) — имена событий те же, что в Glowtrail (аналитика — этап 12.2).

import { earn, localDay, type Economy } from '../core/economy';
import { grantSkin } from '../core/skins';
import { applyEntitlements, applyTransaction, CONSUMABLE, PRODUCT_GRANTS, type ProductKey, type ShopState, type ProductGrant } from '../core/shop';
import { SaveService, type LogEvent, type SaveData } from '../save/SaveService';
import { AD_RETRY_MS } from './config';
import { createAds, type AdsProvider, type ConsentResult } from './ads';
import {
  adSettings,
  interstitialDecision,
  recordAlmost,
  recordInterstitial,
  recordRewarded,
  recordStarterOffer,
  recordWinForAds,
  placeLeft,
  rewardedLeft,
  rewardedState,
  starterOfferDue,
  starterVisible,
  type RewardedPlace,
  type RewardedState,
} from './rules';
import { createStore, type StoreOwned, type StoreProduct, type StoreProvider } from './store';

let ads: AdsProvider = createAds();
let store: StoreProvider = createStore();
let sessionStart = Date.now();
let retryAt = 0;
let clock = () => Date.now();

/** Подменить SDK и часы (тесты, проверка вёрстки). */
export function setMonetization(o: { ads?: AdsProvider; store?: StoreProvider; now?: () => number; sessionStart?: number }) {
  if (o.ads) ads = o.ads;
  if (o.store) store = o.store;
  if (o.now) clock = o.now;
  if (o.sessionStart !== undefined) sessionStart = o.sessionStart;
  retryAt = 0;
  if (o.store) {
    productCache = [];
    productsLoaded = false;
    productsLoading = null;
    unavailableLogged = false;
    storeStarted = false;
  }
}

export const adsProvider = () => ads;
export const storeProvider = () => store;
const today = () => localDay(new Date(clock()));
const shop = (): ShopState => SaveService.load().economy.shop;
const settings = () => adSettings();

function log(d: SaveData, e: Omit<LogEvent, 't'>) {
  d.log.push({ t: new Date(clock()).toISOString(), ...e });
}
function logOnly(e: Omit<LogEvent, 't'>) {
  SaveService.update((d) => log(d, e));
}

/** Реклама есть на этой платформе и включена. */
export const adsSupported = () => ads.supported && settings().enabled;
/** Покупки есть на этой платформе (в веб-версии — нет). */
export const storeSupported = () => store.supported;

// ---------------------------------------------------------------------------
// Ролики по выбору игрока

const ctx = (place?: RewardedPlace) => ({ shop: shop(), today: today(), now: clock(), settings: settings(), supported: ads.supported, retryAt, loaded: ads.rewardedLoaded(), loadingSince: ads.rewardedLoadingSince(), place });

/** Что показать на месте ролика: ничего / «Ролик загружается» (первые 5 с) / «Смотреть» / «Забрать» («Без рекламы»). */
export function rewardedStateOf(place?: RewardedPlace): RewardedState {
  const st = rewardedState(ctx(place));
  if (st === 'loading') ads.warmRewarded();
  return st;
}

/** Можно ли сейчас предложить «… за ролик» (кнопка видна: готова, загружается первые 5 с или «Забрать»). */
export function rewardedReady(place?: RewardedPlace): boolean {
  return rewardedStateOf(place) !== 'hidden';
}

export const rewardedLeftToday = () => rewardedLeft(shop(), today(), settings().rewardedCap);
/** Сколько ещё наград в этом месте сегодня (с общим лимитом). */
export const placeLeftToday = (place: RewardedPlace) => placeLeft(shop(), place, today(), settings());

/**
 * Кнопка ролика показана (раз на окно и при переходе «загружается» → «готов»): готов — ad_offer_show, не загружен —
 * ad_unavailable (error: loading), не загрузился за 5 с и кнопка пропала — ad_unavailable (error: timeout).
 * «Забрать» без ролика — без событий рекламы.
 */
export function logAdOffer(place: RewardedPlace, state: RewardedState, level?: number) {
  const extra = level ? { level } : {};
  if (state === 'ready') logOnly({ ev: 'ad_offer_show', place, ...extra });
  else if (state === 'loading') logOnly({ ev: 'ad_unavailable', place, error: 'loading', ...extra });
  else if (state === 'hidden') logOnly({ ev: 'ad_unavailable', place, error: 'timeout', ...extra });
}

export type RewardedResult = 'rewarded' | 'dismissed' | 'failed';

/**
 * Показать ролик и, если досмотрен, засчитать (счётчики дня и места, время). Награду выдаёт вызывающий — только при
 * 'rewarded'. «Без рекламы» — сразу 'rewarded' без ролика (те же лимиты, событие reward_claim). Ролик не загрузился или
 * не показался — 'failed', кнопки роликов прячутся на ~60 с.
 */
export async function playRewarded(place: RewardedPlace, level?: number): Promise<RewardedResult> {
  const st = rewardedStateOf(place);
  const extra = level ? { level } : {};
  const credit = (ev: 'ad_reward' | 'reward_claim') =>
    SaveService.update((d) => {
      d.economy = { ...d.economy, shop: recordRewarded(d.economy.shop, today(), clock(), place) };
      log(d, { ev, place, ...extra });
    });
  if (st === 'free') {
    credit('reward_claim');
    return 'rewarded';
  }
  if (st !== 'ready') {
    if (st === 'loading') logOnly({ ev: 'ad_unavailable', place, error: 'loading', ...extra });
    return 'failed';
  }
  const r = await ads.showRewarded();
  if (r === 'rewarded') credit('ad_reward');
  else if (r === 'failed') {
    retryAt = clock() + AD_RETRY_MS;
    logOnly({ ev: 'ad_unavailable', place, error: 'show_failed', ...extra });
  }
  return r;
}

// ---------------------------------------------------------------------------
// Межуровневая реклама

/** Победа: счётчик уровней до следующей межуровневой (уровни до 15-го и обучение не считаются). */
export function onLevelWin(levelNum: number, tutorial: boolean) {
  SaveService.update((d) => {
    d.economy = { ...d.economy, shop: recordWinForAds(d.economy.shop, levelNum, settings(), tutorial) };
  });
}

/**
 * «Дальше» / «На трассу» в окне победы: показать межуровневую рекламу, если пора (rules.interstitialDecision).
 * Выполняется, когда реклама закрыта (или сразу, если показывать не нужно).
 */
export async function maybeInterstitial(c: { levelNum: number; tutorial: boolean; intro: boolean }, around: (fn: () => Promise<boolean>) => Promise<boolean> = (fn) => fn()): Promise<boolean> {
  const why = interstitialDecision({ shop: shop(), settings: settings(), supported: ads.supported, levelNum: c.levelNum, result: 'win', tutorial: c.tutorial, intro: c.intro, now: clock(), sessionStart });
  if (why !== 'ok') return false;
  const shown = await around(() => ads.showInterstitial());
  if (shown) {
    SaveService.update((d) => {
      d.economy = { ...d.economy, shop: recordInterstitial(d.economy.shop, clock()) };
      log(d, { ev: 'ad_interstitial', level: c.levelNum });
    });
  }
  return shown;
}

/** Новая сессия (возврат после долгого перерыва): снова «тихие» первые минуты. */
export function newSession() {
  sessionStart = clock();
}

// ---------------------------------------------------------------------------
// Покупки

export const noAdsOwned = () => shop().noAds || shop().starter;
/** Премиум-украшения игрока (id каталога src/core/decor.ts). */
export const premiumDecorOwned = (): readonly string[] => shop().decor;
const decorOwnedByKey = (key: ProductKey) => !!PRODUCT_GRANTS[key].decor && shop().decor.includes(PRODUCT_GRANTS[key].decor!);
export const starterOwned = () => shop().starter;
/** Стартовый набор есть в витрине: не куплен, «Без рекламы» ещё нет и товар есть в сторе (в вебе — для витрины). */
export const starterAvailable = () => starterVisible(shop()) && (!store.supported || productForSale('starter'));

let productCache: StoreProduct[] = [];
let productsLoaded = false;
let productsLoading: Promise<StoreProduct[]> | null = null;
let unavailableLogged = false;

/**
 * Товары с ценами из стора (кэш до перезапуска). Пусто — стор не ответил или товаров в нём ещё нет: покупок
 * в интерфейсе нет вовсе (purchasesShown), в лог — одно событие store_unavailable за сессию, без ошибок.
 */
export function loadProducts(): Promise<StoreProduct[]> {
  if (!store.supported) return Promise.resolve([]);
  productsLoading ??= store
    .products()
    .catch(() => [] as StoreProduct[])
    .then((list) => {
      productsLoading = null;
      productsLoaded = true;
      if (list.length) productCache = list;
      else if (!productCache.length && !unavailableLogged) {
        unavailableLogged = true;
        logOnly({ ev: 'store_unavailable', source: store.kind });
      }
      return productCache;
    });
  return productsLoading;
}
export const cachedProducts = () => productCache;

/**
 * Состояние покупок: none — платформа без покупок (веб), loading — список товаров ещё не пришёл, empty — товаров нет
 * (ещё не созданы в Play Console или нет ключа RevenueCat), ready — есть хотя бы один товар.
 */
export type StoreStatus = 'none' | 'loading' | 'empty' | 'ready';
export function storeStatus(): StoreStatus {
  if (!store.supported) return 'none';
  if (productCache.length) return 'ready';
  return productsLoaded ? 'empty' : 'loading';
}
/**
 * Покупки видны в интерфейсе. В приложении — только когда из стора пришёл хотя бы один товар (ready): пока список
 * грузится или пуст, нет ни раздела «Покупки», ни цен, ни стартового набора и «Восстановить покупки» — заглушка
 * «скоро появятся» грозит отказом стора. В вебе (none) витрина остаётся — «доступно в приложении».
 */
export const purchasesShown = () => {
  const s = storeStatus();
  return s === 'none' || s === 'ready';
};
/** «Восстановить покупки»: только в приложении и только когда в сторе есть товары. */
export const restoreShown = () => storeStatus() === 'ready';
/** Товар можно купить: стор ответил и в нём есть этот товар. */
export const productForSale = (key: ProductKey, list: StoreProduct[] = productCache) => list.some((p) => p.key === key);
/** «Докупить» монеты в окне «Не хватает»: в приложении — если в сторе есть наборы монет; в вебе — да («в приложении»). */
export const buyCoinsOffered = () => !store.supported || productForSale('coins_s') || productForSale('coins_l');

export function logStoreView(source: string) {
  logOnly({ ev: 'store_view', source });
}

/** Начислить то, что даёт покупка: монеты (заработанные), подсказки (в запас). Вещь набора — этап 11.2. */
export function grantProduct(e: Economy, g: ProductGrant): Economy {
  let out = e;
  if (g.coins) out = earn(out, 'coins', g.coins);
  if (g.hints) out = { ...out, hints: { ...out.hints, bank: out.hints.bank + g.hints } };
  if (g.item) out = grantSkin(out, g.item);
  return out;
}

/** Начислить транзакцию (покупка или восстановление); повторная — ничего. Возвращает, начислено ли что-то новое. */
export function creditTransaction(key: ProductKey, txId: string, mode: 'purchase' | 'restore'): boolean {
  let credited = false;
  SaveService.update((d) => {
    const r = applyTransaction(d.economy.shop, key, txId, mode);
    if (!r) return;
    credited = true;
    const g = r.grant;
    if (g.coins) log(d, { ev: 'currency_earn', currency: 'coins', amount: g.coins, source: 'purchase', product: key });
    if (g.hints) log(d, { ev: 'currency_earn', amount: g.hints, source: 'purchase', item: 'hint', product: key });
    d.economy = grantProduct({ ...d.economy, shop: r.shop }, g);
  });
  return credited;
}

/** Права из стора без видимой транзакции (новое устройство, вход в аккаунт): «Без рекламы». */
function applyOwned(o: StoreOwned, mode: 'restore'): number {
  let n = 0;
  for (const t of o.transactions) if (creditTransaction(t.key, t.txId, mode)) n++;
  SaveService.update((d) => {
    d.economy = { ...d.economy, shop: applyEntitlements(d.economy.shop, o) };
  });
  return n;
}

/** restored — товар уже был у игрока (стор отдал его бесплатно): показываем «уже ваше», а не «спасибо за покупку». */
export type BuyResult = 'ok' | 'restored' | 'cancelled' | 'failed' | 'unsupported' | 'unavailable';

/** Купить товар: запрос к стору, начисление один раз на транзакцию, лог purchase_start/done/fail. */
export async function buy(key: ProductKey): Promise<BuyResult> {
  if (!store.supported) return 'unsupported';
  // Товара в сторе нет (ещё не созданы в Play Console) — не ходим в стор и не пишем purchase_fail.
  if (!productForSale(key) && !productForSale(key, await loadProducts())) return 'unavailable';
  logOnly({ ev: 'purchase_start', product: key });
  const owned = key === 'noads' ? noAdsOwned() : key === 'starter' ? shop().starter : decorOwnedByKey(key);
  const r = await store.purchase(key);
  if (!r.ok) {
    logOnly({ ev: 'purchase_fail', product: key, error: r.error });
    return r.cancelled ? 'cancelled' : 'failed';
  }
  // Прежняя покупка (стор отдал её бесплатно, транзакция уже начислена или право уже было) — как восстановление:
  // монеты и подсказки набора второй раз не даём.
  const restored = !CONSUMABLE[key] && (!!r.restored || owned || shop().tx.includes(r.txId));
  creditTransaction(r.key, r.txId, restored ? 'restore' : 'purchase');
  logOnly({ ev: restored ? 'purchase_restored' : 'purchase_done', product: key });
  return restored ? 'restored' : 'ok';
}

/** «Восстановить покупки» (магазин). null — стор не ответил. */
export async function restorePurchases(): Promise<{ restored: number; noAds: boolean; decor: number } | null> {
  if (!store.supported) return null;
  const o = await store.restore();
  if (!o) {
    logOnly({ ev: 'restore', value: 'fail' });
    return null;
  }
  const n = applyOwned(o, 'restore');
  logOnly({ ev: 'restore', value: o.noAds ? 'noads' : 'none', amount: n });
  return { restored: n, noAds: noAdsOwned(), decor: premiumDecorOwned().length };
}

/** Что даёт товар (для витрины). */
export const grantOf = (key: ProductKey) => PRODUCT_GRANTS[key];

// ---------------------------------------------------------------------------
// Стартовый набор: когда предложить

/** Победа: пора ли предложить стартовый набор (после уровня 20). Если да — показ засчитан. */
export function starterOfferAfterWin(levelNum: number): boolean {
  return takeStarterOffer('win', levelNum);
}

/** «Почти!»: счётчик за день; на втором за день — пора ли предложить стартовый набор. */
export function starterOfferAfterAlmost(canShow = true): boolean {
  SaveService.update((d) => {
    d.economy = { ...d.economy, shop: recordAlmost(d.economy.shop, today()) };
  });
  return canShow && takeStarterOffer('almost', 0);
}

function takeStarterOffer(trigger: 'win' | 'almost', levelNum: number): boolean {
  if (!starterOfferDue({ shop: shop(), today: today(), trigger, levelNum, storeAvailable: productForSale('starter') })) return false;
  SaveService.update((d) => {
    d.economy = { ...d.economy, shop: recordStarterOffer(d.economy.shop, today()) };
    log(d, { ev: 'starter_offer', source: trigger });
  });
  return true;
}

// ---------------------------------------------------------------------------
// Согласие (UMP) и запуск

/** Форма Google UMP (если нужна: ЕЭЗ, Великобритания, Швейцария). */
export const gatherConsent = (): Promise<ConsentResult> => ads.gatherConsent();
export const privacyOptionsAvailable = () => ads.supported && ads.privacyOptionsAvailable();
export async function showPrivacyOptions(): Promise<ConsentResult | null> {
  logOnly({ ev: 'privacy_options' });
  return ads.showPrivacyOptions();
}

/**
 * Реклама при запуске (после первого кадра): форма согласия UMP, если нужна, и запуск SDK. Нет рекламы на платформе
 * или «Без рекламы» куплено — SDK не трогаем вовсе (ролики «Забрать» работают без него).
 */
export async function startAds() {
  if (!ads.supported || noAdsOwned()) return;
  const c = await ads.gatherConsent();
  // iOS: системный запрос ATT — после формы Google UMP (как в Glowtrail); статус — не дольше 5 с, чтобы зависший
  // нативный вызов не держал рекламу. Реклама с идентификатором — только если игрок разрешит, игра — одинаково.
  const att = await Promise.race([ads.trackingStatus(), new Promise<'unsupported'>((res) => setTimeout(() => res('unsupported'), 5000))]);
  if (att === 'notDetermined') await ads.requestTracking();
  if (c.canRequestAds) await ads.start();
}

let storeStarted = false;
/**
 * Покупки при запуске: настроить стор (с id аккаунта, если игрок вошёл) и подтянуть права — «Без рекламы»
 * восстанавливается само на новом устройстве с тем же аккаунтом.
 */
export async function startStore(userId: string | null) {
  if (!store.supported || storeStarted) return;
  storeStarted = true;
  await store.init(userId);
  const o = await store.owned();
  if (o) applyOwned(o, 'restore');
  void loadProducts();
}

/** Вход в аккаунт Supabase — Purchases.logIn(user.id), выход — logOut. */
export async function onAccount(userId: string | null) {
  if (!store.supported) return;
  if (!storeStarted) return startStore(userId);
  if (userId) {
    const o = await store.logIn(userId);
    if (o) applyOwned(o, 'restore');
  } else await store.logOut();
}
