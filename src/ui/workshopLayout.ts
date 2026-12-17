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
  /** Двор картинкой: высота картинки (ниже — «витрина» машины) и подъезды ломаными (roads — их рамки). */
  img?: number;
  paths?: readonly (readonly Pt[])[];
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
/** Точка на карте (x, y). */
export type Pt = readonly [number, number];
/** Ширина подъезда на дворе картинкой. */
export const PATH_W = 76;
/** «Витрина» под картинкой двора: асфальтовая площадка, на ней по центру — машина мечты. */
export const APRON_H = 520;
/** Площадка постройки на картинке двора (бетон или шины вокруг) — рамка ромба площадки. */
export const footRect = (s: Spot): Rect => ({ x0: s.x - 160, x1: s.x + 160, y0: s.base - 160, y1: s.base + 70 });
/**
 * Насколько точка внутри ромба площадки (вид сверху под углом: полуширина 160, полувысота 115, центр — на 45 выше
 * низа постройки) с запасом m по краю: < 1 — на площадке.
 */
export const onPad = (s: Spot, x: number, y: number, m = 0) => Math.abs(x - s.x) / (160 + m) + Math.abs(y - (s.base - 45)) / (115 + m * 0.72);

/** Длина ломаной. */
export const pathLen = (p: readonly Pt[]) => p.reduce((sum, q, i) => (i ? sum + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
/** Точка на расстоянии d от начала ломаной и нормаль к ней (влево по ходу). */
export function pathPoint(p: readonly Pt[], d: number) {
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= len || i === p.length - 1) {
      const t = len ? Math.min(1, Math.max(0, d / len)) : 0;
      const tx = len ? (b[0] - a[0]) / len : 1;
      const ty = len ? (b[1] - a[1]) / len : 0;
      return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, nx: ty, ny: -tx };
    }
    d -= len;
  }
  return { x: p[0][0], y: p[0][1], nx: 0, ny: -1 };
}
/**
 * Табличка подъезда в режиме «Украсить» — на подъезде как можно ближе к середине, но не на площадках и не под
 * бирками построек (spots, badge); не нашлось — у начала подъезда.
 */
export const signAt = (p: readonly Pt[], spots: readonly Spot[] = [], badge?: { w: number; h: number }) => {
  const len = pathLen(p);
  const free = (x: number, y: number) =>
    spots.every((s) => onPad(s, x, y, 10) >= 1 && (!badge || !overlap(signRect({ x, y }), badgeRect(s, badge))));
  for (let k = 0; k <= len / 2; k += 8) {
    for (const d of [len / 2 - k, len / 2 + k]) {
      const q = pathPoint(p, d);
      if (free(q.x, q.y)) return { x: Math.round(q.x), y: Math.round(q.y) };
    }
  }
  return { x: p[0][0], y: p[0][1] };
};
/** Задевает ли полоса подъезда (ширина PATH_W) прямоугольник с запасом pad; skip — не считать отрезок у начала/конца. */
export function pathHits(p: readonly Pt[], r: Rect, pad = 0, skip?: (q: { x: number; y: number }) => boolean): boolean {
  const len = pathLen(p);
  const m = PATH_W / 2 + pad;
  for (let d = 0; d <= len; d += 8) {
    const q = pathPoint(p, d);
    if (skip?.(q)) continue;
    const dx = Math.max(r.x0 - q.x, 0, q.x - r.x1);
    const dy = Math.max(r.y0 - q.y, 0, q.y - r.y1);
    if (Math.hypot(dx, dy) < m) return true;
  }
  return false;
}
/** Рамка подъезда (для старого кода, которому нужен прямоугольник дороги). */
const pathBox = (p: readonly Pt[]): Rect => {
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  const h = PATH_W / 2;
  return { x0: Math.min(...xs) - h, x1: Math.max(...xs) + h, y0: Math.min(...ys) - h, y1: Math.max(...ys) + h };
};

/**
 * Подъезды, слоты украшений и фонари двора картинкой — подобраны скриптом scripts/yard-extras.ts: подъезд идёт от
 * главной дороги картинки к площадке постройки, в обход площадок и бирок других построек.
 */
export interface YardExtras {
  paths: readonly (readonly Pt[])[];
  slots: readonly (readonly [number, number])[];
  lamps: readonly (readonly { x: number; y: number }[])[];
}
const GARAGE_EXTRAS: YardExtras = {
  paths: [[[1040, 740], [801, 739], [710, 733], [654, 721], [616, 705], [587, 686], [542, 671], [513, 664], [427, 654], [200, 640]], [[1040, 820], [560, 820]], [[1040, 840], [1023, 828], [999, 823], [844, 819], [772, 808], [738, 794], [678, 744], [624, 718], [586, 686], [566, 674], [538, 666], [502, 661], [459, 660], [404, 664], [379, 669], [363, 678], [339, 709], [279, 825], [264, 867], [259, 901], [251, 924], [238, 942], [200, 980]], [[860, 1680], [742, 1565], [676, 1513], [644, 1492], [555, 1443], [340, 1340]]],
  slots: [[640, 1060], [950, 2230], [550, 1200], [120, 390], [160, 1570], [380, 1630], [380, 2390], [410, 1040], [180, 2010], [1010, 1960], [100, 1280], [100, 2280], [640, 1400], [1040, 2370], [1020, 1810], [1030, 140], [750, 2370], [580, 2410], [370, 580], [960, 570], [1050, 2100], [110, 1410], [480, 400], [880, 2360]],
  lamps: [[{x: 780, y: 790}, {x: 462, y: 606}], [{x: 896, y: 768}], [{x: 388, y: 730}], [{x: 532, y: 1374}]],
};

export function artYard(p: YardPads = GARAGE_PADS, extras: YardExtras = GARAGE_EXTRAS): YardLayout {
  const img = Math.round(YARD_SRC.h * YARD_K);
  // Машина мечты — главный экспонат: по центру «витрины» под картинкой двора, крупно (на 375 pt — ~190 pt).
  const car = { x: MAP_W / 2, base: img + 300, w: 560, h: 280 };
  const spots = p.pads.map(([fx, fy]) => ({ x: Math.round(fx * MAP_W), base: Math.round(fy * img) + PAD_DY, scale: ART_SPOT_SCALE }));
  return {
    h: img + APRON_H,
    img,
    spots,
    badge: ART_BADGE,
    roads: extras.paths.map(pathBox),
    paths: extras.paths,
    carPad: { x0: car.x - 330, y0: img + 40, x1: car.x + 330, y1: car.base + 50 },
    car,
    carBadge: { x: car.x + car.w / 2 + 50, y: car.base - car.h / 2, r: 34 },
    slots: extras.slots.map(([x, base]) => ({ x, base })),
    signs: extras.paths.map((q) => signAt(q, spots, ART_BADGE)),
    lamps: extras.lamps,
  };
}

/** Двор «Гаража» картинкой — площадки из pads.json (плагин картинок), иначе — запасные числа. */
export const ART_YARD: YardLayout = artYard((artPads.garage as YardPads | undefined) ?? GARAGE_PADS);

// «Свалка» и «Завод» (10В.0): на картинках по 9 площадок, десятая — на свободной земле в глубине двора (pads.json).
// Дороги, слоты и фонари — scripts/yard-extras.ts (те же правила, что в тесте; рельсы и стену цеха обходит).
const SCRAPYARD_EXTRAS: YardExtras = {
  paths: [[[760, 980], [520, 738], [426, 633], [363, 548], [333, 501], [240, 320]], [[760, 980], [520, 744], [468, 700], [424, 669], [391, 651], [358, 643], [326, 643], [288, 658], [220, 700]], [[1020, 420], [820, 420], [800, 440], [760, 400], [740, 400], [680, 340], [660, 340], [540, 220]], [[560, 1240], [220, 1240]]],
  slots: [[950, 2230], [160, 1570], [910, 1490], [60, 980], [380, 2390], [860, 1840], [180, 2010], [670, 700], [760, 1750], [740, 1910], [280, 980], [970, 1040], [100, 2280], [550, 1750], [60, 1410], [490, 1360], [900, 1660], [1040, 2370], [710, 1320], [750, 2370], [460, 1940], [1040, 890], [580, 2410], [1050, 2100]],
  lamps: [[{x: 618, y: 763}, {x: 404, y: 516}], [{x: 382, y: 705}], [], [{x: 458, y: 1188}]],
};
const FACTORY_EXTRAS: YardExtras = {
  paths: [[[980, 620], [942, 645], [923, 653], [914, 653], [903, 645], [887, 640], [873, 641], [858, 646], [819, 678], [741, 725], [625, 829], [609, 838], [574, 846], [520, 880]], [[980, 620], [880, 780]], [[580, 360], [580, 620]], [[280, 280], [260, 440]]],
  slots: [[950, 2230], [910, 1830], [50, 320], [380, 2390], [180, 2010], [600, 1490], [760, 1750], [240, 1290], [1010, 1960], [100, 2280], [510, 1590], [900, 1660], [1040, 2370], [750, 2370], [580, 2410], [800, 1940], [40, 470], [1050, 2100], [880, 2360], [250, 2360], [340, 1420], [330, 1170], [350, 1020], [720, 1620]],
  lamps: [[{x: 695, y: 836}], [], [], []],
};
const EXTRAS: Record<DistrictId, YardExtras> = { garage: GARAGE_EXTRAS, scrapyard: SCRAPYARD_EXTRAS, factory: FACTORY_EXTRAS };

/** Двор района картинкой: «Гараж» — всегда (запасные числа), остальные — только если pads.json лежит рядом с двором. */
export function artYardOf(d: DistrictId): YardLayout | null {
  if (d === 'garage') return ART_YARD;
  const p = artPads[d] as YardPads | undefined;
  return p ? (ART_YARDS[d] ??= artYard(p, EXTRAS[d])) : null;
}
const ART_YARDS: Partial<Record<DistrictId, YardLayout>> = {};
