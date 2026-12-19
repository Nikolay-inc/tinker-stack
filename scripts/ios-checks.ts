// Чистые проверки iOS-проекта для npm run ios:check (scripts/ios-check.ts) и тестов (tests/ios.test.ts).
// Перенесено из Glowtrail (scripts/ios-check.ts, revenuecat-check.ts, launch-check.ts) без Firebase и Sentry.

export type AppEnv = Record<string, string | undefined>;

export const GOOGLE_TEST_PUB = 'ca-app-pub-3940256099942544';
const TEST_KEY_IN_JS = /["'`]test_[A-Za-z0-9]{16,}["'`]/;

/** Строка-значение ключа Info.plist (`<key>K</key><string>…</string>`), иначе ''. */
export function plistString(plist: string, key: string): string {
  return new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(plist)?.[1] ?? '';
}

/**
 * Сценовый жизненный цикл (Apple TN3187): без него приложение, собранное Xcode 27, на iOS 27 закрывается сразу.
 * В Info.plist — UIApplicationSceneManifest с делегатом `$(PRODUCT_MODULE_NAME).SceneDelegate` и storyboard Main,
 * без UIMainStoryboardFile; в Swift — класс `SceneDelegate: …UIWindowSceneDelegate`.
 */
export function sceneLifecycleProblems(plist: string, swift: string): string[] {
  const out: string[] = [];
  const manifest = /<key>UIApplicationSceneManifest<\/key>\s*<dict>([\s\S]*?)\n\t<\/dict>/.exec(plist)?.[1];
  if (!manifest) return ['в Info.plist нет UIApplicationSceneManifest'];
  const role = /<key>UIWindowSceneSessionRoleApplication<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(manifest)?.[1];
  if (!role) out.push('в манифесте нет конфигурации UIWindowSceneSessionRoleApplication');
  else {
    if (!/<key>UISceneDelegateClassName<\/key>\s*<string>\$\(PRODUCT_MODULE_NAME\)\.SceneDelegate<\/string>/.test(role))
      out.push('делегат сцены — не $(PRODUCT_MODULE_NAME).SceneDelegate');
    if (!/<key>UISceneStoryboardFile<\/key>\s*<string>Main<\/string>/.test(role)) out.push('у сцены нет UISceneStoryboardFile = Main');
  }
  if (!/<key>UIApplicationSupportsMultipleScenes<\/key>\s*<false\/>/.test(manifest)) out.push('UIApplicationSupportsMultipleScenes должно быть NO');
  if (/<key>UIMainStoryboardFile<\/key>/.test(plist)) out.push('UIMainStoryboardFile лишний при сценовом цикле');
  if (!/class\s+SceneDelegate\s*:[^{]*\bUIWindowSceneDelegate\b/.test(swift)) out.push('нет класса SceneDelegate: UIWindowSceneDelegate');
  return out;
}

/** Info.plist: имя под иконкой, ID AdMob (тот же, что в .env.app), ATT, SKAdNetwork, шифрование, только портрет. */
export function plistProblems(plist: string, env: AppEnv): string[] {
  const out: string[] = [];
  if (plistString(plist, 'CFBundleDisplayName') !== 'Tinker Stack') out.push('CFBundleDisplayName — не «Tinker Stack»');
  const gad = plistString(plist, 'GADApplicationIdentifier');
  const want = (env.VITE_ADMOB_IOS_APP ?? '').trim();
  if (!/^ca-app-pub-\d+~\d+$/.test(gad)) out.push('нет GADApplicationIdentifier');
  else if (env.VITE_ADMOB_TEST === '0' && gad.startsWith(GOOGLE_TEST_PUB)) out.push('GADApplicationIdentifier — тестовый ID Google в сборке для App Store');
  else if (want && gad !== want) out.push(`GADApplicationIdentifier ${gad} не совпадает с VITE_ADMOB_IOS_APP ${want}`);
  if (!plistString(plist, 'NSUserTrackingUsageDescription')) out.push('нет NSUserTrackingUsageDescription (текст запроса ATT)');
  if ((plist.match(/\.skadnetwork<\/string>/g) ?? []).length < 50) out.push('SKAdNetworkItems — нет списка Google');
  if (!/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/.test(plist)) out.push('ITSAppUsesNonExemptEncryption должно быть NO');
  const orient = /<key>UISupportedInterfaceOrientations<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(plist)?.[1] ?? '';
  if (!/Portrait</.test(orient) || /Landscape/.test(orient)) out.push('ориентация — только портрет');
  return out;
}

/** project.pbxproj: версия, номер сборки, команда, автоматическая подпись, Bundle ID, privacy manifest в ресурсах. */
export function pbxProblems(pbx: string, version: string, build: number, team = 'R457T4MLSR'): string[] {
  const out: string[] = [];
  const all = (re: RegExp, want: string) => {
    const found = [...pbx.matchAll(re)].map((m) => m[1]);
    return found.length > 0 && found.every((v) => v === want);
  };
  if (!all(/MARKETING_VERSION = ([^;]+);/g, version)) out.push(`MARKETING_VERSION — не ${version}`);
  if (!all(/CURRENT_PROJECT_VERSION = ([^;]+);/g, String(build))) out.push(`CURRENT_PROJECT_VERSION — не ${build} (npm run version:bump пишет его сам)`);
  if (!all(/DEVELOPMENT_TEAM = ([^;]+);/g, team)) out.push(`DEVELOPMENT_TEAM — не ${team}`);
  if (!all(/CODE_SIGN_STYLE = ([^;]+);/g, 'Automatic')) out.push('подпись — не автоматическая');
  if (!all(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g, 'com.severgames.tinkerstack')) out.push('Bundle ID — не com.severgames.tinkerstack');
  if (!pbx.includes('PrivacyInfo.xcprivacy in Resources')) out.push('PrivacyInfo.xcprivacy не в ресурсах App');
  if (!pbx.includes('InfoPlist.strings in Resources')) out.push('InfoPlist.strings (переводы ATT) не в ресурсах App');
  return out;
}

/** PrivacyInfo.xcprivacy: NSPrivacyTracking = true допустим только с непустым NSPrivacyTrackingDomains (ITMS-91064). */
export function privacyManifestProblems(xml: string): string[] {
  const out: string[] = [];
  const tracking = /<key>NSPrivacyTracking<\/key>\s*<true\/>/.test(xml);
  const domains = /<key>NSPrivacyTrackingDomains<\/key>\s*<array>\s*<string>/.test(xml);
  if (tracking && !domains) out.push('NSPrivacyTracking = true без NSPrivacyTrackingDomains (ITMS-91064)');
  if (!xml.includes('NSPrivacyAccessedAPICategoryUserDefaults')) out.push('нет причины доступа к UserDefaults (CA92.1)');
  return out;
}

/** Сборка для App Store (VITE_ADMOB_TEST=0): в JS только боевые блоки iOS и ключ appl_…, без тестовых ID и test_…. */
export function iosBundleProblems(env: AppEnv, bundle: string | undefined): string[] {
  const v = (k: string) => (env[k] ?? '').trim();
  const out: string[] = [];
  const key = v('VITE_REVENUECAT_IOS_KEY');
  if (!/^appl_[A-Za-z0-9]+$/.test(key)) out.push('VITE_REVENUECAT_IOS_KEY — нужен боевой ключ appl_…');
  if (v('VITE_ADMOB_TEST') !== '0') return [...out, 'VITE_ADMOB_TEST не 0 — сборка с тестовой рекламой'];
  const units = ['REWARDED', 'INTERSTITIAL'].map((k) => v(`VITE_ADMOB_IOS_${k}`));
  if (units.some((u) => !/^ca-app-pub-\d+\/\d+$/.test(u))) out.push('нет боевых блоков VITE_ADMOB_IOS_REWARDED / _INTERSTITIAL');
  if (v('VITE_RC_TEST_STORE') === '1') out.push('VITE_RC_TEST_STORE=1 в сборке для App Store');
  if (bundle === undefined) return [...out, 'ios/App/App/public не собран — npm run build:app && npx cap sync ios'];
  if (bundle.includes(GOOGLE_TEST_PUB)) out.push(`в бандле тестовые ID Google (${GOOGLE_TEST_PUB})`);
  if (TEST_KEY_IN_JS.test(bundle)) out.push('в бандле ключ Test Store RevenueCat (test_…)');
  if (units.some((u) => u && !bundle.includes(u)) || (key && !bundle.includes(key)))
    out.push('бандл собран без боевых блоков AdMob или ключа appl_… — npm run build:app && npx cap sync ios');
  return out;
}
