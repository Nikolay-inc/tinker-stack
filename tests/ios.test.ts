// iOS-проект (TestFlight): чистые проверки scripts/ios-checks.ts и сами файлы ios/App — Info.plist, переводы ATT,
// privacy manifest, версия и номер сборки.

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadEnv } from 'vite';
import { iosBundleProblems, pbxProblems, plistProblems, privacyManifestProblems, sceneLifecycleProblems } from '../scripts/ios-checks';
import { infoPlistStrings, IOS_LANGS } from '../src/monetization/iosStrings';

const APP = 'ios/App/App';
const read = (f: string) => readFileSync(f, 'utf8');
const env = loadEnv('app', process.cwd(), 'VITE_');
const hasIos = existsSync(`${APP}/Info.plist`);

describe.runIf(hasIos)('iOS-проект', () => {
  const plist = read(`${APP}/Info.plist`);

  it('Info.plist: «Tinker Stack», боевой ID AdMob из .env.app, ATT, SKAdNetwork, портрет', () => {
    expect(plistProblems(plist, env)).toEqual([]);
    expect(plist).toContain(`<string>${env.VITE_ADMOB_IOS_APP}</string>`);
  });

  it('сценовый жизненный цикл (иначе Xcode 27 → закрытие на iOS 27)', () => {
    expect(sceneLifecycleProblems(plist, read(`${APP}/AppDelegate.swift`))).toEqual([]);
  });

  it('проект: версия из package.json, номер из app-build.json, команда, подпись, ресурсы', () => {
    const { version } = JSON.parse(read('package.json'));
    const { build } = JSON.parse(read('app-build.json'));
    expect(pbxProblems(read('ios/App/App.xcodeproj/project.pbxproj'), version, build)).toEqual([]);
  });

  it('privacy manifest без отслеживающих доменов и с причиной UserDefaults', () => {
    expect(privacyManifestProblems(read(`${APP}/PrivacyInfo.xcprivacy`))).toEqual([]);
  });

  it('InfoPlist.strings совпадают с переводами (npm run ios:strings)', () => {
    for (const lang of IOS_LANGS) expect(read(`${APP}/${lang}.lproj/InfoPlist.strings`)).toBe(infoPlistStrings(lang));
  });
});

describe('проверки iOS', () => {
  const store = {
    VITE_ADMOB_TEST: '0',
    VITE_ADMOB_IOS_APP: 'ca-app-pub-1~2',
    VITE_ADMOB_IOS_REWARDED: 'ca-app-pub-1/3',
    VITE_ADMOB_IOS_INTERSTITIAL: 'ca-app-pub-1/4',
    VITE_REVENUECAT_IOS_KEY: 'appl_abc',
  };
  const good = 'x"ca-app-pub-1/3""ca-app-pub-1/4""appl_abc"';

  it('бандл для App Store: только боевые блоки и appl_…', () => {
    expect(iosBundleProblems(store, good)).toEqual([]);
    expect(iosBundleProblems(store, `${good}"ca-app-pub-3940256099942544/1712485313"`).join()).toMatch(/тестовые ID Google/);
    expect(iosBundleProblems(store, `${good}"test_0123456789abcdefXYZ"`).join()).toMatch(/test_/);
    expect(iosBundleProblems(store, 'x"ca-app-pub-1/3"').join()).toMatch(/без боевых блоков/);
    expect(iosBundleProblems({ ...store, VITE_ADMOB_TEST: '1' }, good).join()).toMatch(/тестовой рекламой/);
    expect(iosBundleProblems({ ...store, VITE_REVENUECAT_IOS_KEY: 'test_x' }, good).join()).toMatch(/appl_/);
  });

  it('ID AdMob в Info.plist сверяется с .env.app, тестовый ID Google — ошибка', () => {
    const plist = (id: string) => `<key>GADApplicationIdentifier</key>\n<string>${id}</string>`;
    expect(plistProblems(plist('ca-app-pub-1~9'), store).join()).toMatch(/не совпадает/);
    expect(plistProblems(plist('ca-app-pub-3940256099942544~1458002511'), store).join()).toMatch(/тестовый ID Google/);
  });

  it('NSPrivacyTracking = true без доменов — ITMS-91064', () => {
    const xml = '<key>NSPrivacyTracking</key><true/><key>NSPrivacyTrackingDomains</key><array/>NSPrivacyAccessedAPICategoryUserDefaults';
    expect(privacyManifestProblems(xml).join()).toMatch(/ITMS-91064/);
  });
});
