// Чистые проверки Android-проекта для npm run android:check (этап 10А.4, по образцу Glowtrail; тест — tests/android.test.ts).
// С этапа 11.1 в приложении реклама AdMob и покупки Google Play (RevenueCat): нужны рекламный ID, BILLING и ID приложения
// AdMob; боевые ID и ключ RevenueCat — предупреждения (без них — тестовые объявления Google и покупок нет).

export type AppEnv = Record<string, string | undefined>;

/** Издатель тестовых объявлений Google: в сборке для продакшена его быть не должно. */
export const GOOGLE_TEST_PUBLISHER = 'ca-app-pub-3940256099942544';
const TEST_KEY_IN_JS = /["'`]test_[A-Za-z0-9]{16,}["'`]/;

/** Минимальный SDK: Google Play (автоматическая защита) не принимает наборы с minSdk ниже 24. */
export const MIN_SDK = 24;

/** Значение из ext { … } в variables.gradle. */
export function gradleExt(src: string, key: string): string {
  return new RegExp(`${key}\\s*=\\s*['"]?([^'"\\s]+)`).exec(src)?.[1] ?? '';
}

/** Разрешения рекламы и покупок (этап 11.1): в манифесте должны быть и не вычеркнуты. */
export const REQUIRED = ['com.google.android.gms.permission.AD_ID', 'com.android.vending.BILLING'];

/** Исходный манифест: категория «игра», портрет, predictive back, интернет, AD_ID и BILLING, ID приложения AdMob. */
export function manifestProblems(xml: string): string[] {
  const out: string[] = [];
  if (!/android:appCategory="game"/.test(xml)) out.push('android:appCategory="game" в <application>');
  if (!/android:screenOrientation="portrait"/.test(xml)) out.push('портретная ориентация (android:screenOrientation="portrait")');
  if (!/android:enableOnBackInvokedCallback="true"/.test(xml)) out.push('predictive back (android:enableOnBackInvokedCallback="true")');
  if (!/android\.permission\.INTERNET/.test(xml)) out.push('разрешение INTERNET (облачное сохранение)');
  for (const p of REQUIRED) {
    const tag = new RegExp(`<uses-permission[^>]*android:name="${p.replace(/\./g, '\\.')}"[^>]*>`).exec(xml)?.[0];
    if (!tag || /tools:node="remove"/.test(tag)) out.push(`разрешение ${p} (реклама и покупки) — без tools:node="remove"`);
  }
  if (!/com\.google\.android\.gms\.ads\.APPLICATION_ID"\s+android:value="\$\{admobAppId\}"/.test(xml)) out.push('meta-data APPLICATION_ID AdMob — из ${admobAppId} (app/build.gradle)');
  return out;
}

/** Разрешения собранного манифеста (uses-permission). */
export function permissionsOf(xml: string): string[] {
  return [...xml.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map((m) => m[1]);
}

/**
 * Собранный (merged) манифест — то, что увидит Google Play: minSdk 24+, targetSdk 36, «игра», только нужные разрешения:
 * INTERNET, ACCESS_NETWORK_STATE, VIBRATE, WAKE_LOCK, рекламный ID и ACCESS_ADSERVICES_* (AdMob), BILLING (Google Play),
 * служебное <пакет>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION от androidx. Остальное (камера, место, контакты…) — ошибка.
 */
export function mergedManifestProblems(xml: string): string[] {
  const out: string[] = [];
  const min = /android:minSdkVersion="(\d+)"/.exec(xml);
  if (min && Number(min[1]) < MIN_SDK) out.push(`minSdkVersion ${min[1]} (Play требует ${MIN_SDK}+)`);
  if (!/android:targetSdkVersion="36"/.test(xml)) out.push('targetSdkVersion не 36');
  if (!/android:appCategory="game"/.test(xml)) out.push('нет appCategory="game"');
  const allowed = ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'android.permission.VIBRATE', 'android.permission.WAKE_LOCK', ...REQUIRED];
  const perms = permissionsOf(xml);
  for (const p of perms) {
    if (!allowed.includes(p) && !p.startsWith('android.permission.ACCESS_ADSERVICES_') && !p.endsWith('.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION')) out.push(`лишнее разрешение ${p}`);
  }
  for (const p of REQUIRED) if (!perms.includes(p)) out.push(`нет разрешения ${p} (реклама и покупки)`);
  return out;
}

/** Номера сборок из имён собранных AAB: tinkerstack-<версия>-<сборка>.aab. */
export function bundleBuilds(files: string[]): number[] {
  return files.map((f) => /^tinkerstack-[^-]+-(\d+)\.aab$/.exec(f)?.[1]).filter((v): v is string => !!v).map(Number);
}

/** Номер сборки должен быть больше всех прошлых AAB (Play не примет тот же или меньший versionCode). */
export function buildNumberProblems(build: number, files: string[]): string[] {
  const prev = bundleBuilds(files).filter((b) => b !== build);
  const max = prev.length ? Math.max(...prev) : 0;
  if (!(build > 0)) return ['нет номера сборки (app-build.json)'];
  if (build <= max) return [`versionCode ${build} не больше прошлого AAB (${max}) — npm run version:bump`];
  return [];
}

/**
 * Реклама и покупки в сборке (предупреждения, этап 11.1): ID приложения AdMob и блоки — боевые (не тестовые Google),
 * публичный ключ RevenueCat goog_…; ключа Test Store (test_…) нет ни в окружении, ни в бандле. Без боевых значений
 * приложение работает: тестовые объявления Google, покупок нет (витрина пустая) — годится для закрытого теста.
 */
export function monetizationWarnings(env: AppEnv, bundle?: string): string[] {
  const v = (k: string) => (env[k] ?? '').trim();
  const out: string[] = [];
  const app = admobAppIdOf(env);
  if (!/^ca-app-pub-\d+~\d+$/.test(app) || app.startsWith(GOOGLE_TEST_PUBLISHER)) out.push(`VITE_ADMOB_ANDROID_APP — боевой ID приложения AdMob (сейчас ${app ? 'тестовый Google' : 'пусто — тестовый Google'})`);
  for (const k of ['VITE_ADMOB_ANDROID_REWARDED', 'VITE_ADMOB_ANDROID_INTERSTITIAL']) {
    const id = v(k);
    if (!/^ca-app-pub-\d+\/\d+$/.test(id) || id.startsWith(GOOGLE_TEST_PUBLISHER)) out.push(`${k} — боевой блок AdMob (сейчас ${id ? 'тестовый или не тот формат' : 'пусто'})`);
  }
  if (v('VITE_ADMOB_TEST') !== '0') out.push('VITE_ADMOB_TEST=0 — боевые блоки (сейчас тестовые объявления Google)');
  const key = v('VITE_REVENUECAT_ANDROID_KEY');
  if (!/^goog_[A-Za-z0-9]+$/.test(key)) out.push('VITE_REVENUECAT_ANDROID_KEY — публичный ключ RevenueCat goog_… (без него покупок нет)');
  if (v('VITE_RC_TEST_STORE') === '1' || v('VITE_REVENUECAT_ANDROID_TEST_KEY')) out.push('Test Store RevenueCat (VITE_RC_TEST_STORE / …_TEST_KEY) — только для отладки, убрать');
  if (bundle && TEST_KEY_IN_JS.test(bundle)) out.push('в бандл приложения попал ключ Test Store RevenueCat (test_…) — пересобрать без него');
  return out;
}

/** ID приложения AdMob из окружения сборки — как в android/app/build.gradle: VITE_ADMOB_ANDROID_APP, прежнее имя ADMOB_ANDROID_APP_ID. */
export function admobAppIdOf(env: AppEnv): string {
  return (env.VITE_ADMOB_ANDROID_APP ?? '').trim() || (env.ADMOB_ANDROID_APP_ID ?? '').trim();
}

/** Значение meta-data com.google.android.gms.ads.APPLICATION_ID в собранном манифесте. */
export function manifestAdmobAppId(xml: string): string {
  return /android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"\s+android:value="([^"]*)"/.exec(xml)?.[1] ?? '';
}

/**
 * Сборка для магазина (VITE_ADMOB_TEST=0) — ошибки, а не предупреждения: в JS приложения из AAB нет тестовых ID Google
 * (ca-app-pub-3940256099942544) и ключа Test Store RevenueCat (test_…), есть боевые блоки AdMob и ключ goog_… из
 * окружения; в собранном манифесте — боевой ID приложения AdMob из окружения. Для тестовой сборки — пусто
 * (её покрывают предупреждения monetizationWarnings).
 */
export function storeBuildProblems(env: AppEnv, bundle: string, manifest: string): string[] {
  const v = (k: string) => (env[k] ?? '').trim();
  if (v('VITE_ADMOB_TEST') !== '0') return [];
  const out: string[] = [];
  if (!bundle) return ['нет JS приложения в AAB — npm run android:bundle'];
  if (bundle.includes(GOOGLE_TEST_PUBLISHER)) out.push(`в JS приложения есть тестовый ID Google (${GOOGLE_TEST_PUBLISHER})`);
  if (TEST_KEY_IN_JS.test(bundle)) out.push('в JS приложения есть ключ Test Store RevenueCat (test_…)');
  const key = v('VITE_REVENUECAT_ANDROID_KEY');
  if (!/^goog_[A-Za-z0-9]+$/.test(key) || !bundle.includes(key)) out.push('в JS приложения нет ключа RevenueCat goog_… из VITE_REVENUECAT_ANDROID_KEY');
  for (const k of ['VITE_ADMOB_ANDROID_REWARDED', 'VITE_ADMOB_ANDROID_INTERSTITIAL']) {
    const id = v(k);
    if (!id || !bundle.includes(id)) out.push(`в JS приложения нет блока AdMob ${k}`);
  }
  const app = admobAppIdOf(env);
  const inManifest = manifestAdmobAppId(manifest);
  if (!app || app.startsWith(GOOGLE_TEST_PUBLISHER) || inManifest !== app) out.push(`ID приложения AdMob в собранном манифесте (${inManifest || 'нет'}) — не боевой из VITE_ADMOB_ANDROID_APP`);
  return out;
}
