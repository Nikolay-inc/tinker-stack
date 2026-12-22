// Этап 11.1 — реклама и покупки (перенесено из Glowtrail): правила частоты межуровневой рекламы, дневной лимит
// роликов и лимиты мест, «+5 ходов», однократное начисление по transaction id, стартовый набор, веб-заглушки,
// стор без товаров, настройки (тестовые ID Google, ключи RevenueCat).

import { beforeEach, describe, expect, it } from 'vitest';
import { balance, defaultEconomy, mergeEconomy, normalizeEconomy } from '../src/core/economy';
import { applyTransaction, defaultShop, mergeShop, normalizeShop, PRODUCT_KEYS, type ShopState } from '../src/core/shop';
import { createAds, fakeAds, noAds } from '../src/monetization/ads';
import { adUnits, ENTITLEMENT_NO_ADS, GOOGLE_TEST_IDS, productId, revenueCatKey } from '../src/monetization/config';
import * as M from '../src/monetization/index';
import {
  AD_DEFAULTS,
  AD_LOADING_VISIBLE_MS,
  AFTER_REWARDED_MS,
  adSettings,
  extraMovesOffer,
  interstitialDecision,
  recordAlmost,
  recordInterstitial,
  recordRewarded,
  recordStarterOffer,
  recordWinForAds,
  placeLeft,
  rewardedAvailable,
  rewardedLeft,
  rewardedState,
  starterOfferDue,
  starterVisible,
  type InterstitialCtx,
} from '../src/monetization/rules';
import { createStore, isRestoredPurchase, keyOfProduct, noStore, ownedFromCustomerInfo, testStore } from '../src/monetization/store';
import { memoryBackend, migrate, SAVE_VERSION, SaveService } from '../src/save/SaveService';

const S = adSettings();
const MIN = 60_000;
const coins = () => balance(SaveService.load().economy, 'coins');

describe('межуровневая реклама: когда показывать', () => {
  const T0 = 1_800_000_000_000;
  const ready = (o: Partial<ShopState['ads']> = {}): ShopState => ({ ...defaultShop(), ads: { ...defaultShop().ads, winsSince: 3, ...o } });
  const ctx = (o: Partial<InterstitialCtx> = {}): InterstitialCtx => ({ shop: ready(), settings: S, supported: true, levelNum: 20, result: 'win', tutorial: false, intro: false, now: T0 + 10 * MIN, sessionStart: T0, ...o });

  it.each([
    ['всё сошлось', {}, 'ok'],
    ['уровень 14 — ещё рано (с 15)', { levelNum: 14 }, 'early_level'],
    ['уровень 15 — уже можно', { levelNum: 15 }, 'ok'],
    ['заказ дня (уровень 0) — никогда', { levelNum: 0 }, 'early_level'],
    ['после поражения — никогда', { result: 'lose' as const }, 'not_win'],
    ['после пропуска — никогда', { result: 'skip' as const }, 'not_win'],
    ['в обучении — никогда', { tutorial: true }, 'tutorial'],
    ['знакомство с новой механикой — никогда', { intro: true }, 'intro'],
    ['«Без рекламы» — никогда', { shop: { ...ready(), noAds: true } }, 'noads'],
    ['стартовый набор — тоже без рекламы', { shop: { ...ready(), starter: true } }, 'noads'],
    ['первые 3 минуты сессии', { now: T0 + 2 * MIN }, 'grace'],
    ['ровно 3 минуты сессии — можно', { now: T0 + 3 * MIN }, 'ok'],
    ['прошлая межуровневая 2 минуты назад', { shop: ready({ lastInterstitialAt: T0 + 8 * MIN }) }, 'gap'],
    ['прошлая межуровневая 3 минуты назад — можно', { shop: ready({ lastInterstitialAt: T0 + 7 * MIN }) }, 'ok'],
    ['ролик досмотрен минуту назад', { shop: ready({ lastRewardedAt: T0 + 9 * MIN }) }, 'after_rewarded'],
    ['ролик досмотрен 2 минуты назад — можно', { shop: ready({ lastRewardedAt: T0 + 10 * MIN - AFTER_REWARDED_MS }) }, 'ok'],
    ['пройдено 2 уровня из 3', { shop: ready({ winsSince: 2 }) }, 'every_n'],
    ['реклама выключена', { settings: { ...S, enabled: false } }, 'disabled'],
    ['веб-версия — рекламы нет', { supported: false }, 'unsupported'],
    ['межуровневая выключена флагом', { settings: { ...S, interstitial: false } }, 'interstitial_off'],
  ] as const)('%s', (_name, o, want) => {
    expect(interstitialDecision(ctx(o as Partial<InterstitialCtx>))).toBe(want);
  });

  it('по умолчанию включена: с 15-го уровня, раз в 3 уровня, пауза 3 минуты', () => {
    expect(AD_DEFAULTS.interstitial_enabled).toBe(true);
    expect(S).toMatchObject({ interstitial: true, fromLevel: 15, everyN: 3, minGapMs: 3 * MIN, graceMs: 3 * MIN });
  });

  it('счётчик «раз в 3 уровня»: обучение и уровни до 15 не считаются, после показа — с нуля', () => {
    let s = defaultShop();
    s = recordWinForAds(s, 14, S, false);
    s = recordWinForAds(s, 20, S, true);
    expect(s.ads.winsSince).toBe(0);
    for (const n of [15, 16, 17]) s = recordWinForAds(s, n, S, false);
    expect(s.ads.winsSince).toBe(3);
    s = recordInterstitial(s, T0);
    expect(s.ads).toMatchObject({ winsSince: 0, lastInterstitialAt: T0 });
  });
});

describe('ролики по выбору игрока: общий дневной лимит и места', () => {
  const D = '2026-12-15';
  const c = (o: Partial<Parameters<typeof rewardedState>[0]> = {}) => ({ shop: defaultShop(), today: D, now: 0, settings: S, supported: true, retryAt: 0, loaded: true, ...o });

  it('общий лимит (12) на все места вместе, на следующий день — снова', () => {
    expect(S.rewardedCap).toBe(12);
    let s = defaultShop();
    for (let i = 0; i < 12; i++) {
      expect(rewardedAvailable(c({ shop: s }))).toBe(true);
      s = recordRewarded(s, D, 1000 * i, 'hint');
    }
    expect(rewardedLeft(s, D, 12)).toBe(0);
    expect(rewardedState(c({ shop: s, place: 'extra_moves' }))).toBe('hidden');
    expect(rewardedLeft(s, '2026-12-16', 12)).toBe(12);
  });

  it('у мест свой лимит: подсказка — только общий, «+5 ходов» 5, ×2 монеты 3 в день', () => {
    let s = defaultShop();
    for (let i = 0; i < 3; i++) s = recordRewarded(s, D, i, 'double_coins');
    expect(placeLeft(s, 'double_coins', D, S)).toBe(0);
    expect(rewardedState(c({ shop: s, place: 'double_coins' }))).toBe('hidden');
    for (let i = 0; i < 5; i++) s = recordRewarded(s, D, i, 'extra_moves');
    expect(placeLeft(s, 'extra_moves', D, S)).toBe(0);
    expect(placeLeft(s, 'hint', D, S)).toBe(4);
    expect(placeLeft(s, 'double_coins', '2026-12-16', S)).toBe(3);
  });

  it('не загружен — «Ролик загружается» только первые 5 с, потом кнопки нет; не показался — нет до retryAt', () => {
    expect(AD_LOADING_VISIBLE_MS).toBe(5000);
    expect(rewardedState(c())).toBe('ready');
    expect(rewardedState(c({ loaded: false, loadingSince: 10_000, now: 14_999 }))).toBe('loading');
    expect(rewardedState(c({ loaded: false, loadingSince: 10_000, now: 15_000 }))).toBe('hidden');
    expect(rewardedState(c({ loaded: false, loadingSince: null }))).toBe('hidden');
    expect(rewardedState(c({ now: 1000, retryAt: 61_000 }))).toBe('hidden');
    expect(rewardedState(c({ now: 61_000, retryAt: 61_000 }))).toBe('ready');
    expect(rewardedState(c({ supported: false }))).toBe('hidden');
  });

  it('«Без рекламы»: «Забрать» без ролика — и в вебе, лимиты те же', () => {
    const free = { ...defaultShop(), noAds: true };
    expect(rewardedState(c({ shop: free, supported: false }))).toBe('free');
    expect(rewardedState(c({ shop: free, loaded: false, loadingSince: null }))).toBe('free');
    let s = free;
    for (let i = 0; i < 3; i++) s = recordRewarded(s, D, i, 'double_coins');
    expect(rewardedState(c({ shop: s, place: 'double_coins' }))).toBe('hidden');
  });

  it('«+5 ходов»: первый раз за попытку бесплатно, второй — за ролик, дальше — нет', () => {
    expect(extraMovesOffer({ usedInAttempt: 0, adReady: false })).toBe('free');
    expect(extraMovesOffer({ usedInAttempt: 1, adReady: true })).toBe('ad');
    expect(extraMovesOffer({ usedInAttempt: 1, adReady: false })).toBeNull();
    expect(extraMovesOffer({ usedInAttempt: 2, adReady: true })).toBeNull();
  });

  it('счётчики мест — в сохранении: мусор отбрасывается, слияние — максимум за один день', () => {
    const a = recordRewarded(defaultShop(), D, 1, 'hint');
    const b = recordRewarded(recordRewarded(defaultShop(), D, 2, 'hint'), D, 3, 'double_coins');
    const m = mergeShop(a, b);
    expect(m.ads).toMatchObject({ day: D, rewarded: 2, places: { hint: 1, double_coins: 1 }, lastRewardedAt: 3 });
    expect(normalizeShop({ ads: { places: { hint: -1, ok: 2 }, rewarded: 'x' } }).ads).toMatchObject({ places: { ok: 2 }, rewarded: 0 });
  });
});

describe('покупки: начисление один раз на транзакцию', () => {
  it('потребляемые начисляются один раз, повторная транзакция — ничего', () => {
    const s = defaultShop();
    const a = applyTransaction(s, 'coins_s', 'tx-1');
    expect(a?.grant).toEqual({ coins: 800 });
    expect(applyTransaction(a!.shop, 'coins_s', 'tx-1')).toBeNull();
    expect(applyTransaction(a!.shop, 'coins_s', 'tx-2')?.grant).toEqual({ coins: 800 });
    expect(applyTransaction(s, 'hints_30', 'h')?.grant).toEqual({ hints: 30 });
    expect(applyTransaction(s, 'coins_l', '')).toBeNull();
  });

  it('стартовый набор: «Без рекламы», 20 подсказок, 500 монет; восстановление — без монет и подсказок', () => {
    const r = applyTransaction(defaultShop(), 'starter', 'st-1')!;
    expect(r.shop).toMatchObject({ starter: true, noAds: true });
    expect(r.grant).toMatchObject({ hints: 20, coins: 500 });
    expect(applyTransaction(r.shop, 'starter', 'st-2')?.grant).toEqual({});
    expect(applyTransaction(defaultShop(), 'coins_l', 'c-1', 'restore')?.grant).toEqual({});
  });

  it('транзакции объединяются при слиянии с облаком — вторая установка не начислит снова', () => {
    const a = applyTransaction(defaultShop(), 'coins_s', 'tx-a')!.shop;
    const b = applyTransaction(defaultShop(), 'noads', 'tx-b')!.shop;
    const m = mergeShop(a, b);
    expect(m.tx.sort()).toEqual(['tx-a', 'tx-b']);
    expect(m.noAds).toBe(true);
    expect(applyTransaction(m, 'coins_s', 'tx-a')).toBeNull();
    const e = mergeEconomy({ ...defaultEconomy(), shop: a }, { ...defaultEconomy(), shop: b });
    expect(e.shop.tx).toHaveLength(2);
  });

  it('сохранение v12: старое — пустой раздел покупок, мусор отбрасывается', () => {
    const d = migrate({ version: 11, progress: {}, economy: { coinsEarned: 5 } });
    expect(d.version).toBe(SAVE_VERSION);
    expect(SAVE_VERSION).toBe(14);
    expect(d.economy.shop).toEqual(defaultShop());
    expect(normalizeShop({ noAds: 'yes', tx: ['a', 'a', 3, ''], starter: true }).tx).toEqual(['a']);
    expect(normalizeShop({ starter: true }).noAds).toBe(true);
    expect(normalizeEconomy({ shop: { noAds: true } }).shop.noAds).toBe(true);
  });

  it('CustomerInfo RevenueCat → права и транзакции (Google Play: ID с вариантом)', () => {
    const g = ownedFromCustomerInfo({
      entitlements: { active: { no_ads: {} }, all: {} } as never,
      allPurchasedProductIdentifiers: [`${productId('noads')}:base`],
      nonSubscriptionTransactions: [{ transactionIdentifier: 'GPA.3312-1', productIdentifier: `${productId('coins_l')}:base`, purchaseDate: '', purchaseToken: 'tok' }] as never,
    });
    expect(g).toEqual({ noAds: true, starter: false, decor: [], transactions: [{ key: 'coins_l', txId: 'GPA.3312-1' }] });
    expect(keyOfProduct('com.severgames.tinkerstack.hints_10')).toBe('hints_10');
    expect(keyOfProduct('com.severgames.tinkerstack.hints_10:option-1')).toBe('hints_10');
    expect(keyOfProduct('com.severgames.tinkerstack.gems')).toBeNull();
  });
});

describe('стартовый набор: когда предлагать', () => {
  const due = (shop: ShopState, today: string, trigger: 'win' | 'almost', levelNum = 20) => starterOfferDue({ shop, today, trigger, levelNum, storeAvailable: true });

  it('после уровня 20 или второго «Почти!» за день', () => {
    expect(due(defaultShop(), '2026-12-15', 'win', 19)).toBe(false);
    expect(due(defaultShop(), '2026-12-15', 'win', 20)).toBe(true);
    let s = recordAlmost(defaultShop(), '2026-12-15');
    expect(due(s, '2026-12-15', 'almost')).toBe(false);
    s = recordAlmost(s, '2026-12-15');
    expect(due(s, '2026-12-15', 'almost')).toBe(true);
    expect(due(recordAlmost(s, '2026-12-15'), '2026-12-15', 'almost')).toBe(false);
  });

  it('не чаще раза в 3 дня и не больше 3 раз; скрыт при «Без рекламы» и без стора', () => {
    let s = recordStarterOffer(defaultShop(), '2026-12-15');
    expect(due(s, '2026-12-17', 'win')).toBe(false);
    expect(due(s, '2026-12-18', 'win')).toBe(true);
    s = recordStarterOffer(recordStarterOffer(s, '2026-12-18'), '2026-12-21');
    expect(due(s, '2027-01-31', 'win')).toBe(false);
    expect(starterVisible({ ...defaultShop(), noAds: true })).toBe(false);
    expect(starterOfferDue({ shop: defaultShop(), today: '2026-12-15', trigger: 'win', levelNum: 25, storeAvailable: false })).toBe(false);
  });
});

describe('веб-заглушки и связка с сохранением', () => {
  let now = 1_800_000_000_000;
  beforeEach(() => {
    SaveService.setBackend(memoryBackend());
    now = 1_800_000_000_000;
  });

  it('в браузере (не приложение) рекламы и покупок нет', async () => {
    expect(createAds()).toBe(noAds);
    expect(createStore()).toBe(noStore);
    M.setMonetization({ ads: noAds, store: noStore, now: () => now });
    expect(M.rewardedReady('hint')).toBe(false);
    expect(M.storeSupported()).toBe(false);
    expect(await M.buy('coins_s')).toBe('unsupported');
    expect(await M.restorePurchases()).toBeNull();
    expect(await M.maybeInterstitial({ levelNum: 40, tutorial: false, intro: false })).toBe(false);
  });

  it('ролики: награда только за досмотренный, общий лимит 12, ошибка — кнопки нет, события воронки', async () => {
    const ads = fakeAds({ ms: 0 });
    M.setMonetization({ ads, store: noStore, now: () => now });
    expect(M.rewardedStateOf('hint')).toBe('ready');
    M.logAdOffer('hint', 'ready', 12);
    for (let i = 0; i < 12; i++) expect(await M.playRewarded('hint', 12)).toBe('rewarded');
    expect(await M.playRewarded('extra_moves')).toBe('failed');
    expect(ads.shown.rewarded).toBe(12);
    const log = SaveService.load().log;
    expect(log.filter((e) => e.ev === 'ad_reward' && e.place === 'hint' && e.level === 12)).toHaveLength(12);
    expect(log.some((e) => e.ev === 'ad_offer_show' && e.place === 'hint')).toBe(true);
    SaveService.setBackend(memoryBackend());
    M.setMonetization({ ads: fakeAds({ fail: true, now: () => now }), now: () => now });
    expect(M.rewardedStateOf('double_coins')).toBe('loading');
    expect(await M.playRewarded('double_coins')).toBe('failed');
    now += 5000;
    expect(M.rewardedStateOf('double_coins')).toBe('hidden');
  });

  it('«Без рекламы»: награда без ролика (reward_claim), лимиты те же', async () => {
    const ads = fakeAds({ ms: 0 });
    M.setMonetization({ ads, store: noStore, now: () => now });
    SaveService.update((d) => void (d.economy.shop.noAds = true));
    expect(M.rewardedStateOf('double_coins')).toBe('free');
    for (let i = 0; i < 3; i++) expect(await M.playRewarded('double_coins')).toBe('rewarded');
    expect(await M.playRewarded('double_coins')).toBe('failed');
    expect(ads.shown.rewarded).toBe(0);
    expect(SaveService.load().log.filter((e) => e.ev === 'reward_claim')).toHaveLength(3);
  });

  it('межуровневая через связку: после ролика — пауза 2 минуты, «Без рекламы» — никогда', async () => {
    const ads = fakeAds({ ms: 0 });
    M.setMonetization({ ads, store: noStore, now: () => now, sessionStart: now - 10 * MIN });
    for (const n of [20, 21, 22]) M.onLevelWin(n, false);
    expect(await M.maybeInterstitial({ levelNum: 22, tutorial: false, intro: false })).toBe(true);
    expect(SaveService.load().economy.shop.ads.winsSince).toBe(0);
    expect(SaveService.load().log.some((e) => e.ev === 'ad_interstitial' && e.level === 22)).toBe(true);
    for (const n of [23, 24, 25]) M.onLevelWin(n, false);
    now += 4 * MIN;
    await M.playRewarded('hint');
    expect(await M.maybeInterstitial({ levelNum: 25, tutorial: false, intro: false })).toBe(false);
    SaveService.update((d) => void (d.economy.shop.noAds = true));
    now += 10 * MIN;
    expect(await M.maybeInterstitial({ levelNum: 26, tutorial: false, intro: false })).toBe(false);
    expect(ads.shown.interstitial).toBe(1);
  });

  it('тестовый магазин: покупка начисляется один раз, восстановление и вход в аккаунт', async () => {
    const mem = { v: null as string | null };
    const store = testStore({ confirm: async () => true, storage: { get: () => mem.v, set: (v) => void (mem.v = v) }, locale: 'en-US' });
    M.setMonetization({ ads: noAds, store, now: () => now });
    await M.startStore(null);
    const products = await M.loadProducts();
    expect(products.map((p) => p.key).sort()).toEqual([...PRODUCT_KEYS].sort());
    expect(products.find((p) => p.key === 'noads')?.price).toContain('3.99');
    const before = coins();
    const bank = SaveService.load().economy.hints.bank;
    expect(await M.buy('coins_s')).toBe('ok');
    expect(coins()).toBe(before + 800);
    expect(await M.buy('hints_10')).toBe('ok');
    expect(SaveService.load().economy.hints.bank).toBe(bank + 10);
    expect(await M.buy('starter')).toBe('ok');
    expect(SaveService.load().economy.shop).toMatchObject({ starter: true, noAds: true });
    expect(coins()).toBe(before + 1300);
    // Повторная покупка набора — как у Apple: стор отдаёт прежнюю бесплатно, игра пишет «уже ваше», монет не даёт.
    expect(await M.buy('starter')).toBe('restored');
    expect(await M.buy('noads')).toBe('restored');
    expect(coins()).toBe(before + 1300);
    expect(SaveService.load().log.filter((x) => x.ev === 'purchase_restored')).toHaveLength(2);
    // Восстановление на «новой установке»: монеты и подсказки не повторяются, «Без рекламы» — да.
    SaveService.setBackend(memoryBackend());
    expect(M.noAdsOwned()).toBe(false);
    const r = await M.restorePurchases();
    expect(r?.noAds).toBe(true);
    expect(coins()).toBe(0);
    // Вход в аккаунт: покупки гостя переходят к аккаунту.
    SaveService.setBackend(memoryBackend());
    await M.onAccount('user-1');
    expect(M.noAdsOwned()).toBe(true);
    const cancel = testStore({ confirm: async () => false, storage: { get: () => null, set: () => undefined } });
    M.setMonetization({ store: cancel });
    expect(await M.buy('hints_10')).toBe('cancelled');
    const evs = SaveService.load().log.map((x) => x.ev);
    expect(evs).toContain('purchase_start');
    expect(evs).toContain('purchase_fail');
  });

  it('прежняя покупка: непотребляемый товар с транзакцией раньше нажатия «Купить»', () => {
    const t0 = Date.parse('2026-12-21T10:00:00Z');
    expect(isRestoredPurchase('noads', t0, '2026-12-01T10:00:00Z')).toBe(true);
    expect(isRestoredPurchase('noads', t0, '2026-12-21T10:00:05Z')).toBe(false);
    expect(isRestoredPurchase('coins_s', t0, '2026-12-01T10:00:00Z')).toBe(false);
    const hist = [{ productIdentifier: 'com.severgames.tinkerstack.starter', purchaseDate: '2026-11-02T08:00:00Z' }];
    expect(isRestoredPurchase('starter', t0, '2026-12-21T10:00:01Z', hist)).toBe(true);
    expect(isRestoredPurchase('noads', t0, '2026-12-21T10:00:01Z', hist)).toBe(false);
  });

  it('стартовый набор через связку: второе «Почти!» за день, при «Без рекламы» — нет', async () => {
    M.setMonetization({ ads: noAds, store: testStore({ storage: { get: () => null, set: () => undefined } }), now: () => now });
    await M.loadProducts();
    expect(M.starterOfferAfterAlmost()).toBe(false);
    expect(M.starterOfferAfterAlmost()).toBe(true);
    expect(M.starterOfferAfterWin(25)).toBe(false);
    SaveService.setBackend(memoryBackend());
    SaveService.update((d) => void (d.economy.shop.noAds = true));
    expect(M.starterOfferAfterWin(25)).toBe(false);
    expect(M.starterAvailable()).toBe(false);
  });
});

describe('стор без товаров (в Play Console товаров ещё нет)', () => {
  beforeEach(() => SaveService.setBackend(memoryBackend()));

  it('нет товаров: покупок в интерфейсе нет, стор не трогаем; появились — витрина готова', async () => {
    const base = testStore({ confirm: async () => true, storage: { get: () => null, set: () => undefined } });
    const store = { ...base, products: async () => [], purchase: async () => ({ ok: false as const, cancelled: false, error: 'should_not_call' }) };
    M.setMonetization({ ads: noAds, store, now: () => 0 });
    expect(M.storeStatus()).toBe('loading');
    expect(M.purchasesShown()).toBe(false);
    await M.startStore(null);
    await M.loadProducts();
    expect(M.storeStatus()).toBe('empty');
    expect(M.purchasesShown()).toBe(false);
    expect(M.restoreShown()).toBe(false);
    expect(M.buyCoinsOffered()).toBe(false);
    expect(M.starterAvailable()).toBe(false);
    expect(await M.buy('coins_s')).toBe('unavailable');
    expect(SaveService.load().log.filter((e) => e.ev === 'store_unavailable')).toHaveLength(1);
    M.setMonetization({ store: testStore({ storage: { get: () => null, set: () => undefined } }) });
    await M.loadProducts();
    expect(M.storeStatus()).toBe('ready');
    expect(M.purchasesShown()).toBe(true);
    expect(M.restoreShown()).toBe(true);
  });

  it('веб: витрина «доступно в приложении», статус none', () => {
    M.setMonetization({ ads: noAds, store: noStore, now: () => 0 });
    expect(M.storeStatus()).toBe('none');
    expect(M.purchasesShown()).toBe(true);
    expect(M.restoreShown()).toBe(false);
    expect(M.buyCoinsOffered()).toBe(true);
  });
});

describe('настройки', () => {
  it('тестовые ID Google в тестовом режиме, боевые — из окружения; ключ RevenueCat — из окружения', () => {
    expect(adUnits('android', {}, true)).toEqual({ rewarded: GOOGLE_TEST_IDS.android.rewarded, interstitial: GOOGLE_TEST_IDS.android.interstitial });
    expect(adUnits('android', { VITE_ADMOB_ANDROID_REWARDED: ' r ', VITE_ADMOB_ANDROID_INTERSTITIAL: 'i' }, false)).toEqual({ rewarded: 'r', interstitial: 'i' });
    expect(revenueCatKey('android', { VITE_REVENUECAT_ANDROID_KEY: 'goog_x' }, false)).toBe('goog_x');
    expect(revenueCatKey('android', { VITE_REVENUECAT_ANDROID_KEY: 'test_x' }, false)).toBe('');
    expect(revenueCatKey('android', { VITE_REVENUECAT_ANDROID_TEST_KEY: 'test_y', VITE_RC_TEST_STORE: '1' }, true)).toBe('test_y');
    expect(productId('noads')).toBe('com.severgames.tinkerstack.noads');
    expect(ENTITLEMENT_NO_ADS).toBe('no_ads');
  });
});
