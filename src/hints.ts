// Подсказки игрока поверх сохранения (этап 7.2, как в Glowtrail): сколько осталось, потратить, купить в запас.
// Правила — чистые функции src/core/economy.ts (useHint, buyHint); здесь — сегодняшний день, сохранение и лог.

import { buyHint, freeHintsLeft, hintsAvailable, HINT_PRICE, localDay, useHint } from './core/economy';
import { SaveService } from './save/SaveService';
import { TUTORIAL_LAST } from './tutorial';

/** На уровнях обучения (1–10) подсказка бесплатна и без лимита. */
export const hintsFree = (levelId: number) => levelId <= TUTORIAL_LAST;

const today = () => localDay(new Date());

/** Сколько подсказок можно взять сейчас (бесплатные на сегодня и запас). */
export const hintsLeft = () => hintsAvailable(SaveService.load().economy, today());

/** Бесплатных на сегодня и в запасе — для окна «Инструменты». */
export function hintsInfo(): { free: number; bank: number } {
  const e = SaveService.load().economy;
  return { free: freeHintsLeft(e, today()), bank: e.hints.bank };
}

/** Потратить подсказку (сначала бесплатную на сегодня); нет ни одной — null. */
export function spendHint(): 'free' | 'bank' | null {
  const r = useHint(SaveService.load().economy, today());
  if (!r) return null;
  SaveService.update((d) => {
    d.economy = r.e;
  });
  return r.from;
}

/** Купить подсказку в запас за монеты (событие hint_bought); не хватает монет — false. */
export function buyHintNow(): boolean {
  const r = buyHint(SaveService.load().economy);
  if (!r) return false;
  SaveService.update((d) => {
    d.economy = r;
    d.log.push({ t: new Date().toISOString(), ev: 'hint_bought', price: HINT_PRICE, currency: 'coins' });
  });
  return true;
}
