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
export const carBadgeRect = (b = CAR_BADGE): Rect => ({ x0: b.x - b.r, x1: b.x + b.r, y0: b.y - b.r, y1: b.y + b.r });
export const carRect = (c = CAR_BOX): Rect => ({ x0: c.x - c.w / 2, x1: c.x + c.w / 2, y0: c.base - c.h, y1: c.base });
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
export const mapScale = (availH: number, mapH = MAP_H) => Math.max(0.5, Math.min(1, availH / mapH));

// ---------------------------------------------------------------------------
// Двор целиком (этап 10Б.5): постройки, дороги, слоты, машина. В графике в коде — двор выше (CODE_YARD);
// двор «Гаража» картинкой — свой (ART_YARD): постройки на нарисованных площадках.

export interface YardLayout {
  /** Высота карты (ширина всегда MAP_W). */
  h: number;
  spots: readonly Spot[];
  roads: readonly Rect[];
  /** Площадка под машиной (у двора картинкой не рисуется). */
  carPad: Rect;
  car: { x: number; base: number; w: number; h: number };
  carBadge: { x: number; y: number; r: number };
  slots: readonly { x: number; base: number }[];
  signs: readonly { x: number; y: number }[];
  lamps: readonly (readonly { x: number; y: number }[])[];
}

export const CODE_YARD: YardLayout = { h: MAP_H, spots: SPOTS, roads: ROADS, carPad: CAR_PAD, car: CAR_BOX, carBadge: CAR_BADGE, slots: SLOTS, signs: ROAD_SIGNS, lamps: ROAD_LAMPS };

/**
 * Картинка двора workshop/garage/yard (864 × 1536): растянута на ширину карты (× 1,25), сверху срезано YARD_TOP
 * пикселей (кроны над стеной), снизу — всё ниже YARD_BOTTOM. Координаты площадок сняты с картинки вручную.
 */
export const YARD_SRC = { w: 864, h: 1536 };
export const YARD_K = MAP_W / YARD_SRC.w;
export const YARD_TOP = 80;
export const YARD_BOTTOM = 1480;
/** Центры 10 площадок на картинке (пиксели), по порядку восстановления: первые — ближе к игроку (снизу). */
export const YARD_PADS: readonly (readonly [number, number])[] = [
  [464, 1307],
  [670, 1118],
  [265, 1075],
  [702, 864],
  [162, 799],
  [448, 659],
  [605, 464],
  [157, 508],
  [632, 232],
  [238, 265],
];
/** Постройка стоит на площадке: низ рисунка — чуть ниже середины площадки. */
const PAD_DY = 45;
const ART_SPOT_SCALE = 1.1;
const yardY = (py: number) => Math.round((py - YARD_TOP) * YARD_K);
const ART_CAR = { x: 540, base: 1055, w: 300, h: 114 };
const ART_ROADS: readonly Rect[] = [
  { x0: 330, y0: 400, x1: 570, y1: 450 },
  { x0: 840, y0: 680, x1: MAP_W, y1: 730 },
  { x0: 340, y0: 840, x1: 580, y1: 890 },
  { x0: 30, y0: 1460, x1: 270, y1: 1510 },
];

/** Свободные места подобраны скриптом (дальние точки среди мест, не задевающих постройки, бирки, машину, дороги). */
export const ART_YARD: YardLayout = {
  h: Math.round((YARD_BOTTOM - YARD_TOP) * YARD_K),
  spots: YARD_PADS.map(([x, y]) => ({ x: Math.round(x * YARD_K), base: yardY(y) + PAD_DY, scale: ART_SPOT_SCALE })),
  roads: ART_ROADS,
  carPad: { x0: ART_CAR.x - ART_CAR.w / 2, y0: ART_CAR.base - 20, x1: ART_CAR.x + ART_CAR.w / 2, y1: ART_CAR.base },
  car: ART_CAR,
  carBadge: { x: ART_CAR.x - ART_CAR.w / 2 - 35, y: ART_CAR.base - 68, r: 26 },
  slots: [
    [140, 90], [500, 90], [1050, 90], [630, 280], [1050, 310], [30, 330], [410, 390], [920, 500],
    [40, 610], [720, 680], [400, 750], [30, 890], [1050, 920], [690, 930], [490, 1140], [120, 1220],
    [1050, 1250], [680, 1340], [350, 1440], [960, 1500], [30, 1560], [710, 1660], [370, 1750], [1050, 1750],
  ].map(([x, base]) => ({ x, base })),
  signs: ART_ROADS.map((r) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 })),
  lamps: [
    [{ x: 360, y: 402 }, { x: 540, y: 402 }],
    [{ x: 870, y: 682 }, { x: 1050, y: 682 }],
    [{ x: 370, y: 842 }],
    [{ x: 60, y: 1462 }, { x: 240, y: 1462 }],
  ],
};
