// Раскладка района мастерской без Phaser (этап 6): где стоят 10 построек, их бирки, 4 подъездные дороги,
// 24 слота украшений и машина мечты. Координаты — в единицах карты района MAP_W × MAP_H; сцена масштабирует карту
// под свободную высоту экрана. Тест (tests/workshopLayout.test.ts) следит, чтобы ничто ни на что не наезжало.
//
// Двор в три ряда: у задней кирпичной стены — 3 постройки, посередине — 4, спереди — 3; между рядами — два
// проезда (дороги 0 и 1), внизу улица: левый и правый въезды (дороги 2 и 3), между ними — место машины мечты.

export const MAP_W = 1080;
export const MAP_H = 1150;
/** Размер рисунка постройки (масштаб 1). */
export const ART_W = 220;
export const ART_H = 200;
/** Бирка под постройкой: цена, замок или ступени. */
export const BADGE_W = 150;
export const BADGE_H = 44;
/** Украшение в слоте (масштаб 1). */
export const DECOR_W = 60;
export const DECOR_H = 76;
/** Машина мечты на улице. */
export const CAR_BOX = { x: 540, base: 1118, w: 300, h: 114 };

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Spot {
  x: number;
  /** Где постройка стоит (низ рисунка). */
  base: number;
  scale: number;
}

const BACK = 270;
const MIDDLE = 610;
const FRONT = 950;

/** Места построек по порядку восстановления: первые — спереди, ближе к игроку. */
export const SPOTS: readonly Spot[] = [
  { x: 180, base: FRONT, scale: 1 },
  { x: 540, base: FRONT, scale: 1 },
  { x: 900, base: FRONT, scale: 1 },
  { x: 135, base: MIDDLE, scale: 0.92 },
  { x: 405, base: MIDDLE, scale: 0.92 },
  { x: 675, base: MIDDLE, scale: 0.92 },
  { x: 945, base: MIDDLE, scale: 0.92 },
  { x: 180, base: BACK, scale: 0.92 },
  { x: 540, base: BACK, scale: 0.92 },
  { x: 900, base: BACK, scale: 0.92 },
];

/** Подъездные дороги: два проезда между рядами и два въезда с улицы. */
export const ROADS: readonly Rect[] = [
  { x0: 0, y0: 335, x1: MAP_W, y1: 385 },
  { x0: 0, y0: 675, x1: MAP_W, y1: 725 },
  { x0: 0, y0: 1040, x1: 380, y1: 1120 },
  { x0: 700, y0: 1040, x1: MAP_W, y1: 1120 },
];
/** Площадка машины мечты между въездами. */
export const CAR_PAD: Rect = { x0: 380, y0: 1040, x1: 700, y1: 1120 };

/** 24 слота украшений (x, низ): у построек, по краям проездов и улицы — не на постройках, бирках и машине. */
export const SLOTS: readonly { x: number; base: number }[] = [
  ...[40, 360, 720, 1040].map((x) => ({ x, base: BACK })),
  ...[40, 360, 720, 1040].map((x) => ({ x, base: 383 })),
  ...[270, 540, 810].map((x) => ({ x, base: MIDDLE })),
  ...[30, 270, 540, 810, 1050].map((x) => ({ x, base: 723 })),
  ...[40, 360, 720, 1040].map((x) => ({ x, base: FRONT })),
  ...[40, 240, 840, 1040].map((x) => ({ x, base: 1148 })),
];

export const artRect = (s: Spot): Rect => ({ x0: s.x - (ART_W * s.scale) / 2, x1: s.x + (ART_W * s.scale) / 2, y0: s.base - ART_H * s.scale, y1: s.base });
export const badgeRect = (s: Spot): Rect => ({ x0: s.x - BADGE_W / 2, x1: s.x + BADGE_W / 2, y0: s.base + 6, y1: s.base + 6 + BADGE_H });
export const slotRect = (p: { x: number; base: number }): Rect => ({ x0: p.x - DECOR_W / 2, x1: p.x + DECOR_W / 2, y0: p.base - DECOR_H, y1: p.base });
/** Значок «можно собрать» машины — круг справа от неё, на въезде. */
export const CAR_BADGE = { x: CAR_BOX.x + CAR_BOX.w / 2 + 35, y: CAR_BOX.base - 68, r: 26 };
export const carBadgeRect = (): Rect => ({ x0: CAR_BADGE.x - CAR_BADGE.r, x1: CAR_BADGE.x + CAR_BADGE.r, y0: CAR_BADGE.y - CAR_BADGE.r, y1: CAR_BADGE.y + CAR_BADGE.r });
export const carRect = (): Rect => ({ x0: CAR_BOX.x - CAR_BOX.w / 2, x1: CAR_BOX.x + CAR_BOX.w / 2, y0: CAR_BOX.base - CAR_BOX.h, y1: CAR_BOX.base });
/** Табличка дороги в режиме «Украсить» (центр): на свободном месте дороги, между слотами. */
export const ROAD_SIGNS: readonly { x: number; y: number }[] = [
  { x: 540, y: 360 },
  { x: 405, y: 700 },
  { x: 140, y: 1080 },
  { x: 940, y: 1080 },
];
export const SIGN_W = 140;
export const SIGN_H = 60;
export const signRect = (p: { x: number; y: number }): Rect => ({ x0: p.x - SIGN_W / 2, x1: p.x + SIGN_W / 2, y0: p.y - SIGN_H / 2, y1: p.y + SIGN_H / 2 });

/** Фонари дороги с разметкой (ступень 3): низ столбика на верхнем краю дороги, столбик уходит во двор. */
export const ROAD_LAMPS: readonly (readonly { x: number; y: number }[])[] = [
  [{ x: 290, y: 337 }, { x: 790, y: 337 }],
  [{ x: 225, y: 677 }, { x: 855, y: 677 }],
  [{ x: 320, y: 1042 }],
  [{ x: 795, y: 1042 }],
];
export const LAMP_W = 18;
export const LAMP_H = 58;
export const lampRect = (p: { x: number; y: number }): Rect => ({ x0: p.x - LAMP_W / 2, x1: p.x + LAMP_W / 2, y0: p.y - LAMP_H, y1: p.y });

/** Пересекаются ли прямоугольники (касание краями — нет). */
export const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Масштаб карты района под свободную высоту (на низких экранах — мельче, на высоких — не больше 1). */
export const mapScale = (availH: number) => Math.max(0.5, Math.min(1, availH / MAP_H));
