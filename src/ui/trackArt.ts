// Трасса картинками (этап 10В.4) — чистые функции без Phaser, с тестом (tests/trackArt.test.ts).
// Земля мира — плитка track/ground_<мир> с прямой дорогой посередине, бесшовная по вертикали. Из неё в сцене
// режутся две текстуры: земля без дороги (боковая полоса плитки и её зеркало — бесшовно и по ширине) и сама дорога
// (средняя полоса). Дорога вьётся змейкой (`curve`): на высоте каждого бокса уходит от него на SWING, у ворот
// миров — прямо по оси; боксы стоят по очереди слева и справа, шаг по высоте — ART_STEP (шире, чем у трассы в
// коде: дорога проходит между боксами, не задевая углов). Декор — спрайты track/decor/<мир>/*, расставлены
// детерминированно (сид — номер ближайшего уровня).

import { carSpot, CHALLENGE_R, GAP, MARGIN_BOTTOM, NODE_R, STEP, type MapLayout, type Zone } from './mapLayout';
import { W } from './theme';

/** Ширина дороги на карте (единицы раскладки). */
export const ROAD_W = 210;
/** Ось дороги — середина поля. */
export const ROAD_X = W / 2;
/** Переход земли одного мира в другой у ворот (сверху вниз тает плитка мира выше). */
export const BLEND = 60;
/** Запас вокруг прямоугольников: декор не ближе к дороге, боксам, воротам и друг к другу. */
export const PAD = 6;

/** Плитка земли: размер и полосы по x в пикселях картинки — боковая земля без дороги и дорога с бордюрами. */
export interface GroundSpec {
  w: number;
  h: number;
  side: readonly [number, number];
  road: readonly [number, number];
}
export const GROUND: Record<Zone, GroundSpec> = {
  garage: { w: 768, h: 703, side: [0, 195], road: [200, 565] },
  scrapyard: { w: 768, h: 721, side: [0, 215], road: [225, 545] },
  factory: { w: 657, h: 768, side: [0, 160], road: [165, 495] },
};
/** Масштаб плитки мира: дорога плитки — ROAD_W на карте; земля в том же масштабе. */
export const groundScale = (z: Zone) => ROAD_W / (GROUND[z].road[1] - GROUND[z].road[0]);

/** Высота бокса уровня (испытание крупнее). */
export const BOX_H = 280;
export const CHALLENGE_BOX_H = 316;
/** Шаг между уровнями по высоте (у трассы в коде — STEP). */
export const ART_STEP = 520;
/** Насколько дорога на высоте бокса уходит от оси в сторону от него. */
export const SWING = 140;
/**
 * Центр бокса от оси поля: на изгибе дорога не ближе 22 к боксу с табличкой звёзд (посчитано по кривой с наклоном
 * полосы); испытание крупнее — дальше.
 */
export const BOX_OFF = 270;
export const CHALLENGE_OFF = 306;

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const hit = (a: Rect, b: Rect, pad = PAD) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;

/** Прямоугольник бокса уровня с табличкой звёзд под ним (точка — центр бокса, как в drawNodeArt). */
export function boxRect(p: { x: number; y: number }, challenge: boolean): Rect {
  const h = challenge ? CHALLENGE_BOX_H : BOX_H;
  return { x0: p.x - h * 0.52, x1: p.x + h * 0.52, y0: p.y - h * 0.55, y1: p.y + h * 0.45 + 56 * (h / 184) };
}

/** Ворота мира на дороге (столбы, шлагбаум, табличка): прямоугольник над и под линией ворот. */
export const gateRect = (gy: number): Rect => ({ x0: ROAD_X - 330, x1: ROAD_X + 330, y0: gy - 470, y1: gy + 205 });

/**
 * Опорная точка оси дороги: в ней дорога вертикальна. Между соседними точками — S-образный переход: дуга радиуса
 * TURN_R от каждой точки и прямая между дугами (центральная симметрия относительно середины), поэтому внутренний
 * бордюр на изгибе не сходится в угол (радиус больше половины дороги).
 */
export interface CurvePoint {
  y: number;
  x: number;
}
export type TrackLayout = MapLayout & { gateX: number[]; curve: CurvePoint[] };

/** Радиус дуги изгиба по оси дороги (внутренний бордюр — TURN_R − ROAD_W / 2). */
export const TURN_R = 215;

/** x на нижней половине перехода a → b (y от a.y до середины), y убывает вверх. */
function halfTurn(a: CurvePoint, b: CurvePoint, y: number): number {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const sgn = Math.sign(a.x - b.x);
  const w = Math.abs(a.x - mx);
  const h = Math.abs(a.y - my);
  // Дуга не больше, чем позволяет переход (иначе касательной из середины нет).
  const r = Math.min(TURN_R, ((w * w + h * h) / (2 * w)) * 0.98);
  const cx = a.x - sgn * r;
  const dx = mx - cx;
  const dy = my - a.y;
  const L = Math.hypot(dx, dy);
  const th = Math.atan2(dy, dx);
  const al = Math.acos(r / L);
  let tx = mx;
  let ty = my;
  for (const s of [1, -1]) {
    const px = cx + r * Math.cos(th + s * al);
    const py = a.y + r * Math.sin(th + s * al);
    if (sgn * (px - cx) > 0 && py <= a.y && py >= my) {
      tx = px;
      ty = py;
    }
  }
  if (y >= ty) return cx + sgn * Math.sqrt(Math.max(0, r * r - (y - a.y) ** 2));
  return tx + ((mx - tx) * (y - ty)) / (my - ty);
}

/** x оси дороги на высоте y (опорные точки — снизу вверх, y убывает); выше и ниже крайних — прямо. */
export function roadCx(curve: readonly CurvePoint[], y: number): number {
  if (y >= curve[0].y) return curve[0].x;
  const last = curve[curve.length - 1];
  if (y <= last.y) return last.x;
  let i = 0;
  while (curve[i + 1].y > y) i++;
  const a = curve[i];
  const b = curve[i + 1];
  if (Math.abs(a.x - b.x) < 0.5) return a.x;
  const my = (a.y + b.y) / 2;
  return y >= my ? halfTurn(a, b, y) : a.x + b.x - halfTurn(a, b, a.y + b.y - y);
}

/** Половина ширины дороги по горизонтали на высоте y: полоса ROAD_W поперёк наклонной оси шире по x. */
export function roadHalf(curve: readonly CurvePoint[], y: number): number {
  const s = (roadCx(curve, y - 1) - roadCx(curve, y + 1)) / 2;
  return (ROAD_W / 2) * Math.sqrt(1 + s * s);
}

/** Заходит ли прямоугольник (с запасом) на дорогу: проверка по высоте с шагом 8. */
export function roadHits(curve: readonly CurvePoint[], r: Rect, pad = PAD): boolean {
  for (let y = r.y0; ; y = Math.min(r.y1, y + 8)) {
    const c = roadCx(curve, y);
    const h = roadHalf(curve, y);
    if (r.x0 < c + h + pad && r.x1 > c - h - pad) return true;
    if (y >= r.y1) return false;
  }
}

/** Самый левый и правый край дороги на высотах y0…y1. */
export function roadSpanArt(curve: readonly CurvePoint[], y0: number, y1: number): { lo: number; hi: number } {
  let lo = Infinity;
  let hi = -Infinity;
  for (let y = y0; ; y = Math.min(y1, y + 8)) {
    const c = roadCx(curve, y);
    const h = roadHalf(curve, y);
    lo = Math.min(lo, c - h);
    hi = Math.max(hi, c + h);
    if (y >= y1) return { lo, hi };
  }
}

/**
 * Раскладка трассы картинками: шаг уровней ART_STEP, боксы по очереди слева и справа (первый уровень — слева),
 * дорога змейкой между ними (у бокса уходит от него на SWING), у ворот миров — прямо по оси. zigzag: false —
 * прямая дорога (рендер без WebGL не рисует полосу по кривой).
 */
export function trackLayout(layout: MapLayout, challenge: (num: number) => boolean = () => false, zigzag = true): TrackLayout {
  const n = layout.pos.length;
  // Сколько ворот ниже уровня i (по прежней раскладке) — столько промежутков GAP под ним.
  const gapsBelow = (i: number) => layout.gates.filter((g) => g > layout.pos[i].y).length;
  const height = layout.height + (n - 1) * (ART_STEP - STEP);
  const yOf = (i: number) => height - MARGIN_BOTTOM - i * ART_STEP - gapsBelow(i) * GAP;
  const side = (i: number) => (i % 2 === 0 ? -1 : 1);
  const pos = layout.pos.map((_, i) => ({ x: ROAD_X + side(i) * (challenge(i + 1) ? CHALLENGE_OFF : BOX_OFF), y: yOf(i) }));
  const gates = layout.gates.map((g) => {
    const b = layout.pos.findIndex((p) => p.y < g);
    return yOf(b) + (ART_STEP + GAP) / 2;
  });
  const curve: CurvePoint[] = [{ y: height + 2000, x: ROAD_X }, { y: pos[0].y + ART_STEP, x: ROAD_X }];
  pos.forEach((p, i) => {
    const g = gates.find((gy) => gy < curve[curve.length - 1].y && gy > p.y);
    if (g !== undefined) curve.push({ y: g + 150, x: ROAD_X }, { y: g - 150, x: ROAD_X });
    curve.push({ y: p.y, x: zigzag ? ROAD_X - side(i) * SWING : ROAD_X });
  });
  curve.push({ y: pos[n - 1].y - ART_STEP, x: ROAD_X }, { y: -2000, x: ROAD_X });
  return { height, pos, gates, gateX: gates.map(() => ROAD_X), curve };
}

/** Мир на высоте y: ниже первых ворот — первый, дальше по воротам вверх. */
export function zoneAt(layout: MapLayout, zones: readonly Zone[], y: number): Zone {
  return zones[Math.min(zones.length - 1, layout.gates.filter((g) => y < g).length)];
}

/** Спрайт декора: размер картинки (пиксели), крупный ли (гаражи, цеха — не обрезать краем больше чем на треть). */
export interface DecorKind {
  name: string;
  w: number;
  h: number;
  big?: boolean;
}
/** Картинки декора по мирам (track/decor/<мир>/<имя>, размеры из README2). */
export const DECOR: Record<Zone, readonly DecorKind[]> = {
  garage: [
    { name: 'garage_red', w: 384, h: 303, big: true },
    { name: 'garage_green', w: 384, h: 302, big: true },
    { name: 'garage_grey', w: 384, h: 303, big: true },
    { name: 'tree_1', w: 384, h: 343 },
    { name: 'tree_2', w: 317, h: 343 },
    { name: 'barrels', w: 280, h: 277 },
    { name: 'bench', w: 370, h: 275 },
    { name: 'bush', w: 331, h: 238 },
    { name: 'lamp', w: 231, h: 346 },
    { name: 'pallet', w: 321, h: 259 },
    { name: 'sign', w: 229, h: 323 },
    { name: 'tires', w: 304, h: 270 },
  ],
  scrapyard: [
    { name: 'container', w: 384, h: 308, big: true },
    { name: 'crane', w: 384, h: 341, big: true },
    { name: 'trailer', w: 373, h: 303, big: true },
    { name: 'scrap_pile', w: 384, h: 252 },
    { name: 'wreck_1', w: 384, h: 228 },
    { name: 'wreck_2', w: 384, h: 206 },
    { name: 'barrels', w: 279, h: 303 },
    { name: 'bathtub', w: 384, h: 285 },
    { name: 'dry_bush', w: 365, h: 293 },
    { name: 'fence', w: 359, h: 299 },
    { name: 'floodlight', w: 190, h: 338 },
    { name: 'tires', w: 257, h: 288 },
  ],
  factory: [
    { name: 'hall_1', w: 384, h: 261, big: true },
    { name: 'hall_2', w: 384, h: 254, big: true },
    { name: 'water_tower', w: 246, h: 356, big: true },
    { name: 'gantry', w: 384, h: 294 },
    { name: 'chimney', w: 186, h: 356 },
    { name: 'crates', w: 346, h: 293 },
    { name: 'floodlight', w: 191, h: 368 },
    { name: 'forklift', w: 368, h: 309 },
    { name: 'pipes', w: 373, h: 253 },
    { name: 'tree', w: 285, h: 355 },
    { name: 'wagon', w: 384, h: 221 },
    { name: 'bollards', w: 374, h: 215 },
  ],
};
export const decorName = (z: Zone, name: string) => `track/decor/${z}/${name}`;
/** Масштаб декора на карте: крупное — 0,74 (гараж ~284 единицы), мелочь — 0,62. */
export const decorScale = (k: DecorKind) => (k.big ? 0.74 : 0.62);

/** Спрайт декора на карте: середина низа (x, base) — «земля» предмета, w × h — размер на карте. */
export interface DecorSprite {
  zone: Zone;
  name: string;
  x: number;
  base: number;
  w: number;
  h: number;
  big: boolean;
  side: -1 | 1;
}
export const decorRect = (d: { x: number; base: number; w: number; h: number }): Rect => ({ x0: d.x - d.w / 2, x1: d.x + d.w / 2, y0: d.base - d.h, y1: d.base });

/** Сколько объектов на высоту экрана (1920) с каждой стороны дороги: не меньше и не больше. */
export const DENSITY = { min: 2, max: 4, screen: 1920 };

/** Шаг между соседними предметами одной стороны: на экран не больше DENSITY.max. */
const MIN_GAP = DENSITY.screen / (DENSITY.max + 0.2);

/** Детерминированный генератор (mulberry32). */
function rand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Что занято на карте, кроме дороги (её проверяет roadHits): боксы с табличками, место енота у бокса, ворота. */
export function trackObstacles(layout: MapLayout, challenge: (num: number) => boolean): Rect[] {
  return [
    ...layout.pos.map((p, i) => boxRect(p, challenge(i + 1))),
    ...layout.pos.map((_, i) => carSpot(layout, i + 1, challenge(i + 1) ? CHALLENGE_R : NODE_R).box),
    ...layout.gates.map(gateRect),
  ];
}

/**
 * Расстановка декора по обе стороны дороги (правила — тест tests/trackArt.test.ts): ни один спрайт не заходит
 * на дорогу, бокс, место енота, ворота и другой спрайт (запас PAD); крупные не обрезаются краем поля больше чем на
 * треть, остальные — больше чем на четверть; предмет не переходит границу миров; 2–4 объекта на высоту экрана
 * с каждой стороны. Порядок — по нижнему краю (кто ниже — тот впереди, рисуется позже).
 */
export function decorPlan(layout: TrackLayout, zones: readonly Zone[], challenge: (num: number) => boolean = () => false): DecorSprite[] {
  const taken = trackObstacles(layout, challenge);
  const out: DecorSprite[] = [];
  const nearest = (y: number) => {
    let best = 0;
    layout.pos.forEach((p, i) => Math.abs(p.y - y) < Math.abs(layout.pos[best].y - y) && (best = i));
    return best + 1;
  };
  const crossesGate = (r: Rect) => layout.gates.some((g) => r.y0 < g && r.y1 > g);
  const top = 120;
  const bottom = layout.height + 400;
  for (const side of [-1, 1] as const) {
    let y = bottom - 120;
    while (y > top) {
      const num = nearest(y);
      const r = rand(num * 7919 + (side > 0 ? 131 : 17) + Math.round(y));
      let placed: DecorSprite | null = null;
      for (let t = 0; t < 40 && !placed; t++) {
        const wantBig = t % 2 === 0 && r() < 0.5;
        // Крупное помещается только между боксами своей стороны — низом к верху нижнего бокса.
        const below = layout.pos.map((p, i) => ({ p, i })).filter(({ p }) => Math.sign(p.x - ROAD_X) === side && p.y > y).sort((a, b) => a.p.y - b.p.y)[0];
        const snap = below ? below.p.y - (challenge(below.i + 1) ? CHALLENGE_BOX_H : BOX_H) * 0.55 - PAD - 1 - r() * 24 : y;
        const base = wantBig ? snap : y + (r() - 0.5) * 220;
        const zone = zoneAt(layout, zones, base);
        const kinds = DECOR[zone];
        const big = kinds.filter((k) => k.big);
        const small = kinds.filter((k) => !k.big);
        const kind = wantBig ? big[Math.floor(r() * big.length)] : small[Math.floor(r() * small.length)];
        const k = decorScale(kind);
        const w = Math.round(kind.w * k);
        const h = Math.round(kind.h * k);
        const cut = kind.big ? w / 3 : w / 4;
        // Между краем поля (с допустимой обрезкой) и дорогой на высоте предмета.
        const road = roadSpanArt(layout.curve, base - h, base);
        const lo = side < 0 ? -cut + w / 2 : road.hi + PAD + w / 2 + 1;
        const hi = side < 0 ? road.lo - PAD - w / 2 - 1 : W + cut - w / 2;
        if (hi < lo) continue;
        const x = Math.round(lo + r() * (hi - lo));
        const d: DecorSprite = { zone, name: kind.name, x, base: Math.round(base), w, h, big: !!kind.big, side };
        const rect = decorRect(d);
        if (rect.y0 < top || rect.y1 > bottom || crossesGate(rect)) continue;
        if (roadHits(layout.curve, rect) || taken.some((o) => hit(rect, o)) || out.some((o) => hit(rect, decorRect(o)))) continue;
        // Не гуще DENSITY.max на экран: соседний предмет этой стороны — не ближе шага.
        if (out.some((o) => o.side === side && Math.abs(o.base - d.base) < MIN_GAP)) continue;
        placed = d;
      }
      if (placed) {
        out.push(placed);
        y = Math.min(y, placed.base) - (MIN_GAP + r() * 150);
      } else y -= 90;
    }
  }
  return out.sort((a, b) => a.base - b.base);
}

