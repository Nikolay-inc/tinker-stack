// Где поставить облачко знакомства и руку (этап 10В.1): пузырь и рука не должны задевать тексты и кнопки экрана,
// кроме показываемого элемента. Чистые функции — их гоняет tests/tourPlace.test.ts.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TourPlace {
  /** Центр облачка. */
  bx: number;
  by: number;
  /** Облачко выше цели (хвостик вниз) или ниже (хвостик вверх). */
  above: boolean;
  /** С какой стороны от цели рука (палец смотрит на цель). */
  hand: HandSide;
  /** Сдвиг кончика пальца вдоль элемента (поперёк руки), чтобы кисть прошла между соседними надписями. */
  shift: number;
  /** Сколько площади всё же задето (0 — чисто). */
  overlap: number;
}

/** Рука в масштабе 0,75: ширина нарисованной кисти и высота от кончика пальца (drawHand: x 18…140, y 8…190). */
export const HAND_W = 92;
export const HAND_H = 138;
/** Сдвиг руки от точки, которую она нажимает. */
export const HAND_OFF = 16;
/** Зазор от цели до облачка выше и ниже неё (под ней — ещё рука). */
const GAP_ABOVE = 110;
const GAP_BELOW = 170;
/** Запас вокруг препятствий: у руки — 6, у облачка больше (тень кнопок шире их прямоугольника). */
export const PAD = 6;
export const BUBBLE_PAD = 18;

export type HandSide = 'below' | 'above' | 'left' | 'right';
export const HAND_SIDES: HandSide[] = ['below', 'above', 'right', 'left'];

/** Поворот руки (кончик пальца — у цели, кисть — с этой стороны) и сдвиг кончика от цели. */
export function handPose(side: HandSide, shift = 0): { angle: number; dx: number; dy: number } {
  if (side === 'below') return { angle: 0, dx: HAND_OFF + shift, dy: HAND_OFF };
  if (side === 'above') return { angle: 180, dx: -HAND_OFF + shift, dy: -HAND_OFF };
  if (side === 'left') return { angle: 90, dx: -HAND_OFF, dy: shift };
  return { angle: -90, dx: HAND_OFF, dy: shift };
}
/** Сдвиги кончика пальца вдоль элемента — по очереди, от прямого. */
const SHIFTS = [0, 8, -8, 16, -16, 24, -24, 32, -32];

export function handBox(x: number, y: number, side: HandSide, shift = 0): Box {
  const { dx, dy } = handPose(side, shift);
  const tx = x + dx;
  const ty = y + dy;
  if (side === 'below') return { x: tx - HAND_W / 2, y: ty - 6, w: HAND_W, h: HAND_H };
  if (side === 'above') return { x: tx - HAND_W / 2, y: ty + 6 - HAND_H, w: HAND_W, h: HAND_H };
  if (side === 'left') return { x: tx + 6 - HAND_H, y: ty - HAND_W / 2, w: HAND_H, h: HAND_W };
  return { x: tx - 6, y: ty - HAND_W / 2, w: HAND_H, h: HAND_W };
}

export function overlapArea(a: Box, b: Box, pad = 0): number {
  const w = Math.min(a.x + a.w, b.x + b.w + pad) - Math.max(a.x, b.x - pad);
  const h = Math.min(a.y + a.h, b.y + b.h + pad) - Math.max(a.y, b.y - pad);
  return w > 0 && h > 0 ? w * h : 0;
}

const contains = (b: Box, x: number, y: number) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/** Препятствия без показываемого элемента: всё, что накрывает точку цели (кнопка и её подпись), не считается. */
export function obstaclesFor(target: { x: number; y: number }, all: Box[]): Box[] {
  return all.filter((b) => !contains(b, target.x, target.y));
}

/**
 * Место облачка (w×h) и руки у цели: перебираем выше/ниже цели, дальше от неё ступенями и сдвиги по ширине
 * экрана; берём первое без пересечений (ближе к цели), иначе — с наименьшей задетой площадью.
 */
export function placeTour(target: { x: number; y: number }, size: { w: number; h: number }, obstacles: Box[], view: Box): TourPlace {
  const { w, h } = size;
  const obs = obstaclesFor(target, obstacles);
  const hit = (b: Box, pad = PAD) => obs.reduce((s, o) => s + overlapArea(b, o, pad), 0);
  const minX = view.x + w / 2 + 20;
  const maxX = view.x + view.w - w / 2 - 20;
  const clampX = (x: number) => Math.min(maxX, Math.max(minX, x));
  const xs: number[] = [];
  for (let x = minX; x <= maxX + 0.5; x += 40) xs.push(x);
  xs.push(clampX(target.x));
  xs.sort((a, b) => Math.abs(a - target.x) - Math.abs(b - target.x));
  let best: TourPlace | null = null;
  let bestCost = Infinity;
  for (const hand of HAND_SIDES) {
    // Сдвиг кончика, при котором кисть никого не задевает (иначе — прямо).
    const shift = SHIFTS.find((sh) => hit(handBox(target.x, target.y, hand, sh)) === 0) ?? 0;
    const hb = handBox(target.x, target.y, hand, shift);
    const handHit = hit(hb);
    if (handHit > 0 && hand !== 'below') continue;
    // Облачко дальше от цели ступенями — пока помещается на экране (к цели тогда ведёт пунктир).
    for (let step = 0; step < 60; step++) {
      for (const above of [true, false]) {
        // С той стороны, где рука, отступ больше — облачко на неё не наезжает.
        const gap = (above ? (hand === 'above' ? GAP_BELOW : GAP_ABOVE) : hand === 'below' ? GAP_BELOW : GAP_ABOVE) + step * 40;
        const by = above ? target.y - gap - h / 2 : target.y + gap + h / 2;
        if (by - h / 2 < view.y + 10 || by + h / 2 > view.y + view.h - 10) continue;
        for (const bx of xs) {
          const box = { x: bx - w / 2, y: by - h / 2, w, h };
          const overlap = hit(box, BUBBLE_PAD) + handHit + overlapArea(box, hb, PAD);
          const cost = overlap * 1000 + step * 40 + Math.abs(bx - target.x) + HAND_SIDES.indexOf(hand) * 30;
          if (cost < bestCost) {
            bestCost = cost;
            best = { bx, by, above, hand, shift, overlap };
          }
        }
      }
      const found = best as TourPlace | null;
      if (found && found.overlap === 0 && found.hand === hand) return found;
    }
  }
  return best ?? { bx: clampX(target.x), by: target.y - GAP_ABOVE - h / 2, above: true, hand: 'below', shift: 0, overlap: 0 };
}
