// Где запущена игра: в мобильном приложении (Capacitor, Android) или в браузере. Перенесено из Glowtrail.

import { Capacitor } from '@capacitor/core';

export function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function platform(): 'ios' | 'android' | 'web' {
  try {
    return Capacitor.getPlatform() as 'ios' | 'android' | 'web';
  } catch {
    return 'web';
  }
}

/** Адрес веб-версии: в приложении ссылки из писем (подтверждение, сброс пароля) ведут сюда. */
export const WEB_URL = 'https://nikolay-inc.github.io/tinker-stack/';

/** Политика и условия использования на сайте студии Sever Games (репозиторий Nikolay-inc/nikolay-inc.github.io,
 *  выкладка — `npm run legal:sync`): эти адреса указаны в Google Play и App Store, из приложения ссылки ведут сюда. */
export const LEGAL_URL = 'https://nikolay-inc.github.io/legal/tinker-stack/';
