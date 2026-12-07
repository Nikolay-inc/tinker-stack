// Когда предложить гостю войти или зарегистрироваться: один раз, после победы на уровне 6 (как в Glowtrail) —
// когда игрок закрыл окно победы, не поверх него.
// Кнопка «Войти / регистрация» в меню при этом есть всегда (аккаунт мог быть создан на другом устройстве).

import { SaveService, type SaveData } from '../save/SaveService';

/** С какого уровня предлагаем аккаунт: к этому времени у игрока уже есть что терять. */
export const ACCOUNT_PROMPT_LEVEL = 6;

/** Гость (не вошёл), вход настроен, пройден уровень 6 или дальше, и окно ещё не показывали. */
export function shouldAskForAccount(save: SaveData, opts: { signedIn: boolean; configured: boolean }): boolean {
  if (opts.signedIn || !opts.configured) return false;
  if (save.profile.accountAsked) return false;
  return Object.entries(save.progress.stars).some(([id, n]) => Number(id) >= ACCOUNT_PROMPT_LEVEL && n > 0);
}

/** Отметить, что окно показали (больше не навязываем). */
export function markAccountAsked() {
  SaveService.update((d) => {
    d.profile.accountAsked = true;
    d.log.push({ t: new Date().toISOString(), ev: 'account_prompt' });
  });
}
