import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { admobAppIdOf, buildNumberProblems, bundleBuilds, gradleExt, manifestAdmobAppId, manifestProblems, mergedManifestProblems, monetizationWarnings, storeBuildProblems } from '../scripts/android-checks';

const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
const vars = readFileSync('android/variables.gradle', 'utf8');

describe('Android: проверки перед Google Play', () => {
  it('настоящий манифест проходит: «игра», портрет, predictive back, AD_ID, BILLING и ID приложения AdMob', () => {
    expect(manifestProblems(manifest)).toEqual([]);
  });

  it('манифест с вычеркнутым AD_ID, без BILLING или без ID приложения AdMob — ошибка', () => {
    const removed = manifest.replace(/(AD_ID")/, '$1 tools:node="remove"');
    expect(manifestProblems(removed).join()).toMatch(/AD_ID/);
    const billing = manifest.replace(/<uses-permission android:name="com\.android\.vending\.BILLING" \/>/, '');
    expect(manifestProblems(billing).join()).toMatch(/BILLING/);
    const noApp = manifest.replace(/<meta-data android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"[^>]*>/, '');
    expect(manifestProblems(noApp).join()).toMatch(/APPLICATION_ID/);
  });

  it('build.gradle: ID приложения AdMob из .env.app, без него — тестовый ID Google', () => {
    const gradle = readFileSync('android/app/build.gradle', 'utf8');
    expect(gradle).toMatch(/appEnv\('VITE_ADMOB_ANDROID_APP'\) \?: appEnv\('ADMOB_ANDROID_APP_ID'\) \?: googleTestAdmobApp/);
    expect(gradle).toContain("'ca-app-pub-3940256099942544~3347511713'");
    expect(gradle).toMatch(/manifestPlaceholders = \[admobAppId: admobAppId\]/);
  });

  it('реклама и покупки: без боевых ID — предупреждения, с ними — тихо; ключ Test Store — предупреждение', () => {
    expect(monetizationWarnings({}).join()).toMatch(/VITE_ADMOB_ANDROID_APP.*VITE_REVENUECAT_ANDROID_KEY/);
    expect(admobAppIdOf({ VITE_ADMOB_ANDROID_APP: 'ca-app-pub-1~2', ADMOB_ANDROID_APP_ID: 'ca-app-pub-3~4' })).toBe('ca-app-pub-1~2');
    expect(admobAppIdOf({ ADMOB_ANDROID_APP_ID: 'ca-app-pub-3~4' })).toBe('ca-app-pub-3~4');
    const prod = { ADMOB_ANDROID_APP_ID: 'ca-app-pub-1234567890~111', VITE_ADMOB_ANDROID_REWARDED: 'ca-app-pub-1234567890/222', VITE_ADMOB_ANDROID_INTERSTITIAL: 'ca-app-pub-1234567890/333', VITE_ADMOB_TEST: '0', VITE_REVENUECAT_ANDROID_KEY: 'goog_abc' };
    expect(monetizationWarnings(prod)).toEqual([]);
    expect(monetizationWarnings({ ...prod, ADMOB_ANDROID_APP_ID: 'ca-app-pub-3940256099942544~3347511713' }).join()).toMatch(/тестовый/);
    expect(monetizationWarnings(prod, 'const k="test_abcdefghijklmnopqrstu"').join()).toMatch(/Test Store/);
  });

  it('сборка для магазина: тестовые ID Google, test_… и нет goog_/блоков/боевого APPLICATION_ID — ошибки', () => {
    const env = {
      VITE_ADMOB_TEST: '0',
      VITE_ADMOB_ANDROID_APP: 'ca-app-pub-1234567890~111',
      VITE_ADMOB_ANDROID_REWARDED: 'ca-app-pub-1234567890/222',
      VITE_ADMOB_ANDROID_INTERSTITIAL: 'ca-app-pub-1234567890/333',
      VITE_REVENUECAT_ANDROID_KEY: 'goog_abcdef',
    };
    const js = 'a="ca-app-pub-1234567890/222";b="ca-app-pub-1234567890/333";c="goog_abcdef"';
    const xml = (id: string) => `<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${id}" />`;
    expect(manifestAdmobAppId(xml('ca-app-pub-1234567890~111'))).toBe('ca-app-pub-1234567890~111');
    expect(storeBuildProblems(env, js, xml('ca-app-pub-1234567890~111'))).toEqual([]);
    expect(storeBuildProblems(env, js + ';"ca-app-pub-3940256099942544/5224354917"', xml('ca-app-pub-1234567890~111')).join()).toMatch(/тестовый ID Google/);
    expect(storeBuildProblems(env, js + ';"test_abcdefghijklmnopqrstu"', xml('ca-app-pub-1234567890~111')).join()).toMatch(/test_/);
    expect(storeBuildProblems(env, js.replace('goog_abcdef', ''), xml('ca-app-pub-1234567890~111')).join()).toMatch(/goog_/);
    expect(storeBuildProblems(env, js, xml('ca-app-pub-3940256099942544~3347511713')).join()).toMatch(/ID приложения AdMob/);
    expect(storeBuildProblems({ ...env, VITE_ADMOB_TEST: '1' }, '', '')).toEqual([]);
  });

  it('SDK: targetSdk и compileSdk 36, minSdk 24', () => {
    expect(gradleExt(vars, 'targetSdkVersion')).toBe('36');
    expect(gradleExt(vars, 'compileSdkVersion')).toBe('36');
    expect(Number(gradleExt(vars, 'minSdkVersion'))).toBeGreaterThanOrEqual(24);
  });

  it('собранный манифест: лишние разрешения — ошибка; реклама, покупки, вибрация и сеть — можно', () => {
    const good = `<manifest><uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36"/>
      <uses-permission android:name="android.permission.INTERNET"/>
      <uses-permission android:name="android.permission.VIBRATE"/>
      <uses-permission android:name="com.google.android.gms.permission.AD_ID"/>
      <uses-permission android:name="android.permission.ACCESS_ADSERVICES_AD_ID"/>
      <uses-permission android:name="com.android.vending.BILLING"/>
      <uses-permission android:name="com.severgames.tinkerstack.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"/>
      <application android:appCategory="game"/></manifest>`;
    expect(mergedManifestProblems(good)).toEqual([]);
    const bad = good.replace('VIBRATE', 'CAMERA').replace('com.android.vending.BILLING', 'android.permission.READ_CONTACTS');
    const p = mergedManifestProblems(bad).join();
    expect(p).toMatch(/CAMERA/);
    expect(p).toMatch(/READ_CONTACTS/);
    expect(p).toMatch(/BILLING/);
    expect(mergedManifestProblems(good.replace('"36"', '"35"')).join()).toMatch(/targetSdk/);
  });

  it('номер сборки больше всех прошлых AAB', () => {
    const files = ['tinkerstack-0.1.0-58.aab', 'tinkerstack-0.1.0-60.apk', 'note.txt', 'tinkerstack-0.1.0-61.aab'];
    expect(bundleBuilds(files)).toEqual([58, 61]);
    expect(buildNumberProblems(62, files)).toEqual([]);
    expect(buildNumberProblems(61, files)).toEqual([]); // этот же AAB — уже собран, не ошибка
    expect(buildNumberProblems(60, files).join()).toMatch(/не больше/);
    expect(buildNumberProblems(1, [])).toEqual([]);
  });
});

describe('Тексты Google Play', () => {
  const section = (md: string, name: string) => new RegExp(`### ${name}\\n([^\\n]+)`).exec(md)?.[1] ?? '';
  it.each(['ru', 'en'])('%s: название ≤ 30, краткое ≤ 80, полное ≤ 4000', (lang) => {
    const md = readFileSync(`docs/store/${lang}.md`, 'utf8');
    const title = section(md, 'Title');
    const short = section(md, 'Short description');
    // Полное описание — до следующего раздела (## App Store).
    const full = (md.split('### Full description\n')[1] ?? '').split('\n## ')[0];
    // Название — одно и то же, по-английски, на всех языках карточки.
    expect(title).toBe('Tinker Stack: Workshop Puzzle');
    expect(title.length).toBeGreaterThan(0);
    expect(title.length).toBeLessThanOrEqual(30);
    expect(short.length).toBeGreaterThan(0);
    expect(short.length).toBeLessThanOrEqual(80);
    expect(full.trim().length).toBeGreaterThan(500);
    expect(full.trim().length).toBeLessThanOrEqual(4000);
  });
});
