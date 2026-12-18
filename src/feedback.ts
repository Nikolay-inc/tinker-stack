// «Написать в поддержку» (этап 9.1, по образцу feedback.ts Glowtrail): письмо на адрес поддержки с версией,
// сборкой, ID игрока, устройством и статистикой. Полная статистика копируется в буфер обмена (длинные
// mailto-ссылки почтовые программы обрезают), в само письмо уходит её начало.

import { Account } from './cloud/account';
import { isNative, LEGAL_URL } from './platform';
import { t } from './i18n';
import { LEVELS } from './levels/index';
import { SaveService } from './save/SaveService';
import { statsText } from './storage';
import { APP_BUILD, APP_VERSION } from './version';

/** Почта поддержки (публичный адрес, тот же, что у Glowtrail; он же — в site/privacy.html, сверяет тест). */
export const SUPPORT_EMAIL = 'severgamessupport@gmail.com';

/** Политика конфиденциальности (site/privacy.html → privacy.html в сборке). В приложении — страница на сайте студии (`LEGAL_URL`). */
export function privacyUrl(): string {
  return isNative() ? `${LEGAL_URL}privacy.html` : `${import.meta.env.BASE_URL}privacy.html`;
}

/** Открыть политику: в браузере — новая вкладка, в приложении — системный браузер (внешний адрес Capacitor открывает сам). */
export function openPrivacy() {
  window.open(privacyUrl(), '_blank');
}

/** Условия использования (site/terms.html → terms.html в сборке, по образцу Glowtrail). В приложении — страница на сайте студии (`LEGAL_URL`). */
export function termsUrl(): string {
  return isNative() ? `${LEGAL_URL}terms.html` : `${import.meta.env.BASE_URL}terms.html`;
}

/** Открыть условия использования — как политику. */
export function openTerms() {
  window.open(termsUrl(), '_blank');
}
/** Сколько символов статистики кладём прямо в письмо. */
const BODY_STATS = 1400;

export interface Feedback {
  subject: string;
  body: string;
  /** Полный текст для буфера обмена. */
  full: string;
  url: string;
}

/** Собрать письмо. Чистая функция — проверяется тестом. */
export function buildFeedback(to: string, stats: string, info: { version: string; build: number; playerId: string; device: string }): Feedback {
  const head = [t('fb_version', { v: info.version }), t('fb_build', { v: info.build }), t('fb_player', { v: info.playerId }), t('fb_device', { v: info.device })].join('\n');
  const full = `${head}\n\n${stats}`;
  const cut = stats.length > BODY_STATS ? `${stats.slice(0, BODY_STATS)}\n${t('fb_cut')}` : stats;
  const body = `${t('fb_hello')}\n\n\n\n— — —\n${head}\n\n${cut}`;
  const subject = t('fb_subject', { v: `${info.version} (${info.build})` });
  const url = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { subject, body, full, url };
}

/** Открыть письмо в поддержку: статистику — в буфер обмена, письмо — в почтовой программе. */
export async function sendFeedback(): Promise<void> {
  const fb = buildFeedback(SUPPORT_EMAIL, statsText(LEVELS.length, navigator.userAgent, Account.user ? t('stats_account_cloud') : t('stats_guest')), {
    version: APP_VERSION,
    build: APP_BUILD,
    playerId: SaveService.load().profile.playerId,
    device: navigator.userAgent,
  });
  try {
    await navigator.clipboard?.writeText(fb.full);
  } catch {
    /* без буфера — статистика всё равно в письме (начало) */
  }
  window.location.href = fb.url;
}
