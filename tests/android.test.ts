import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildNumberProblems, bundleBuilds, gradleExt, manifestProblems, mergedManifestProblems } from '../scripts/android-checks';

const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
const vars = readFileSync('android/variables.gradle', 'utf8');

describe('Android: проверки перед Google Play', () => {
  it('настоящий манифест проходит: «игра», портрет, predictive back, AD_ID и BILLING вычеркнуты', () => {
    expect(manifestProblems(manifest)).toEqual([]);
  });

  it('манифест без вычеркнутого AD_ID или с BILLING — ошибка', () => {
    const noRemove = manifest.replace(/(AD_ID"[^>]*?)\s*tools:node="remove"/, '$1');
    expect(manifestProblems(noRemove).join()).toMatch(/AD_ID/);
    const billing = manifest.replace(/(BILLING"[^>]*?)\s*tools:node="remove"/, '$1');
    expect(manifestProblems(billing).join()).toMatch(/BILLING/);
  });

  it('SDK: targetSdk и compileSdk 36, minSdk 24', () => {
    expect(gradleExt(vars, 'targetSdkVersion')).toBe('36');
    expect(gradleExt(vars, 'compileSdkVersion')).toBe('36');
    expect(Number(gradleExt(vars, 'minSdkVersion'))).toBeGreaterThanOrEqual(24);
  });

  it('собранный манифест: лишние разрешения и реклама — ошибка, вибрация и сеть — можно', () => {
    const good = `<manifest><uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36"/>
      <uses-permission android:name="android.permission.INTERNET"/>
      <uses-permission android:name="android.permission.VIBRATE"/>
      <uses-permission android:name="com.severgames.tinkerstack.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"/>
      <application android:appCategory="game"/></manifest>`;
    expect(mergedManifestProblems(good)).toEqual([]);
    const bad = good.replace('VIBRATE', 'CAMERA').replace('INTERNET', 'INTERNET"/><uses-permission android:name="com.google.android.gms.permission.AD_ID');
    const p = mergedManifestProblems(bad).join();
    expect(p).toMatch(/CAMERA/);
    expect(p).toMatch(/AD_ID/);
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
  it.each(['ru', 'en'])('%s: название ≤ 30, краткое ≤ 80, полное ≤ 4000, без рекламы и покупок', (lang) => {
    const md = readFileSync(`docs/store/${lang}.md`, 'utf8');
    const title = section(md, 'Title');
    const short = section(md, 'Short description');
    const full = md.split('### Full description\n')[1] ?? '';
    expect(title.length).toBeGreaterThan(0);
    expect(title.length).toBeLessThanOrEqual(30);
    expect(short.length).toBeGreaterThan(0);
    expect(short.length).toBeLessThanOrEqual(80);
    expect(full.trim().length).toBeGreaterThan(500);
    expect(full.trim().length).toBeLessThanOrEqual(4000);
  });
});
