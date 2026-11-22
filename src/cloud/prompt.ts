// Когда предложить гостю войти или зарегистрироваться: один раз, после первой победы.
// Кнопка «Войти / регистрация» в меню при этом есть всегда (аккаунт мог быть создан на другом устройстве).

import { SaveService, type SaveData } from '../save/SaveService';

/** Гость (не вошёл), вход настроен, уровень пройден, и окно ещё не показывали. */
export function shouldAskForAccount(save: SaveData, opts: { signedIn: boolean; configured: boolean }): boolean {
  if (opts.signedIn || !opts.configured) return false;
  if (save.profile.accountAsked) return false;
  return Object.values(save.progress.stars).some((n) => n > 0);
}

/** Отметить, что окно показали (больше не навязываем). */
export function markAccountAsked() {
  SaveService.update((d) => {
    d.profile.accountAsked = true;
    d.log.push({ t: new Date().toISOString(), ev: 'account_prompt' });
  });
}
