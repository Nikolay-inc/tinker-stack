// Раскладка трассы (карта уровней на вкладке «Трасса») — чистая функция без Phaser, с тестом
// (tests/map.test.ts). По образцу mapLayout из Glowtrail: кружки снизу вверх, дорога плавно петляет,
// между мирами — промежуток под ворота.

import { W } from './theme';

/** Шаг между уровнями по высоте и размах петель дороги. */
export const STEP = 260;
export const SWAY = 250;
export const MARGIN_TOP = 460;
export const MARGIN_BOTTOM = 420;
/** Промежуток между мирами — там ворота с замком. */
export const GAP = 700;

export interface MapLayout {
  /** Высота всей карты (y растёт вниз; первый уровень — внизу). */
  height: number;
  pos: { x: number; y: number }[];
  /** Середина промежутка перед первым уровнем каждого следующего мира (где стоят ворота). */
  gates: number[];
}

/**
 * Где на карте кружок уровня i (0 — внизу). breaks — индексы первых уровней следующих миров: перед ними
 * промежуток GAP под ворота. Одна и та же раскладка при каждом открытии.
 */
export function mapLayout(count: number, breaks: number[] = []): MapLayout {
  const inside = breaks.filter((b) => b > 0 && b < count);
  const height = MARGIN_TOP + MARGIN_BOTTOM + (count - 1) * STEP + inside.length * GAP;
  const yOf = (i: number) => height - MARGIN_BOTTOM - i * STEP - inside.filter((b) => b <= i).length * GAP;
  const pos = Array.from({ length: count }, (_, i) => ({
    x: W / 2 + Math.sin(i * 0.78 + 0.4) * SWAY * (0.72 + 0.28 * Math.sin(i * 0.29)),
    y: yOf(i),
  }));
  const gates = inside.map((b) => yOf(b) + (STEP + GAP) / 2);
  return { height, pos, gates };
}

/** Состояние кружка на трассе: нет уровня, закрыт, открыт, пройден (звёзды), пропущен. */
export type NodeState = 'soon' | 'locked' | 'open' | 'passed' | 'skipped';

export interface MapProgress {
  unlocked: number;
  stars: Record<number, number>;
  skipped: Record<number, boolean>;
}

export function nodeState(num: number, hasLevel: boolean, p: MapProgress): NodeState {
  if (!hasLevel) return 'soon';
  if ((p.stars[num] ?? 0) > 0) return 'passed';
  if (p.skipped[num]) return 'skipped';
  return num <= p.unlocked ? 'open' : 'locked';
}

/**
 * Текущий уровень (на нём машинка, на него ведёт «Играть»): первый открытый, ещё не пройденный и не пропущенный;
 * если таких нет — последний открытый. levels — номера готовых уровней по порядку.
 */
export function currentLevel(levels: number[], p: MapProgress): number {
  const open = levels.filter((n) => n <= p.unlocked);
  return open.find((n) => !(p.stars[n] > 0) && !p.skipped[n]) ?? open[open.length - 1] ?? levels[0];
}
