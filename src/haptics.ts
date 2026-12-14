// Вибрация (этап 10А.2, по образцу Glowtrail): лёгкая на перенос и слияние, короткая на ошибку, радостная на
// победу. В приложении — @capacitor/haptics, в браузере — navigator.vibrate (Android). Выключатель — в окне
// «Звук и музыка» профиля (настройка устройства, в облако не уходит).

import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isNative } from './platform';
import { SaveService } from './save/SaveService';

export const isVibrationOn = (): boolean => SaveService.load().progress.vibration;

export function setVibration(on: boolean) {
  SaveService.update((d) => void (d.progress.vibration = on));
  if (on) haptics.tap();
}

function webVibrate(pattern: number | number[]) {
  // До первого касания браузер блокирует вибрацию и пишет ошибку в консоль.
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (ua && !ua.hasBeenActive) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* вибрации нет */
  }
}

export type HapticKind = 'tap' | 'place' | 'merge' | 'error' | 'win';
/** Шаблоны для браузера, мс (вибрация, пауза, …). */
export const WEB_PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 6,
  place: 10,
  merge: [14, 40, 10],
  error: [12, 50, 12],
  win: [20, 60, 20, 60, 40],
};

function play(kind: HapticKind) {
  if (!isVibrationOn()) return;
  if (!isNative()) {
    if (typeof navigator !== 'undefined') webVibrate(WEB_PATTERNS[kind]);
    return;
  }
  // Сбой нативного вызова игре не мешает.
  const safe = (p: Promise<unknown>) => void p.catch(() => undefined);
  switch (kind) {
    case 'tap':
    case 'place':
      return safe(Haptics.impact({ style: ImpactStyle.Light }));
    case 'merge':
      return safe(Haptics.impact({ style: ImpactStyle.Medium }));
    case 'error':
      return safe(Haptics.notification({ type: NotificationType.Error }));
    case 'win':
      // «Радостная»: успех и два лёгких отзвука.
      safe(Haptics.notification({ type: NotificationType.Success }));
      setTimeout(() => safe(Haptics.impact({ style: ImpactStyle.Light })), 260);
      setTimeout(() => safe(Haptics.impact({ style: ImpactStyle.Medium })), 420);
      return;
  }
}

export const haptics = {
  tap: () => play('tap'),
  /** Группа легла на полку. */
  place: () => play('place'),
  /** Четыре детали слились. */
  merge: () => play('merge'),
  /** Ход нельзя (полка трясётся). */
  error: () => play('error'),
  win: () => play('win'),
};
