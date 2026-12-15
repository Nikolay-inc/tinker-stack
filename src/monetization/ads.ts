// Реклама за интерфейсом (этап 11.1, перенесено из Glowtrail): в приложении — AdMob (@capacitor-community/admob:
// ролики с наградой, межуровневая, форма согласия Google UMP), в веб-версии — заглушка без рекламы (supported = false).
// Без патчей Glowtrail: строки согласия TCF и доход с показа понадобятся вместе с аналитикой (этап 12.2).
// Для проверки в браузере и тестов: ?ads=fake — «тестовый ролик» поверх страницы (?ads=fail — не загружается,
// ?ads=loading — ролик «загружается» 6 с после запуска и после каждого показа).
// Игра и тесты работают без нативной части: SDK подгружается лениво и только в приложении.

import { isNative, platform } from '../platform';
import { AD_LOAD_TIMEOUT_MS, AD_RELOAD_MAX_MS, AD_RELOAD_MIN_MS, AD_REQUEST, adUnits, CONSENT_INFO_TIMEOUT_MS, TEST_MODE, type AdPlatform } from './config';

export type RewardedResult = 'rewarded' | 'dismissed' | 'failed';
export type TrackingStatus = 'authorized' | 'denied' | 'notDetermined' | 'restricted' | 'unsupported';

export interface ConsentResult {
  /** Форма UMP была на экране. */
  formShown: boolean;
  /** Рекламу можно запрашивать (согласие получено или не нужно). */
  canRequestAds: boolean;
}

export interface AdsProvider {
  readonly kind: 'admob' | 'fake' | 'none';
  /** Реклама есть на этой платформе. */
  readonly supported: boolean;
  /** Форма согласия Google UMP (показывается, только если нужна: ЕС/ЕЭЗ, Великобритания, Швейцария). */
  gatherConsent(): Promise<ConsentResult>;
  /** Нужна ли кнопка «Настройки конфиденциальности» (форма UMP доступна повторно). */
  privacyOptionsAvailable(): boolean;
  /** Открыть форму UMP снова (из профиля). */
  showPrivacyOptions(): Promise<ConsentResult | null>;
  trackingStatus(): Promise<TrackingStatus>;
  /** Системный запрос ATT (iOS): «Разрешить приложению отслеживать…». */
  requestTracking(): Promise<TrackingStatus>;
  /** Запустить SDK рекламы (после согласия) и начать загрузку роликов. */
  start(): Promise<void>;
  /** Показать ролик с наградой (ждёт загрузки до AD_LOAD_TIMEOUT_MS). */
  showRewarded(): Promise<RewardedResult>;
  /** Показать межуровневую рекламу, если загружена; false — не показали. */
  showInterstitial(): Promise<boolean>;
  /** Ролик загружен и его можно показать сразу (иначе кнопка — «Ролик загружается» первые 5 с, потом её нет). */
  rewardedLoaded(): boolean;
  /** Когда началась текущая загрузка ролика; null — ролик не грузится (загружен или ждём повтора в фоне). */
  rewardedLoadingSince(): number | null;
  /** Начать загрузку ролика, если он ещё не грузится (кнопка ждёт ролик). */
  warmRewarded(): void;
}

const NO_CONSENT: ConsentResult = { formShown: false, canRequestAds: false };

/** Веб-версия (GitHub Pages): рекламы нет. */
export const noAds: AdsProvider = {
  kind: 'none',
  supported: false,
  gatherConsent: async () => NO_CONSENT,
  privacyOptionsAvailable: () => false,
  showPrivacyOptions: async () => null,
  trackingStatus: async () => 'unsupported',
  requestTracking: async () => 'unsupported',
  start: async () => undefined,
  showRewarded: async () => 'failed',
  showInterstitial: async () => false,
  rewardedLoaded: () => false,
  rewardedLoadingSince: () => null,
  warmRewarded: () => undefined,
};

/**
 * Тестовая реклама для браузера и тестов: «ролик» — затемнение с надписью на ~1,2 с.
 * loadMs — ролик «загружается» столько после создания и после каждого показа (?ads=loading — 6 с: первые 5 с кнопка
 * «Ролик загружается», потом её нет, через 6 с — появляется). fail — ролик не загружается никогда.
 */
export function fakeAds(opts: { fail?: boolean; ms?: number; loadMs?: number; now?: () => number } = {}): AdsProvider & { shown: { rewarded: number; interstitial: number }; setLoaded(v: boolean): void } {
  const shown = { rewarded: 0, interstitial: 0 };
  const now = opts.now ?? (() => Date.now());
  let loadStart = now();
  let loadedAt = loadStart + (opts.loadMs ?? 0);
  let forced: boolean | null = null;
  const overlay = (label: string, ms: number) =>
    new Promise<void>((resolve) => {
      if (typeof document === 'undefined') return void setTimeout(resolve, 0);
      const el = document.createElement('div');
      el.setAttribute('data-test-ad', label);
      el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000c;color:#fff;display:flex;align-items:center;justify-content:center;font:bold 28px sans-serif';
      el.textContent = `Test Ad · ${label}`;
      document.body.appendChild(el);
      setTimeout(() => (el.remove(), resolve()), ms);
    });
  return {
    kind: 'fake',
    supported: true,
    shown,
    gatherConsent: async () => ({ formShown: false, canRequestAds: true }),
    privacyOptionsAvailable: () => true,
    showPrivacyOptions: async () => ({ formShown: true, canRequestAds: true }),
    trackingStatus: async () => 'unsupported',
    requestTracking: async () => 'unsupported',
    start: async () => undefined,
    showRewarded: async () => {
      if (opts.fail) return 'failed';
      shown.rewarded++;
      await overlay('rewarded', opts.ms ?? 1200);
      loadStart = now();
      loadedAt = loadStart + (opts.loadMs ?? 0);
      return 'rewarded';
    },
    showInterstitial: async () => {
      if (opts.fail) return false;
      shown.interstitial++;
      await overlay('interstitial', opts.ms ?? 1200);
      return true;
    },
    rewardedLoaded: () => !opts.fail && (forced ?? now() >= loadedAt),
    // Грузится с создания или последнего показа; fail — грузится «вечно» (кнопка видна 5 с, потом её нет).
    rewardedLoadingSince: () => (opts.fail || !(forced ?? now() >= loadedAt) ? loadStart : null),
    warmRewarded: () => undefined,
    setLoaded: (v) => void (forced = v),
  };
}

// ---------------------------------------------------------------------------
// AdMob (приложение)

type AdMobModule = typeof import('@capacitor-community/admob');
type AdMobApi = AdMobModule['AdMob'];

function admobAds(os: AdPlatform): AdsProvider {
  let mod: AdMobModule | null = null;
  const load = async () => (mod ??= await import('@capacitor-community/admob'));
  // Прокси плагина нельзя возвращать из async-функции: await спросит у него .then, Capacitor ответит
  // «AdMob.then() is not implemented» — и обещание не выполнится никогда. Поэтому в обёртке.
  const api = async () => ({ a: (await load()).AdMob as AdMobApi });
  const units = adUnits(os);
  let started = false;
  let privacyRequired = false;
  let rewardedReady: Promise<boolean> | null = null;
  let rewardedIsLoaded = false;
  /** Начало текущей загрузки ролика (null — не грузится) и таймер повторной загрузки в фоне после ошибки. */
  let rewardedLoadingAt: number | null = null;
  let rewardedRetry: ReturnType<typeof setTimeout> | null = null;
  let interstitialReady: Promise<boolean> | null = null;
  const consentInfo = async () => {
    const { a } = await api();
    const m = await load();
    // Тестовый режим: форма как в ЕЭЗ — её видно и в симуляторе (боевой режим — по настоящей стране).
    const info = await a.requestConsentInfo(TEST_MODE ? { debugGeography: m.AdmobConsentDebugGeography.EEA } : {});
    privacyRequired = info.privacyOptionsRequirementStatus === 'REQUIRED';
    return info;
  };

  // Ролик не загрузился — кнопок роликов нет (rules: rewardedState → hidden), повтор в фоне через 30–60 с; загрузился —
  // кнопки появляются сами (опрос в adButton) и в окнах, открытых после этого.
  const prepareRewarded = (): Promise<boolean> => {
    if (rewardedReady) return rewardedReady;
    if (rewardedRetry) clearTimeout(rewardedRetry);
    rewardedRetry = null;
    rewardedLoadingAt = Date.now();
    return (rewardedReady = (async () => {
      const { a } = await api();
      await a.prepareRewardVideoAd({ adId: units.rewarded });
      rewardedIsLoaded = true;
      rewardedLoadingAt = null;
      return true;
    })().catch(() => {
      rewardedReady = null;
      rewardedIsLoaded = false;
      rewardedLoadingAt = null;
      rewardedRetry = setTimeout(() => void prepareRewarded(), AD_RELOAD_MIN_MS + Math.random() * (AD_RELOAD_MAX_MS - AD_RELOAD_MIN_MS));
      return false;
    }));
  };
  const prepareInterstitial = () =>
    (interstitialReady ??= (async () => {
      const { a } = await api();
      await a.prepareInterstitial({ adId: units.interstitial });
      return true;
    })().catch(() => {
      interstitialReady = null;
      return false;
    }));

  const status = async (): Promise<TrackingStatus> => {
    if (os !== 'ios') return 'unsupported';
    try {
      return (await (await api()).a.trackingAuthorizationStatus()).status;
    } catch {
      return 'unsupported';
    }
  };

  return {
    kind: 'admob',
    supported: !!units.rewarded && !!units.interstitial,
    async gatherConsent() {
      try {
        const { a } = await api();
        const m = await load();
        // Таймаут — только на запрос о согласии; форма ниже ждёт ответа игрока сколько нужно.
        const info = await Promise.race([
          consentInfo(),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('consent info timeout')), CONSENT_INFO_TIMEOUT_MS)),
        ]);
        let formShown = false;
        let can = info.canRequestAds;
        if (info.isConsentFormAvailable && info.status === m.AdmobConsentStatus.REQUIRED) {
          const after = await a.showConsentForm();
          formShown = true;
          can = after.canRequestAds;
          privacyRequired = after.privacyOptionsRequirementStatus === 'REQUIRED';
        }
        return { formShown, canRequestAds: can };
      } catch {
        // Нет сети или форма не настроена в AdMob — рекламу всё равно можно (неперсонализированную решит SDK).
        return { formShown: false, canRequestAds: true };
      }
    },
    privacyOptionsAvailable: () => privacyRequired || TEST_MODE,
    async showPrivacyOptions() {
      try {
        const { a } = await api();
        if (!privacyRequired) await consentInfo();
        await a.showPrivacyOptionsForm();
        return { formShown: true, canRequestAds: true };
      } catch {
        return null;
      }
    },
    trackingStatus: status,
    async requestTracking() {
      if (os !== 'ios') return 'unsupported';
      try {
        await (await api()).a.requestTrackingAuthorization();
      } catch {
        /* нет ATT — считаем как есть */
      }
      return status();
    },
    async start() {
      if (started) return;
      started = true;
      try {
        const { a } = await api();
        const m = await load();
        await a.initialize({
          maxAdContentRating: m.MaxAdContentRating.ParentalGuidance,
          tagForChildDirectedTreatment: AD_REQUEST.tagForChildDirectedTreatment,
          tagForUnderAgeOfConsent: AD_REQUEST.tagForUnderAgeOfConsent,
          initializeForTesting: TEST_MODE,
        });
        void prepareRewarded();
        void prepareInterstitial();
      } catch {
        started = false;
      }
    },
    async showRewarded() {
      await this.start();
      const ready = await Promise.race([prepareRewarded(), new Promise<boolean>((r) => setTimeout(() => r(false), AD_LOAD_TIMEOUT_MS))]);
      if (!ready) return 'failed';
      const { a } = await api();
      const m = await load();
      rewardedReady = null;
      rewardedIsLoaded = false;
      // showRewardVideoAd выполняется только при награде; закрыл раньше — приходит лишь Dismissed.
      let rewarded = false;
      const result = await new Promise<RewardedResult>((resolve) => {
        const handles: Promise<{ remove: () => Promise<void> }>[] = [];
        const done = (r: RewardedResult) => {
          for (const h of handles) void h.then((x) => x.remove()).catch(() => undefined);
          resolve(r);
        };
        handles.push(a.addListener(m.RewardAdPluginEvents.Rewarded, () => (rewarded = true)));
        handles.push(a.addListener(m.RewardAdPluginEvents.Dismissed, () => setTimeout(() => done(rewarded ? 'rewarded' : 'dismissed'), 300)));
        handles.push(a.addListener(m.RewardAdPluginEvents.FailedToShow, () => done('failed')));
        a.showRewardVideoAd()
          .then(() => (rewarded = true))
          .catch(() => done('failed'));
      });
      void prepareRewarded();
      return result;
    },
    async showInterstitial() {
      if (!started) return false;
      const ready = await Promise.race([prepareInterstitial(), new Promise<boolean>((r) => setTimeout(() => r(false), 300))]);
      if (!ready) return false;
      const { a } = await api();
      const m = await load();
      interstitialReady = null;
      const shown = await new Promise<boolean>((resolve) => {
        const handles: Promise<{ remove: () => Promise<void> }>[] = [];
        const done = (v: boolean) => {
          for (const h of handles) void h.then((x) => x.remove()).catch(() => undefined);
          resolve(v);
        };
        handles.push(a.addListener(m.InterstitialAdPluginEvents.Dismissed, () => done(true)));
        handles.push(a.addListener(m.InterstitialAdPluginEvents.FailedToShow, () => done(false)));
        a.showInterstitial().catch(() => done(false));
      });
      void prepareInterstitial();
      return shown;
    },
    rewardedLoaded: () => started && rewardedIsLoaded,
    rewardedLoadingSince: () => (started ? rewardedLoadingAt : null),
    warmRewarded: () => {
      if (started) void prepareRewarded();
    },
  };
}

/** Реклама для этой платформы: приложение — AdMob, браузер — без рекламы (или ?ads=fake для проверки). */
export function createAds(): AdsProvider {
  if (isNative()) {
    const os = platform();
    if (os === 'ios' || os === 'android') return admobAds(os);
  }
  // Тестовая реклама — только при разработке (npm run dev, проверка вёрстки), в собранный сайт не попадает.
  const q = import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('ads') : null;
  if (q === 'fake' || q === 'fail' || q === 'loading') return fakeAds({ fail: q === 'fail', loadMs: q === 'loading' ? 6000 : 0 });
  return noAds;
}
