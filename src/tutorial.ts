// Подсказки обучения новичка: каждая показывается один раз (profile.tipsSeen), отметка переживает
// вход в аккаунт (объединение при слиянии с облаком).

import { SaveService } from './save/SaveService';

/**
 * Подсказки: tabs — нижняя панель вкладок (первый показ экрана с вкладками); currency — окно «Монеты и болты»
 * (после обучения, на трассе); stars — за что звёзды (первая победа на уровне с лимитом); tour_* — знакомство
 * с экраном меты при первом входе (рука по 2–3 шагам, src/ui/tour.ts); ws_first — первое (бесплатное)
 * восстановление в мастерской: рука ведёт к верстаку и к кнопке «Восстановить»; ws_tour — после него: цель района и болты; ws_car_tune — машине нужна
 * постройка на ★★★ (1.1.0); open_* — окно «Открыт новый район» показано, seen_* — игрок заходил в район (district.ts).
 */
export type TipId = 'tabs' | 'currency' | 'stars' | 'tour_profile' | 'tour_shop' | 'ws_first' | 'ws_tour' | 'ws_decor2' | 'ws_car' | 'ws_tools' | 'boost_magnet' | 'boost_key' | 'boost_shelf' | 'hints_limit' | 'world_scrapyard' | 'world_factory' | 'ws_scrapyard' | 'ws_factory' | 'shift' | 'orders' | 'tour_skins' | 'ws_car_tune' | 'open_scrapyard' | 'open_factory' | 'seen_scrapyard' | 'seen_factory';

/** Последний уровень обучения. */
export const TUTORIAL_LAST = 10;

/** Обучение пройдено: последний обучающий уровень пройден или пропущен. */
export function tutorialDone(): boolean {
  const p = SaveService.load().progress;
  return (p.stars[TUTORIAL_LAST] ?? 0) > 0 || !!p.skipped[TUTORIAL_LAST];
}

export function tipSeen(id: TipId): boolean {
  return SaveService.load().profile.tipsSeen.includes(id);
}

export function markTip(id: TipId) {
  if (tipSeen(id)) return;
  SaveService.update((d) => void d.profile.tipsSeen.push(id));
}
