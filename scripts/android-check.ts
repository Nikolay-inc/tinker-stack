// npm run android:check — проверка Android-проекта перед загрузкой в Google Play (этап 10А.4, по образцу Glowtrail):
// targetSdk и compileSdk 36, minSdk 24+, категория «игра», портрет, predictive back, интернет, рекламный ID, BILLING и ID
// приложения AdMob (этап 11.1), версия и номер сборки больше прошлого AAB, upload key вне git, адаптивная иконка
// с монохромным слоем, заставка; в собранном AAB — подпись и собранный манифест. Сборка для магазина (VITE_ADMOB_TEST=0):
// в JS из AAB нет тестовых ID Google и ключа test_…, есть боевые блоки и goog_…, ID приложения AdMob в манифесте —
// боевой (ошибки). Тестовая сборка — боевые ID и ключ RevenueCat только предупреждения.

import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv } from 'vite';
import { buildNumberProblems, gradleExt, manifestAdmobAppId, manifestProblems, mergedManifestProblems, MIN_SDK, monetizationWarnings, storeBuildProblems } from './android-checks';

const errors: string[] = [];
const ok = (cond: boolean, msg: string) => (cond ? console.log(`✓ ${msg}`) : errors.push(msg));
const list = (problems: string[], msg: string) => ok(problems.length === 0, `${msg}${problems.length ? `: ${problems.join('; ')}` : ''}`);
const read = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8') : '');

const pkg = JSON.parse(read('package.json')) as { version: string };
const build = existsSync('app-build.json') ? (JSON.parse(read('app-build.json')) as { build: number }).build : 0;
const vars = read('android/variables.gradle');
const appGradle = read('android/app/build.gradle');
const rootGradle = read('android/build.gradle');

// Требования Google Play 2026.
ok(gradleExt(vars, 'targetSdkVersion') === '36', `targetSdk 36 (сейчас ${gradleExt(vars, 'targetSdkVersion')})`);
ok(gradleExt(vars, 'compileSdkVersion') === '36', `compileSdk 36 (сейчас ${gradleExt(vars, 'compileSdkVersion')})`);
const minSdk = Number(gradleExt(vars, 'minSdkVersion'));
ok(minSdk >= MIN_SDK, `minSdk ${minSdk} (Play требует ${MIN_SDK}+)`);
const agp = /com\.android\.tools\.build:gradle:(\d+)\.(\d+)/.exec(rootGradle);
ok(!!agp && (Number(agp[1]) > 8 || (Number(agp[1]) === 8 && Number(agp[2]) >= 9)), `Android Gradle Plugin ${agp ? `${agp[1]}.${agp[2]}` : '?'} (нужен 8.9+ для SDK 36 и 16 КБ)`);
list(manifestProblems(read('android/app/src/main/AndroidManifest.xml')), 'манифест: «игра», портрет, predictive back, интернет, AD_ID, BILLING, ID приложения AdMob');

// Версия: Gradle читает её сам (app/build.gradle → package.json, app-build.json).
ok(appGradle.includes("'package.json'") && appGradle.includes("'app-build.json'"), `versionName ${pkg.version} из package.json, versionCode из app-build.json`);
const aabs = existsSync('artifacts/android') ? readdirSync('artifacts/android') : [];
list(buildNumberProblems(build, aabs), `versionCode ${build} больше прошлых AAB`);
ok(read('capacitor.config.ts').includes("appId: 'com.severgames.tinkerstack'") && /applicationId "com\.severgames\.tinkerstack"/.test(appGradle), 'applicationId com.severgames.tinkerstack');
ok(/<string name="app_name">Tinker Stack<\/string>/.test(read('android/app/src/main/res/values/strings.xml')), 'имя под иконкой: Tinker Stack');

// Иконка и заставка (npm run icons).
ok(/<monochrome>/.test(read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml')) && existsSync('android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_monochrome.png'), 'адаптивная иконка с монохромным слоем');
ok(/windowSplashScreenAnimatedIcon/.test(read('android/app/src/main/res/values/styles.xml')) && existsSync('android/app/src/main/res/drawable-xxxhdpi/splash_icon.png'), 'заставка SplashScreen API');

// Подпись: upload key вне git.
const ignored = (p: string) => {
  try {
    execSync(`git check-ignore -q ${p}`);
    return true;
  } catch {
    return false;
  }
};
const props = read('android/keystore.properties');
const storeFile = /^storeFile=(.+)$/m.exec(props)?.[1]?.trim() ?? '';
ok(!!props && !!storeFile && existsSync(join('android', storeFile)), 'upload key: android/keystore.properties и файл ключа');
ok(ignored('android/keystore.properties') && ignored(join('android', storeFile || 'keystore/tinkerstack-upload.jks')), 'keystore и keystore.properties в .gitignore');
ok(read('.env.app').split('\n').every((l) => !/SERVICE_ROLE|SECRET/i.test(l)), 'в .env.app нет секретного ключа Supabase');

// Собранный AAB: подпись и собранный манифест.
const aab = 'android/app/build/outputs/bundle/release/app-release.aab';
if (!existsSync(aab)) errors.push('нет собранного AAB — npm run android:bundle');
else {
  const entries = execFileSync('unzip', ['-Z1', aab]).toString();
  ok(/META-INF\/[^/\n]+\.(RSA|DSA|EC)$/m.test(entries), 'AAB подписан (upload key)');
  const merged = 'android/app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml';
  if (existsSync(merged)) list(mergedManifestProblems(read(merged)), 'собранный манифест: minSdk, targetSdk 36, «игра», только нужные разрешения');
  else errors.push('нет собранного манифеста release — npm run android:bundle');
}

// Реклама и покупки: боевые ID и ключи — предупреждения.
const env = { ...loadEnv('app', process.cwd(), ''), ...process.env } as Record<string, string | undefined>;
const assets = 'android/app/src/main/assets/public/assets';
// JS приложения — из самого AAB (то, что уйдёт в Play); нет AAB — из копии веба в android/.
const aabJs = () => {
  try {
    return execFileSync('unzip', ['-p', aab, 'base/assets/public/assets/*.js'], { maxBuffer: 64 << 20 }).toString();
  } catch {
    return '';
  }
};
const bundle = existsSync(aab) ? aabJs() : existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.js')).map((f) => read(join(assets, f))).join('\n') : undefined;
const mergedXml = read('android/app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml');
if (env.VITE_ADMOB_TEST?.trim() === '0') {
  const store = storeBuildProblems(env, bundle ?? '', mergedXml);
  if (store.length) errors.push(...store.map((p) => `сборка для магазина: ${p}`));
  else console.log(`✓ сборка для магазина: в AAB нет тестовых ID Google и ключа test_…, есть боевые блоки AdMob и goog_…; APPLICATION_ID ${manifestAdmobAppId(mergedXml)}`);
}
const warns = monetizationWarnings(env, bundle);
if (warns.length) console.warn(`\n! Реклама и покупки (не мешает закрытому тесту):\n${warns.map((w) => `  - ${w}`).join('\n')}`);
else console.log('✓ реклама и покупки: боевые ID AdMob и ключ RevenueCat');

if (errors.length) {
  console.error(`\n✗ Не готово:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  process.exit(1);
}
console.log('\nAAB готов к загрузке в Google Play ✓');
