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

// ---------------------------------------------------------------------------
// Декорации участков (этап 2.3): где что стоит вдоль дороги. Чистые функции — тест следит, чтобы ничто
// не наезжало на дорогу, на машинку и друг на друга, а гаражи стояли у каждого 5-го уровня.

/** Радиус кружка-шайбы; испытания (10, 20, 30 мира) — крупнее. */
export const NODE_R = 70;
export const CHALLENGE_R = 88;
/** Половина ширины дороги с бордюром и тенью + запас на изгиб кривой. */
export const ROAD_CLEAR = 150;
/** Насколько предмет может уйти за край раскладки (крупные постройки обрезаются краем экрана). */
const EDGE = -30;

export type Zone = 'garage' | 'scrapyard' | 'factory';
export type PropKind = 'garage' | 'lamp' | 'wall' | 'tyres' | 'crane' | 'fence' | 'workshop' | 'pipes' | 'floodlight';

/** Размер предмета (ширина и высота текстуры, точка опоры — середина низа). */
export const PROP_SIZE: Record<PropKind, { w: number; h: number }> = {
  garage: { w: 240, h: 210 },
  lamp: { w: 70, h: 250 },
  wall: { w: 210, h: 90 },
  tyres: { w: 170, h: 130 },
  crane: { w: 260, h: 380 },
  fence: { w: 230, h: 120 },
  workshop: { w: 270, h: 230 },
  pipes: { w: 240, h: 150 },
  floodlight: { w: 90, h: 270 },
};

export interface Prop {
  kind: PropKind;
  /** Середина низа предмета. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Уровень, у которого стоит. */
  num: number;
  /** Слева от дороги — зеркалить (фонарь светит на дорогу). */
  flip: boolean;
}

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** x дороги на высоте y: по прямым между кружками, выше и ниже крайних — прямо. */
export function roadX(layout: MapLayout, y: number): number {
  const { pos } = layout;
  if (y >= pos[0].y) return pos[0].x;
  if (y <= pos[pos.length - 1].y) return pos[pos.length - 1].x;
  let i = 0;
  while (pos[i + 1].y > y) i++;
  const a = pos[i];
  const b = pos[i + 1];
  return a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
}

/** Самая левая и правая точка дороги на участке y0…y1. */
function roadSpan(layout: MapLayout, y0: number, y1: number) {
  let lo = Infinity;
  let hi = -Infinity;
  // Края участка и все кружки внутри него (изломы ломаной — там дорога дальше всего).
  const ys = [y0, y1, ...layout.pos.filter((p) => p.y > y0 && p.y < y1).map((p) => p.y)];
  for (const y of ys) {
    const x = roadX(layout, y);
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  return { lo, hi };
}

/** Енот-механик (этап 9.1; рядом — машина мечты, если собрана) у текущего уровня: сбоку от кружка, где больше места. */
export function carSpot(layout: MapLayout, num: number, r = NODE_R): { x: number; y: number; flip: boolean; box: Box } {
  const p = layout.pos[num - 1];
  const side = p.x > W / 2 ? -1 : 1;
  const x = p.x + side * (r + 120);
  const y = p.y + 10;
  return { x, y, flip: side < 0, box: { x0: x - 95, x1: x + 95, y0: y - 135, y1: y + 50 } };
}

const overlaps = (a: Box, b: Box, pad = 12) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;

export const propBox = (p: { x: number; y: number; w: number; h: number }): Box => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y - p.h, y1: p.y });

/**
 * Декорации трассы. zones[i] — участок уровня i + 1. У каждого кружка два места: рядом с ним (крупная
 * постройка на просторной стороне) и между ним и следующим (фонари, заборы — по очереди слева и справа).
 * Предмет, которому нигде нет места, пропускается.
 */
export function sceneryPlan(layout: MapLayout, zones: Zone[], challenge: (num: number) => boolean = () => false): Prop[] {
  const props: Prop[] = [];
  const taken: Box[] = layout.pos.map((_, i) => carSpot(layout, i + 1, challenge(i + 1) ? CHALLENGE_R : NODE_R).box);
  const place = (kind: PropKind, num: number, base: number, side: 'wide' | -1 | 1, hug: boolean) => {
    const { w, h } = PROP_SIZE[kind];
    const { lo, hi } = roadSpan(layout, base - h, base);
    const left = { a: EDGE, b: lo - ROAD_CLEAR, s: -1 as const };
    const right = { a: hi + ROAD_CLEAR, b: W - EDGE, s: 1 as const };
    const order = side === 'wide' ? [left, right].sort((m, n) => n.b - n.a - (m.b - m.a)) : side < 0 ? [left, right] : [right, left];
    for (const span of order) {
      if (span.b - span.a < w) continue;
      // Где попробовать: у дороги (фонари) или посередине, затем у дальнего края и у дороги.
      const inner = span.s < 0 ? span.b - w / 2 : span.a + w / 2;
      const outer = span.s < 0 ? span.a + w / 2 : span.b - w / 2;
      const mid = (span.a + span.b) / 2;
      const xs = hug ? [inner, mid, outer] : [mid, outer, inner];
      for (const x of xs) {
        const prop: Prop = { kind, x, y: base, w, h, num, flip: span.s < 0 };
        const box = propBox(prop);
        if (taken.some((t) => overlaps(t, box))) continue;
        taken.push(box);
        props.push(prop);
        return;
      }
    }
  };
  // Сначала крупные постройки у кружков (им нужно больше места), потом мелочь между кружками.
  layout.pos.forEach((p, i) => {
    const num = i + 1;
    const near = p.y + 40;
    const zone = zones[i];
    if (zone === 'garage') {
      if (num % 5 === 0) place('garage', num, near, 'wide', false);
      else if (num % 2 === 1) place('wall', num, near, 'wide', false);
    } else if (zone === 'scrapyard') {
      if (num % 6 === 3) place('crane', num, near, 'wide', false);
      else if (num % 2 === 0) place('tyres', num, near, 'wide', false);
    } else if (num % 4 === 2) place('workshop', num, near, 'wide', false);
    else if (num % 4 === 0) place('pipes', num, near, 'wide', false);
  });
  layout.pos.forEach((p, i) => {
    // Место между кружками — только внутри мира (перед воротами и после последнего уровня его нет).
    const next = layout.pos[i + 1];
    if (!next || p.y - next.y > STEP) return;
    const num = i + 1;
    const mid = (p.y + next.y) / 2 + 40;
    const alt = i % 2 === 0 ? -1 : 1;
    const zone = zones[i];
    if (zone === 'garage') place('lamp', num, mid, alt, true);
    else if (zone === 'scrapyard') place(i % 3 === 2 ? 'tyres' : 'fence', num, mid, alt, false);
    else place('floodlight', num, mid, alt, true);
  });
  return props;
}
