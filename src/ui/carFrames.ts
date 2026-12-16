// Реставрация машины мечты по кадрам (этап 10В.2): у каждой машины 8 картинок cars/<вид>_stage_1..8, этап N
// показывает кадр N. Чистые функции — их гоняет tests/carFrames.test.ts.

export type CarKind = 'sedan' | 'pickup' | 'racer';
export const CAR_FRAMES = 8;

/** Картинка кадра этапа. */
export const carStageArt = (kind: CarKind, frame: number) => `cars/${kind}_stage_${frame}`;
/** Старые картинки «развалина → собранная» (у болида развалина — голая рама). */
export const carWreckArt = (kind: CarKind) => (kind === 'racer' ? 'cars/racer_frame' : `cars/${kind}_wreck`);
export const carRestoredArt = (kind: CarKind) => `cars/${kind}_restored`;

/** Кадр собранного числа этапов: 0 (ничего не собрано) — первый кадр в тени, N — кадр N. */
export const frameOf = (stage: number) => Math.min(CAR_FRAMES, Math.max(1, Math.round(stage)));

/**
 * Какая картинка рисует кадр: свой кадр этапа, если он есть; иначе (седан, пока его кадров нет) — развалина на
 * кадрах 1–4 и собранная на 5–8; нет и их — null (машина рисуется кодом).
 */
export function carFrameArt(kind: CarKind, frame: number, has: (name: string) => boolean): string | null {
  const own = carStageArt(kind, frame);
  if (has(own)) return own;
  const old = frame <= CAR_FRAMES / 2 ? carWreckArt(kind) : carRestoredArt(kind);
  return has(old) ? old : null;
}

/** Все 8 кадров машины нарисованы картинками (своими или запасными). */
export const carHasArt = (kind: CarKind, has: (name: string) => boolean) =>
  Array.from({ length: CAR_FRAMES }, (_, i) => carFrameArt(kind, i + 1, has)).every((n) => n !== null);

/** Ключ i18n названия этапа i (0…7): как в настоящей реставрации, у болида — свои. */
export const carStageKey = (kind: CarKind, i: number) => (kind === 'racer' ? `car_racer_stage_${i}` : `car_stage_${i}`);

/** Анимация работы на этапе i (0…7): сварка — искры, покраска — облако краски, остальное — пыль и ключ. */
export function stageWork(kind: CarKind, i: number): 'weld' | 'paint' | 'dust' {
  if (i === 4) return 'paint';
  if (kind === 'racer' ? i === 0 : i === 2) return 'weld';
  return 'dust';
}
