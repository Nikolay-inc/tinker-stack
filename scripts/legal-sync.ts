// Выкладка страниц сайта на сайт студии Sever Games (репозиторий Nikolay-inc/nikolay-inc.github.io, папка
// legal/tinker-stack/ → LEGAL_URL в src/platform.ts). Источник — site/*.html этого репозитория (их сверяют тесты),
// копия — в локальном клоне сайта (по умолчанию ../nikolay-inc.github.io, иначе `-- --site <путь>`).
// Скрипт только копирует файлы: коммит и пуш в репозиторий сайта — руками.

import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SITE_PAGES } from './sitePages';

const arg = process.argv.indexOf('--site');
const site = resolve(arg > 0 ? process.argv[arg + 1] : '../nikolay-inc.github.io');
if (!existsSync(join(site, '.git'))) {
  console.error(`Нет клона сайта: ${site}\ngit clone https://github.com/Nikolay-inc/nikolay-inc.github.io.git ${site}`);
  process.exit(1);
}
const dir = join(site, 'legal', 'tinker-stack');
mkdirSync(dir, { recursive: true });
const files: [string, string][] = [
  ...SITE_PAGES.map((n): [string, string] => [`site/${n}.html`, `${n}.html`]),
  ['public/favicon.svg', 'favicon.svg'],
];
let changed = 0;
for (const [from, to] of files) {
  const dst = join(dir, to);
  const same = existsSync(dst) && readFileSync(dst).equals(readFileSync(from));
  if (!same) {
    copyFileSync(from, dst);
    changed++;
  }
  console.log(`${same ? '  ' : '✎ '}${to}`);
}
console.log(changed ? `\nОбновлено файлов: ${changed} в ${dir} — закоммить их в репозитории сайта.` : '\nСайт уже совпадает ✓');
