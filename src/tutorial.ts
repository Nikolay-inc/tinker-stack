// Подсказки обучения новичка: каждая показывается один раз (profile.tipsSeen), отметка переживает
// вход в аккаунт (объединение при слиянии с облаком).

import { SaveService } from './save/SaveService';

/** Подсказки: tabs — нижняя панель вкладок (первый показ экрана с вкладками), drag — перенос перетаскиванием. */
export type TipId = 'tabs' | 'drag';

export function tipSeen(id: TipId): boolean {
  return SaveService.load().profile.tipsSeen.includes(id);
}

export function markTip(id: TipId) {
  if (tipSeen(id)) return;
  SaveService.update((d) => void d.profile.tipsSeen.push(id));
}
