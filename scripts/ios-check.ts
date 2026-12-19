// npm run ios:check — проверка iOS-проекта перед архивом для TestFlight (по образцу Glowtrail; чистые проверки —
// scripts/ios-checks.ts, тест tests/ios.test.ts): версия и номер сборки, команда, автоматическая подпись, Bundle ID,
// Info.plist (имя под иконкой, ID AdMob, ATT и переводы, SKAdNetwork, шифрование, портрет, сценовый цикл UIScene),
// PrivacyInfo.xcprivacy, иконка 1024×1024 без прозрачности, бандл ios/App/App/public — только боевая реклама и ключ appl_….

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { loadEnv } from 'vite';
import { iosBundleProblems, pbxProblems, plistProblems, privacyManifestProblems, sceneLifecycleProblems } from './ios-checks';
import { IOS_LANGS } from '../src/monetization/iosStrings';

const errors: string[] = [];
const report = (problems: string[], msg: string) => {
  if (problems.length) errors.push(...problems.map((p) => `${msg}: ${p}`));
  else console.log(`✓ ${msg}`);
};

const APP = 'ios/App/App';
const read = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const env = { ...loadEnv('app', process.cwd(), 'VITE_'), ...process.env };
const version: string = JSON.parse(read('package.json')).version;
const build: number = existsSync('app-build.json') ? JSON.parse(read('app-build.json')).build : 0;

report(pbxProblems(read('ios/App/App.xcodeproj/project.pbxproj'), version, build), `проект: версия ${version}, сборка ${build}, команда, подпись, Bundle ID`);
const plist = read(`${APP}/Info.plist`);
report(plistProblems(plist, env), `Info.plist: «Tinker Stack», AdMob ${/GADApplicationIdentifier<\/key>\s*<string>([^<]*)/.exec(plist)?.[1] ?? '—'}, ATT, SKAdNetwork`);
report(IOS_LANGS.filter((l) => !read(`${APP}/${l}.lproj/InfoPlist.strings`).includes('NSUserTrackingUsageDescription')).map((l) => `нет ${l}.lproj/InfoPlist.strings — npm run ios:strings`), `тексты ATT: ${IOS_LANGS.join(', ')}`);
report(sceneLifecycleProblems(plist, read(`${APP}/AppDelegate.swift`)), 'сценовый жизненный цикл UIScene');
report(privacyManifestProblems(read(`${APP}/PrivacyInfo.xcprivacy`)), 'PrivacyInfo.xcprivacy');

// PNG: ширина и высота — байты 16–23, тип цвета — байт 25 (2 — RGB без альфы).
const iconFile = `${APP}/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`;
const icon = existsSync(iconFile) ? readFileSync(iconFile) : null;
report(
  !icon ? ['нет иконки — npm run icons'] : [
    ...(icon.readUInt32BE(16) === 1024 && icon.readUInt32BE(20) === 1024 ? [] : ['не 1024×1024']),
    ...(icon[25] === 2 || icon[25] === 0 ? [] : ['есть прозрачность']),
  ],
  'иконка 1024×1024 без прозрачности',
);

const assets = `${APP}/public/assets`;
const bundle = existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.js')).map((f) => readFileSync(`${assets}/${f}`, 'utf8')).join('\n') : undefined;
report(iosBundleProblems(env, bundle), 'бандл: боевые блоки AdMob iOS и ключ appl_…, без тестовых ID Google и test_…');

if (errors.length) {
  console.error(`\n✗ Не готово:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  process.exit(1);
}
console.log('\nПроект готов к архиву для TestFlight ✓');
