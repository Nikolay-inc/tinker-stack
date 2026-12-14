// npm run android:bundle — подписанный AAB для Google Play (этап 10А.4, по образцу Glowtrail): номер сборки +1
// (version:bump), веб-часть (vite --mode app) → cap sync android → gradlew bundleRelease. versionCode — номер из
// app-build.json, versionName — версия из package.json (android/app/build.gradle читает их сам). Подпись — upload key
// из android/keystore.properties (в git не идёт). Готовый AAB — artifacts/android/tinkerstack-<версия>-<сборка>.aab.
// Флаг --apk — ещё и release APK (поставить на телефон: adb install).

import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { androidEnv } from './android-env';

const { env, missing } = androidEnv();
if (missing.length) {
  console.error(`Не найдено: ${missing.join('; ')}`);
  process.exit(1);
}
const KEY = 'android/keystore/tinkerstack-upload.jks';
if (!existsSync('android/keystore.properties')) {
  console.error(`Нет android/keystore.properties (upload key) — без него AAB не подписать.

Создать ключ (один раз; пароль придумайте и сохраните в менеджере паролей — без ключа обновления не загрузить):

  mkdir -p android/keystore
  keytool -genkeypair -v -keystore ${KEY} -alias upload -keyalg RSA -keysize 2048 -validity 10000

Затем создайте android/keystore.properties (файл в .gitignore, в git не попадёт):

  storeFile=keystore/tinkerstack-upload.jks
  storePassword=<пароль хранилища>
  keyAlias=upload
  keyPassword=<пароль ключа>

Подробно — docs/release-checklist.md, раздел «Android».`);
  process.exit(1);
}
// Без файла ключа Gradle молча соберёт НЕподписанный AAB — останавливаемся сразу.
const storeFile = /^storeFile=(.+)$/m.exec(readFileSync('android/keystore.properties', 'utf8'))?.[1]?.trim() ?? '';
if (!storeFile || !existsSync(`android/${storeFile}`)) {
  console.error(`Нет файла upload key android/${storeFile || '<storeFile>'} (путь из keystore.properties) — верните его на место.`);
  process.exit(1);
}
const run = (cmd: string, cwd = '.') => execSync(cmd, { stdio: 'inherit', cwd, env });

run('npx vite-node scripts/app-version.ts');
const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;
const build = (JSON.parse(readFileSync('app-build.json', 'utf8')) as { build: number }).build;
console.log(`Tinker Stack ${version} (${build}) для Google Play`);
run('npx tsc --noEmit');
run('npx vite build --mode app');
run('npx cap sync android');
const apk = process.argv.includes('--apk');
run(`./gradlew --no-daemon ${apk ? 'bundleRelease assembleRelease' : 'bundleRelease'}`, 'android');

mkdirSync('artifacts/android', { recursive: true });
const aab = `artifacts/android/tinkerstack-${version}-${build}.aab`;
copyFileSync('android/app/build/outputs/bundle/release/app-release.aab', aab);
console.log(`\n✓ AAB: ${aab} (versionCode ${build}, versionName ${version})`);
if (apk) {
  const out = `artifacts/android/tinkerstack-${version}-${build}.apk`;
  copyFileSync('android/app/build/outputs/apk/release/app-release.apk', out);
  console.log(`✓ APK: ${out}`);
}
console.log('Проверка перед загрузкой в Play: npm run android:check');
console.log('Не забудьте закоммитить app-build.json — номер сборки уже занят.');
