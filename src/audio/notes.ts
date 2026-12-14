// Ноты звуков игры — чистые функции (тест tests/audioEngine.test.ts): пентатоника в тональности «гаражного
// радио» текущего настроения, в пределах одной октавы; серия слияний не уходит в писк — ноты идут по кругу
// (вверх и обратно вниз), а не растут без конца. Перенесено из Glowtrail (src/audio/notes.ts).

import type { Mood } from './music';

export const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/**
 * Пентатоника каждого настроения в октаве ~262–587 Гц (MIDI). Гараж (фа мажор) — до–ре–фа–соль–ля–до,
 * Свалка (ми минор, пыльный блюз) — ре–ми–соль–ля–си–ре, Завод (ля минор) — до–ре–ми–соль–ля–до.
 */
export const SFX_SCALES: Record<Mood, number[]> = {
  garage: [60, 62, 65, 67, 69, 72],
  scrapyard: [62, 64, 67, 69, 71, 74],
  factory: [60, 62, 64, 67, 69, 72],
};

/** Короткое арпеджио победы (MIDI) — аккорд тоники настроения. */
export const WIN_CHORDS: Record<Mood, number[]> = {
  garage: [53, 57, 60, 64, 65], // Fmaj7
  scrapyard: [52, 55, 59, 62, 64], // Em7
  factory: [57, 60, 64, 67, 69], // Am7
};

/** Индекс «туда-обратно»: 0 1 2 … n−1 n−2 … 1 0 1 … — по кругу без скачка с верха вниз. */
export function pingPong(i: number, n: number): number {
  if (n <= 1) return 0;
  const period = 2 * (n - 1);
  const k = ((Math.floor(i) % period) + period) % period;
  return k < n ? k : period - k;
}

/** i-я нота круга (Гц); octave — на сколько октав выше базовой. */
export function scaleNote(mood: Mood, i: number, octave = 0): number {
  const scale = SFX_SCALES[mood];
  return midi(scale[pingPong(i, scale.length)] + 12 * octave);
}

/** Разброс высоты ±2 % (rand — 0…1): одинаковые звуки подряд не звенят одной частотой. */
export const jitter = (rand: number) => 1 + (rand * 2 - 1) * 0.02;

/** i-я ступень пентатоники вверх без возврата (через октаву — дальше по кругу выше): для арпеджио слияния. */
export function scaleUp(mood: Mood, i: number): number {
  const scale = SFX_SCALES[mood];
  const n = scale.length;
  const k = Math.max(0, Math.floor(i));
  return midi(scale[k % n] + 12 * Math.floor(k / n));
}
