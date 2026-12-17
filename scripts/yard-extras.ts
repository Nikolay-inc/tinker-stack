// Дорога двора, слоты украшений и фонари для двора района картинкой (10В.6): дорога — одна, змейкой по опорным
// точкам ROUTE (сглаживание Чайкина), не заходит на площадки построек; слоты и фонари — на свободной земле, не на
// дороге. Печатает YardExtras для src/ui/workshopLayout.ts (правила — как в tests/workshopLayout.test.ts).
// npx vite-node scripts/yard-extras.ts -- garage [seed]
import { readFileSync } from 'node:fs';
import {
  APRON_H,
  artRect,
  artYard,
  badgeRect,
  carBadgeRect,
  carRect,
  lampRect,
  MAP_W,
  onPad,
  overlap,
  PATH_W,
  pathHits,
  pathLen,
  pathPoint,
  roadPart,
  signAt,
  signRect,
  slotRect,
  type Pt,
  type Rect,
  type YardPads,
} from '../src/ui/workshopLayout';

const args = process.argv.slice(2).filter((a) => a !== '--');
const district = args[0];
let seed = Number(args.find((a, i) => i > 0 && /^\d+$/.test(a)) ?? 1);
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pads = JSON.parse(readFileSync(`public/art/workshop/${district}/pads.json`, 'utf8')) as YardPads;
const base = artYard(pads, { road: [], slots: [], lamps: [] });
const IMG = base.h - APRON_H;

/**
 * Опорные точки дороги от въезда (единицы карты; картинка двора — 1080 × 1920). «Гараж»: от «витрины» снизу змейкой
 * через середину двора к дороге картинки справа; «Свалка» — по нарисованной колее к выезду справа вверху; «Завод» —
 * по нарисованной дороге вдоль цеха слева направо, до вагончика штаба (он стоит на её изгибе).
 */
const ROUTE: Record<string, Pt[]> = {
  garage: [[620, 1920], [420, 1810], [360, 1645], [470, 1500], [640, 1300], [650, 1120], [540, 1010], [380, 950], [360, 800], [420, 640], [540, 500], [700, 428], [880, 425], [1060, 410]],
  scrapyard: [[670, 1920], [630, 1720], [565, 1500], [420, 1340], [370, 1150], [340, 960], [390, 800], [480, 690], [640, 680], [740, 620], [860, 480], [980, 360], [1060, 250]],
  factory: [[10, 148], [200, 200], [500, 275], [700, 343], [735, 357]],
};
/** Куда слотам нельзя: стены, забор, деревья, кусты, рельсы, цех; дороги картинки (оси) — тоже. */
const KEEP_OUT: Record<string, (x: number, y: number) => boolean> = {
  garage: (x, y) => (y < 200 && x < 860) || x < 40 || (y > 1640 && x < 740) || x > 960,
  scrapyard: (x, y) => y < 170 || x < 30 || (y > 1700 && (x < 380 || x > 900)),
  factory: (x, y) => y < 150 + x * 0.3 || y > 1150 + x * 0.97 || x > 1050 || (y < 700 && x > 880),
};

const segDist = (p: Pt, a: Pt, b: Pt) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
/** Рамер–Дуглас–Пекер. */
function simplify(p: Pt[], eps: number): Pt[] {
  if (p.length < 3) return p;
  let best = 0;
  let at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = segDist(p[i], p[0], p[p.length - 1]);
    if (d > best) (best = d), (at = i);
  }
  if (best < eps) return [p[0], p[p.length - 1]];
  return [...simplify(p.slice(0, at + 1), eps).slice(0, -1), ...simplify(p.slice(at), eps)];
}
/** Сглаживание Чайкина (концы на месте), округление до целых. */
function smooth(p: Pt[]): Pt[] {
  let q = p;
  for (let k = 0; k < 4; k++) {
    const r: Pt[] = [q[0]];
    for (let i = 0; i < q.length - 1; i++) {
      const [a, b] = [q[i], q[i + 1]];
      r.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      r.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    r.push(q[q.length - 1]);
    q = r;
  }
  return simplify(q, 1.5).map(([x, y]) => [Math.round(x), Math.round(y)] as Pt);
}

const road = smooth(ROUTE[district]);
const R = PATH_W / 2;
for (let d = 0; d <= pathLen(road); d += 6) {
  const q = pathPoint(road, d);
  base.spots.forEach((sp, k) => {
    if (onPad(sp, q.x, q.y, R * 0.5) < 1) throw new Error(`дорога на площадке ${k} (${Math.round(q.x)}, ${Math.round(q.y)})`);
  });
}

// Слоты украшений 60 × 76: на свободной земле картинки (не на дороге), не ближе 130 друг к другу.
const badges = base.spots.map((s) => badgeRect(s, base.badge));
const solid = [...base.spots.map(artRect), ...badges, carRect(base.car)];
const cb = carBadgeRect(base.carBadge);
const sign = signRect(signAt(roadPart(road, 0), base.spots, base.badge));
const inside = (r: Rect) => r.x0 >= 0 && r.x1 <= MAP_W && r.y0 >= 0 && r.y1 <= IMG;
const insideMap = (r: Rect) => r.x0 >= 0 && r.x1 <= MAP_W && r.y0 >= 0 && r.y1 <= base.h - 20;
const free = (r: Rect) =>
  insideMap(r) &&
  !overlap(r, base.carPad) &&
  !solid.some((o) => overlap(r, o)) &&
  !overlap(r, sign) &&
  !overlap(r, cb) &&
  !base.spots.some((sp) => onPad(sp, (r.x0 + r.x1) / 2, r.y1) < 1) &&
  !pathHits(road, r, 6) &&
  ![[r.x0, r.y0], [r.x1, r.y1], [r.x0, r.y1], [r.x1, r.y0]].some(([x, y]) => y < IMG && KEEP_OUT[district](x, y));
const slots: [number, number][] = [];
const cands: [number, number][] = [];
for (let b = 90; b <= base.h - 30; b += 10) for (let x = 30; x <= MAP_W - 30; x += 10) cands.push([x, b]);
for (let i = cands.length - 1; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [cands[i], cands[j]] = [cands[j], cands[i]];
}
for (const [x, b] of cands) {
  if (slots.length >= 24) break;
  if (!free(slotRect({ x, base: b }))) continue;
  if (slots.some(([sx, sb]) => Math.hypot(sx - x, sb - b) < 130)) continue;
  slots.push([x, b]);
}
if (slots.length < 24) throw new Error(`слотов только ${slots.length}`);

// Фонари: у каждого участка — на трети и двух третях его длины, по разные стороны, где свободно.
const slotRects = slots.map(([x, b]) => slotRect({ x, base: b }));
const lamps = [0, 1, 2, 3].map((i) => {
  const part = roadPart(road, i);
  const out: { x: number; y: number }[] = [];
  for (const [f, pref] of [[0.3, 1], [0.75, -1]] as const) {
    const { x, y, nx, ny } = pathPoint(part, f * pathLen(part));
    for (const side of [pref, -pref]) {
      const q = { x: Math.round(x + nx * side * (R + 14)), y: Math.round(y + ny * side * (R + 14)) };
      const r = lampRect(q);
      if (!inside(r) || KEEP_OUT[district](q.x, q.y) || solid.some((o) => overlap(r, o)) || slotRects.some((o) => overlap(r, o)) || overlap(r, sign)) continue;
      if (base.spots.some((sp) => onPad(sp, q.x, q.y) < 1) || pathHits(road, { x0: q.x, x1: q.x, y0: q.y - 4, y1: q.y }, -6)) continue;
      out.push(q);
      break;
    }
  }
  return out;
});

const fmt = (o: unknown) => JSON.stringify(o).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ');
console.log(`const ${district.toUpperCase()}_EXTRAS: YardExtras = {`);
console.log(`  road: ${fmt(road)},`);
console.log(`  slots: ${fmt(slots)},`);
console.log(`  lamps: ${fmt(lamps)},`);
console.log('};');
