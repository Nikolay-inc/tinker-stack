// npm run version:bump — номер сборки приложения (versionCode) увеличивается при каждой сборке приложения
// (npm run build:app). Хранится в app-build.json (в git); первый — не ниже числа коммитов. Задать явно:
// npm run version:bump -- --build 42 (номер только растёт). Версия (versionName) — из package.json.
// android/app/build.gradle читает оба значения сам; игра показывает их внизу профиля (vite.config.ts →
// __APP_VERSION__, __APP_BUILD__); в iOS-проект номер и версию пишет этот скрипт (project.pbxproj). Перенесено из Glowtrail.

import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const FILE = 'app-build.json';
const version: string = JSON.parse(readFileSync('package.json', 'utf8')).version;
let commits = 0;
try {
  commits = Number(execSync('git rev-list --count HEAD').toString().trim()) || 0;
} catch {
  /* без git — от сохранённого номера */
}
const prev = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as { build: number }).build : 0;
const argIdx = process.argv.indexOf('--build');
const forced = argIdx > 0 ? Number(process.argv[argIdx + 1]) : NaN;
if (argIdx > 0 && !(Number.isInteger(forced) && forced > prev)) {
  console.error(`--build: нужен целый номер больше ${prev}`);
  process.exit(1);
}
// Без файла — не ниже числа коммитов (первый запуск); дальше — +1 к сохранённому.
const build = argIdx > 0 ? forced : (prev > 0 ? prev : commits) + 1;
writeFileSync(FILE, JSON.stringify({ version, build }, null, 2) + '\n');

// iOS: MARKETING_VERSION и CURRENT_PROJECT_VERSION во всех конфигурациях.
const pbx = 'ios/App/App.xcodeproj/project.pbxproj';
if (existsSync(pbx)) {
  const s = readFileSync(pbx, 'utf8')
    .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`)
    .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${build};`);
  writeFileSync(pbx, s);
}
console.log(`Версия ${version}, сборка ${build}`);
