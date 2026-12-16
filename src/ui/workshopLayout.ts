// Раскладка района мастерской без Phaser (этап 6): где стоят 10 построек, их бирки, 4 подъездные дороги,
// 24 слота украшений и машина мечты. Координаты — в единицах карты района MAP_W × MAP_H; сцена масштабирует карту
// под свободную высоту экрана. Тест (tests/workshopLayout.test.ts) следит, чтобы ничто ни на что не наезжало.
//
// Двор в три ряда: у задней кирпичной стены — 3 постройки, посередине — 4, спереди — 3; между рядами — два
// проезда (дороги 0 и 1), внизу улица: левый и правый въезды (дороги 2 и 3), между ними — место машины мечты.

import { pads as artPads } from 'virtual:art-manifest';
import type { DistrictId } from '../core/workshopData';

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
export const badgeRect = (s: Spot, b: { w: number; h: number } = { w: BADGE_W, h: BADGE_H }): Rect => ({ x0: s.x - b.w / 2, x1: s.x + b.w / 2, y0: s.base + 6, y1: s.base + 6 + b.h });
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
  /** Плашка под постройкой (у двора в коде — BADGE_W × BADGE_H, шрифт 30). */
  badge?: { w: number; h: number; font: number };
  slots: readonly { x: number; base: number }[];
  signs: readonly { x: number; y: number }[];
  lamps: readonly (readonly { x: number; y: number }[])[];
}

export const CODE_YARD: YardLayout = { h: MAP_H, spots: SPOTS, roads: ROADS, carPad: CAR_PAD, car: CAR_BOX, carBadge: CAR_BADGE, slots: SLOTS, signs: ROAD_SIGNS, lamps: ROAD_LAMPS };

/**
 * Двор района картинкой (10В.3): workshop/<район>/yard целиком (864 × 1536 у «Гаража»), растянут на ширину карты.
 * Площадки — из workshop/<район>/pads.json (центры в долях ширины и высоты картинки, по порядку восстановления),
 * там же место машины мечты на подъезде внизу двора. Дороги, слоты украшений, таблички и фонари «Гаража» подобраны
 * скриптом на свободные места (тест tests/workshopLayout.test.ts).
 */
export const YARD_SRC = { w: 864, h: 1536 };
export const YARD_K = MAP_W / YARD_SRC.w;
/** Площадки «Гаража», если pads.json нет (те же числа, что в нём). */
const GARAGE_PADS = {
  pads: [
    [0.537, 0.8509], [0.7755, 0.7279], [0.3067, 0.6999], [0.8125, 0.5625], [0.1875, 0.5202],
    [0.5185, 0.429], [0.7002, 0.3021], [0.1817, 0.3307], [0.7315, 0.151], [0.2755, 0.1725],
  ] as [number, number][],
  car: [0.83, 0.885] as [number, number],
};
export type YardPads = typeof GARAGE_PADS;
/** Постройка стоит на площадке: низ рисунка — чуть ниже середины площадки. */
const PAD_DY = 45;
/** Постройка на дворе картинкой: 220 × 1,3 = 286 единиц — на экране 375 pt это ~99 pt (не меньше 96). */
export const ART_SPOT_SCALE = 1.3;
/** Плашка цены и ступени под постройкой на дворе картинкой: шрифт 42 — ~14,6 pt на экране 375 pt. */
export const ART_BADGE = { w: 210, h: 62, font: 42 };
/** Дороги, слоты украшений и фонари двора картинкой — подобраны скриптом на свободные места площадок района. */
export interface YardExtras {
  roads: readonly Rect[];
  slots: readonly (readonly [number, number])[];
  lamps: readonly (readonly { x: number; y: number }[])[];
}
const GARAGE_EXTRAS: YardExtras = {
  roads: [
    { x0: 360, y0: 460, x1: 600, y1: 510 },
    { x0: 420, y0: 960, x1: 660, y1: 1010 },
    { x0: 30, y0: 1460, x1: 270, y1: 1510 },
    { x0: 420, y0: 1760, x1: 660, y1: 1810 },
  ],
  slots: [
    [30, 90], [1050, 1920], [1050, 720], [30, 1320], [360, 1920], [370, 680], [970, 90], [660, 1250],
    [500, 210], [1050, 1470], [30, 910], [30, 1710], [400, 1540], [700, 1830], [380, 1030], [120, 420],
    [740, 860], [930, 420], [580, 460], [1020, 1210], [280, 90], [130, 1920], [260, 1720], [60, 1120],
  ],
  lamps: [[{ x: 480, y: 462 }], [], [{ x: 60, y: 1462 }, { x: 150, y: 1462 }], [{ x: 450, y: 1762 }]],
};

export function artYard(p: YardPads = GARAGE_PADS, extras: YardExtras = GARAGE_EXTRAS): YardLayout {
  const h = Math.round(YARD_SRC.h * YARD_K);
  const car = { x: Math.round(p.car[0] * MAP_W), base: Math.round(p.car[1] * h), w: 300, h: 150 };
  return {
    h,
    spots: p.pads.map(([fx, fy]) => ({ x: Math.round(fx * MAP_W), base: Math.round(fy * h) + PAD_DY, scale: ART_SPOT_SCALE })),
    badge: ART_BADGE,
    roads: extras.roads,
    carPad: { x0: car.x - car.w / 2, y0: car.base - 20, x1: car.x + car.w / 2, y1: car.base },
    car,
    carBadge: { x: car.x + car.w / 2 - 10, y: car.base - car.h - 34, r: 30 },
    slots: extras.slots.map(([x, base]) => ({ x, base })),
    signs: extras.roads.map((r) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 })),
    lamps: extras.lamps,
  };
}

/** Двор «Гаража» картинкой — площадки из pads.json (плагин картинок), иначе — запасные числа. */
export const ART_YARD: YardLayout = artYard((artPads.garage as YardPads | undefined) ?? GARAGE_PADS);

// «Свалка» и «Завод» (10В.0): на картинках по 9 площадок, десятая — на свободной земле в глубине двора (pads.json).
// Дороги, слоты и фонари — scripts/yard-extras.ts (те же правила, что в тесте; рельсы и стену цеха обходит).
const SCRAPYARD_EXTRAS: YardExtras = {
  roads: [
    { x0: 720, y0: 400, x1: 960, y1: 450 },
    { x0: 450, y0: 730, x1: 690, y1: 780 },
    { x0: 420, y0: 1120, x1: 660, y1: 1170 },
    { x0: 560, y0: 1520, x1: 800, y1: 1570 },
  ],
  slots: [
    [180, 970], [500, 1870], [640, 700], [490, 720], [920, 1020], [620, 1500], [70, 300], [60, 1850], [740, 520], [290, 1820], [60, 1410], [30, 1060],
    [1050, 1470], [840, 1900], [680, 1810], [1000, 1720], [1050, 330], [680, 1280], [160, 1550], [130, 1700], [370, 970], [960, 450], [440, 1280], [850, 1510],
  ],
  lamps: [[{ x: 920, y: 402 }], [], [], [{ x: 760, y: 1522 }]],
};
const FACTORY_EXTRAS: YardExtras = {
  roads: [
    { x0: 420, y0: 350, x1: 660, y1: 400 },
    { x0: 120, y0: 1160, x1: 360, y1: 1210 },
    { x0: 430, y0: 1360, x1: 670, y1: 1410 },
    { x0: 730, y0: 1570, x1: 970, y1: 1620 },
  ],
  slots: [
    [860, 1900], [370, 1380], [690, 1140], [830, 1710], [1040, 1420], [1030, 1900], [400, 580], [470, 340], [40, 350], [690, 1310], [1050, 800], [1030, 1630],
    [690, 990], [650, 340], [690, 840], [610, 1500], [1050, 1200], [210, 1320], [680, 1760], [370, 1020], [70, 500], [1050, 960], [730, 1590], [450, 1510],
  ],
  lamps: [[], [{ x: 320, y: 1162 }], [{ x: 630, y: 1362 }], []],
};
const EXTRAS: Record<DistrictId, YardExtras> = { garage: GARAGE_EXTRAS, scrapyard: SCRAPYARD_EXTRAS, factory: FACTORY_EXTRAS };

/** Двор района картинкой: «Гараж» — всегда (запасные числа), остальные — только если pads.json лежит рядом с двором. */
export function artYardOf(d: DistrictId): YardLayout | null {
  if (d === 'garage') return ART_YARD;
  const p = artPads[d] as YardPads | undefined;
  return p ? (ART_YARDS[d] ??= artYard(p, EXTRAS[d])) : null;
}
const ART_YARDS: Partial<Record<DistrictId, YardLayout>> = {};
