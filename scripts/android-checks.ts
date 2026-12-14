// Чистые проверки Android-проекта для npm run android:check (этап 10А.4, по образцу Glowtrail; тест — tests/android.test.ts).
// Tinker Stack без рекламы и покупок: рекламного ID и платёжного разрешения в приложении быть не должно.

/** Минимальный SDK: Google Play (автоматическая защита) не принимает наборы с minSdk ниже 24. */
export const MIN_SDK = 24;

/** Значение из ext { … } в variables.gradle. */
export function gradleExt(src: string, key: string): string {
  return new RegExp(`${key}\\s*=\\s*['"]?([^'"\\s]+)`).exec(src)?.[1] ?? '';
}

/** Разрешения, которые в приложении без рекламы и покупок должны быть вычеркнуты (tools:node="remove"). */
export const FORBIDDEN = ['com.google.android.gms.permission.AD_ID', 'com.android.vending.BILLING'];

/** Исходный манифест: категория «игра», портрет, predictive back, только интернет, AD_ID и BILLING вычеркнуты. */
export function manifestProblems(xml: string): string[] {
  const out: string[] = [];
  if (!/android:appCategory="game"/.test(xml)) out.push('android:appCategory="game" в <application>');
  if (!/android:screenOrientation="portrait"/.test(xml)) out.push('портретная ориентация (android:screenOrientation="portrait")');
  if (!/android:enableOnBackInvokedCallback="true"/.test(xml)) out.push('predictive back (android:enableOnBackInvokedCallback="true")');
  if (!/android\.permission\.INTERNET/.test(xml)) out.push('разрешение INTERNET (облачное сохранение)');
  for (const p of FORBIDDEN) {
    const tag = new RegExp(`<uses-permission[^>]*android:name="${p.replace(/\./g, '\\.')}"[^>]*>`).exec(xml)?.[0];
    if (!tag || !/tools:node="remove"/.test(tag)) out.push(`${p} — вычеркнуть (tools:node="remove"): рекламы и покупок нет`);
  }
  return out;
}

/** Разрешения собранного манифеста (uses-permission). */
export function permissionsOf(xml: string): string[] {
  return [...xml.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map((m) => m[1]);
}

/**
 * Собранный (merged) манифест — то, что увидит Google Play: minSdk 24+, targetSdk 36, «игра», нет AD_ID и BILLING
 * и других опасных разрешений. Разрешено: INTERNET, ACCESS_NETWORK_STATE, VIBRATE (вибрация) и служебное
 * <пакет>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION от androidx.
 */
export function mergedManifestProblems(xml: string): string[] {
  const out: string[] = [];
  const min = /android:minSdkVersion="(\d+)"/.exec(xml);
  if (min && Number(min[1]) < MIN_SDK) out.push(`minSdkVersion ${min[1]} (Play требует ${MIN_SDK}+)`);
  if (!/android:targetSdkVersion="36"/.test(xml)) out.push('targetSdkVersion не 36');
  if (!/android:appCategory="game"/.test(xml)) out.push('нет appCategory="game"');
  const allowed = ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'android.permission.VIBRATE'];
  for (const p of permissionsOf(xml)) {
    if (FORBIDDEN.includes(p)) out.push(`разрешение ${p} — его принесла библиотека, а рекламы и покупок нет`);
    else if (!allowed.includes(p) && !p.endsWith('.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION')) out.push(`лишнее разрешение ${p}`);
  }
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
