// npm run ios:strings — ios/App/App/<язык>.lproj/InfoPlist.strings из i18n (src/monetization/iosStrings.ts):
// название под иконкой «Tinker Stack» и текст запроса ATT (ключ i18n — ATT_TEXT_KEY). Запускать после изменения
// перевода; тест (tests/ios.test.ts) сверяет файлы с переводами.

import { mkdirSync, writeFileSync } from 'node:fs';
import { infoPlistStrings, IOS_LANGS } from '../src/monetization/iosStrings';

for (const lang of IOS_LANGS) {
  const dir = `ios/App/App/${lang}.lproj`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/InfoPlist.strings`, infoPlistStrings(lang));
}
console.log(`iOS: ${IOS_LANGS.length} × InfoPlist.strings`);
