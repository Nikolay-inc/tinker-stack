// Трасса картинками (этап 10В.4) — чистые функции без Phaser, с тестом (tests/trackArt.test.ts).
// Земля мира — плитка track/ground_<мир> с прямой дорогой посередине, бесшовная по вертикали. Из неё в сцене
// режутся две текстуры: земля без дороги (боковая полоса плитки и её зеркало — бесшовно и по ширине) и сама дорога
// (средняя полоса). Дорога прямая по оси экрана, боксы уровней стоят по очереди слева и справа от неё (y — прежний,
// mapLayout). Декор — спрайты track/decor/<мир>/*, расставлены детерминированно (сид — номер ближайшего уровня).

import { carSpot, CHALLENGE_R, NODE_R, type MapLayout, type Zone } from './mapLayout';
import { W } from './theme';

/** Ширина дороги на карте (единицы раскладки). */
export const ROAD_W = 300;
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
export const BOX_H = 184;
export const CHALLENGE_BOX_H = 212;
/** Центр бокса — сбоку от дороги: половина дороги, зазор и половина бокса. */
export const BOX_OFF = ROAD_W / 2 + 22 + 98;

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
  return { x0: p.x - h * 0.52, x1: p.x + h * 0.52, y0: p.y - h * 0.55, y1: p.y + h * 0.45 + 46 };
}

/** Дорога на высотах y0…y1 (прямоугольник полосы). */
export const roadRect = (y0: number, y1: number): Rect => ({ x0: ROAD_X - ROAD_W / 2, x1: ROAD_X + ROAD_W / 2, y0, y1 });

/** Ворота мира на дороге (столбы, шлагбаум, табличка): прямоугольник над и под линией ворот. */
export const gateRect = (gy: number): Rect => ({ x0: ROAD_X - 330, x1: ROAD_X + 330, y0: gy - 470, y1: gy + 205 });

/** Раскладка трассы картинками: боксы по очереди слева и справа от прямой дороги (первый уровень — слева). */
export function trackLayout(layout: MapLayout): MapLayout & { gateX: number[] } {
  const pos = layout.pos.map((p, i) => ({ x: ROAD_X + (i % 2 === 0 ? -1 : 1) * BOX_OFF, y: p.y }));
  return { ...layout, pos, gateX: layout.gates.map(() => ROAD_X) };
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

/** Что занято на карте: дорога, боксы с табличками, место енота у каждого бокса, ворота. */
export function trackObstacles(layout: MapLayout, challenge: (num: number) => boolean): Rect[] {
  return [
    roadRect(-1e5, 1e5),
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
export function decorPlan(layout: MapLayout, zones: readonly Zone[], challenge: (num: number) => boolean = () => false): DecorSprite[] {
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
        // Между краем поля (с допустимой обрезкой) и дорогой.
        const lo = side < 0 ? -cut + w / 2 : ROAD_X + ROAD_W / 2 + PAD + w / 2 + 1;
        const hi = side < 0 ? ROAD_X - ROAD_W / 2 - PAD - w / 2 - 1 : W + cut - w / 2;
        if (hi < lo) continue;
        const x = Math.round(lo + r() * (hi - lo));
        const d: DecorSprite = { zone, name: kind.name, x, base: Math.round(base), w, h, big: !!kind.big, side };
        const rect = decorRect(d);
        if (rect.y0 < top || rect.y1 > bottom || crossesGate(rect)) continue;
        if (taken.some((o) => hit(rect, o)) || out.some((o) => hit(rect, decorRect(o)))) continue;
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
