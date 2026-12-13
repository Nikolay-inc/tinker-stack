// Аватар игрока — енот-механик в комбинезоне своего цвета (этап 9.1, по образцу avatars.ts Glowtrail).
// Рисуется в коде (src/ui/raccoon.ts). Первые четыре доступны сразу, остальные открываются за звёзды.

export interface Avatar {
  id: number;
  /** Цвет комбинезона. */
  suit: string;
  /** Цвет кепки. */
  cap: string;
  /** Сколько звёзд нужно, чтобы открыть (0 — сразу). */
  stars: number;
}

export const AVATARS: readonly Avatar[] = [
  { id: 0, suit: '#2f6fb5', cap: '#c0392b', stars: 0 },
  { id: 1, suit: '#e07b2a', cap: '#2f3a44', stars: 0 },
  { id: 2, suit: '#3d8b4f', cap: '#e8b923', stars: 0 },
  { id: 3, suit: '#b83a32', cap: '#f2f2f2', stars: 0 },
  { id: 4, suit: '#6a4fb0', cap: '#ffb347', stars: 45 },
  { id: 5, suit: '#d9a826', cap: '#2b2340', stars: 120 },
];

export function avatarById(id: number): Avatar {
  return AVATARS[id] ?? AVATARS[0];
}

export function isAvatarUnlocked(id: number, totalStars: number): boolean {
  return totalStars >= avatarById(id).stars;
}
