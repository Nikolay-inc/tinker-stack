// Аватар игрока — енот-механик в комбинезоне своего цвета (этап 9.1, по образцу avatars.ts Glowtrail).
// Рисуется в коде (src/ui/raccoon.ts). Первые четыре доступны сразу, остальные открываются за звёзды.

export interface Avatar {
  id: number;
  /** Цвет комбинезона. */
  suit: string;
  /** Цвет кепки. */
  cap: string;
  /** Комбинезон хромированный: блики поверх цвета (редкий енот). */
  chrome?: boolean;
  /** Сколько звёзд нужно, чтобы открыть (0 — сразу; -1 — не за звёзды: календарь или магазин). */
  stars: number;
}

export const AVATARS: readonly Avatar[] = [
  { id: 0, suit: '#2f6fb5', cap: '#c0392b', stars: 0 },
  { id: 1, suit: '#e07b2a', cap: '#2f3a44', stars: 0 },
  { id: 2, suit: '#3d8b4f', cap: '#e8b923', stars: 0 },
  { id: 3, suit: '#b83a32', cap: '#f2f2f2', stars: 0 },
  { id: 4, suit: '#6a4fb0', cap: '#ffb347', stars: 45 },
  { id: 5, suit: '#d9a826', cap: '#2b2340', stars: 120 },
  // «Хром» — редкий енот 7-го дня календаря (этап 9.2).
  { id: 6, suit: '#b8c4cf', cap: '#e8513c', stars: -1, chrome: true },
  // Одежда енота из магазина (этап 11.2, src/core/skins.ts): сварщик, гонщик, ночная смена, золотой.
  { id: 7, suit: '#6b7a3c', cap: '#ff8a3d', stars: -1 },
  { id: 8, suit: '#23272e', cap: '#e8513c', stars: -1 },
  { id: 9, suit: '#1d2a5a', cap: '#5affc8', stars: -1 },
  { id: 10, suit: '#d8a93a', cap: '#2b2340', stars: -1, chrome: true },
];

export function avatarById(id: number): Avatar {
  return AVATARS[id] ?? AVATARS[0];
}

/** Открыт ли енот: за звёзды или получен (owned — редкие из календаря, economy.skins). */
export function isAvatarUnlocked(id: number, totalStars: number, owned: readonly number[] = []): boolean {
  const a = avatarById(id);
  return owned.includes(a.id) || (a.stars >= 0 && totalStars >= a.stars);
}
