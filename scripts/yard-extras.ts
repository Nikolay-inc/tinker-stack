// Подбор подъездов, слотов украшений и фонарей для двора района картинкой: подъезд идёт от главной дороги двора
// (нарисованной на картинке) к площадке постройки в обход площадок и бирок других построек; слоты и фонари — на
// свободной земле, не на подъездах. Печатает YardExtras для src/ui/workshopLayout.ts (правила — как в
// tests/workshopLayout.test.ts). --all — для каждой площадки: есть ли до неё подъезд и какой длины.
// npx vite-node scripts/yard-extras.ts -- garage [seed] [--all]
import { readFileSync } from 'node:fs';
import {
  APRON_H,
  artRect,
  artYard,
  badgeRect,
  carBadgeRect,
  carRect,
  footRect,
  onPad,
  lampRect,
  MAP_W,
  overlap,
  PATH_W,
  pathHits,
  pathLen,
  pathPoint,
  signAt,
  signRect,
  slotRect,
  type Pt,
  type Rect,
  type YardPads,
} from '../src/ui/workshopLayout';

const args = process.argv.slice(2).filter((a) => a !== '--');
const district = args[0];
const showAll = args.includes('--all');
let seed = Number(args.find((a, i) => i > 0 && /^\d+$/.test(a)) ?? 1);
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pads = JSON.parse(readFileSync(`public/art/workshop/${district}/pads.json`, 'utf8')) as YardPads;
const base = artYard(pads, { paths: [], slots: [], lamps: [] });
const IMG = base.h - APRON_H;

/** Главные дороги картинки (оси, в единицах карты) — откуда начинаются подъезды. */
const MAIN: Record<string, Pt[][]> = {
  garage: [[[905, 90], [950, 180], [1000, 300], [1035, 450], [1060, 620], [1075, 800], [1080, 1000], [1075, 1250], [1040, 1430], [970, 1580], [880, 1710], [800, 1840], [770, 1920]]],
  scrapyard: [
    [[700, 105], [850, 140], [970, 230], [1050, 380], [1080, 500]],
    [[650, 1920], [660, 1760], [625, 1600], [590, 1450], [580, 1300], [620, 1180], [700, 1080], [780, 1000]],
  ],
  factory: [[[0, 170], [300, 245], [600, 325], [800, 400], [900, 470], [960, 560], [1020, 610], [1080, 630]]],
};
/** Куда подъездам нельзя: стены, забор, деревья, кусты, рельсы, цех. */
const KEEP_OUT: Record<string, (x: number, y: number) => boolean> = {
  garage: (x, y) => (y < 200 && x < 860) || x < 40 || (y > 1640 && x < 740),
  scrapyard: (x, y) => y < 170 || x < 30 || (y > 1700 && (x < 380 || x > 900)),
  factory: (x, y) => y < 150 + x * 0.3 || y > 1150 + x * 0.97 || x > 1050,
};
/** Подъезды к площадкам (номера по порядку восстановления) — по одному на дорогу района. */
const TARGETS: Record<string, number[]> = { garage: [7, 5, 4, 2], scrapyard: [8, 5, 9, 2], factory: [4, 5, 7, 8] };

const G = 20;
const NX = Math.floor(MAP_W / G) + 1;
const NY = Math.floor(IMG / G) + 1;
const R = PATH_W / 2;
const feet = base.spots.map(footRect);
const badges = base.spots.map((s) => badgeRect(s, base.badge));
const segDist = (p: Pt, a: Pt, b: Pt) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const onMain = (x: number, y: number) => MAIN[district].some((l) => l.some((p, i) => i > 0 && segDist([x, y], l[i - 1], p) < 40));

/** Подъезд к площадке k: A* по сетке от главной дороги, уже проложенные подъезды дешевле (сеть, а не пучок). */
function route(k: number, used: Set<number>): Pt[] | null {
  const block = (x: number, y: number) => {
    if (x < R || x > MAP_W - R || y < R || y > IMG - R) return true;
    // По главной дороге картинки ехать можно всегда (она уже нарисована), подъезд потом обрезается по её краю.
    if (onMain(x, y)) return false;
    for (let i = 0; i < feet.length; i++) {
      if (i === k) continue;
      if (onPad(base.spots[i], x, y, R + 6) < 1) return true;
    }
    return KEEP_OUT[district](x, y);
  };
  const goal = feet[k];
  const gx = (goal.x0 + goal.x1) / 2;
  const gy = (goal.y0 + goal.y1) / 2;
  const cost = new Float64Array(NX * NY).fill(Infinity);
  const prev = new Int32Array(NX * NY).fill(-1);
  const open: [number, number][] = [];
  const push = (c: number, f: number) => {
    open.push([f, c]);
    let i = open.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (open[p][0] <= open[i][0]) break;
      [open[p], open[i]] = [open[i], open[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = open[0];
    const last = open.pop()!;
    if (open.length) {
      open[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < open.length && open[l][0] < open[m][0]) m = l;
        if (r < open.length && open[r][0] < open[m][0]) m = r;
        if (m === i) break;
        [open[m], open[i]] = [open[i], open[m]];
        i = m;
      }
    }
    return top;
  };
  const h = (c: number) => Math.hypot((c % NX) * G - gx, Math.floor(c / NX) * G - gy) / G;
  for (let c = 0; c < NX * NY; c++) {
    const x = (c % NX) * G;
    const y = Math.floor(c / NX) * G;
    if (onMain(x, y) && !block(x, y)) {
      cost[c] = 0;
      push(c, h(c));
    }
  }
  while (open.length) {
    const [, c] = pop();
    const x = (c % NX) * G;
    const y = Math.floor(c / NX) * G;
    if (Math.hypot(x - gx, y - gy) < G) {
      const cells: Pt[] = [];
      for (let q = c; q >= 0; q = prev[q]) cells.push([(q % NX) * G, Math.floor(q / NX) * G]);
      cells.reverse();
      // Подъезд начинается там, где сходит с главной дороги.
      while (cells.length > 2 && onMain(cells[1][0], cells[1][1])) cells.shift();
      for (let i = 0; i < cells.length; i++) used.add(Math.round(cells[i][1] / G) * NX + Math.round(cells[i][0] / G));
      // Чем проще ломаная, тем красивее подъезд: берём самое грубое упрощение, которое никуда не наезжает.
      for (const eps of [90, 70, 55, 40, 30, 18, 10, 0]) {
        const cand = eps ? smooth(simplify(cells, eps)) : simplify(cells, 1);
        const len = pathLen(cand);
        let ok = true;
        for (let d = R; d <= len && ok; d += 6) {
          const q = pathPoint(cand, d);
          if (onPad(base.spots[k], q.x, q.y) < 1) continue;
          if (block(q.x, q.y)) ok = false;
        }
        if (ok) return cand;
      }
      return null;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x / G + dx;
      const ny = y / G + dy;
      if (nx < 0 || ny < 0 || nx >= NX || ny >= NY) continue;
      const n = ny * NX + nx;
      if (block(nx * G, ny * G)) continue;
      const step = Math.hypot(dx, dy) * (used.has(n) ? 0.35 : 1);
      if (cost[c] + step < cost[n]) {
        cost[n] = cost[c] + step;
        prev[n] = c;
        push(n, cost[n] + h(n));
      }
    }
  }
  return null;
}

/** Рамер–Дуглас–Пекер: ломаная из клеток — в несколько опорных точек. */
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
  for (let k = 0; k < 3; k++) {
    const r: Pt[] = [q[0]];
    for (let i = 0; i < q.length - 1; i++) {
      const [a, b] = [q[i], q[i + 1]];
      if (i > 0) r.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      if (i < q.length - 2) r.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    r.push(q[q.length - 1]);
    q = r;
  }
  return simplify(q, 2).map(([x, y]) => [Math.round(x), Math.round(y)] as Pt);
}

if (showAll) {
  for (let k = 0; k < feet.length; k++) {
    const p = route(k, new Set());
    console.log(`площадка ${k}: ${p ? `${Math.round(pathLen(p))} ед., ${p.length} точек` : 'нет подъезда'}`);
  }
  process.exit(0);
}

const used = new Set<number>();
const paths: Pt[][] = [];
for (const k of TARGETS[district]) {
  const p = route(k, used);
  if (!p) throw new Error(`площадка ${k}: нет подъезда`);
  paths.push(p);
}

// Слоты украшений 60 × 76: на свободной земле картинки (не на подъездах и главной дороге), не ближе 150 друг к другу.
const solid = [...base.spots.map(artRect), ...badges, carRect(base.car)];
const cb = carBadgeRect(base.carBadge);
const signs = paths.map((p) => signRect(signAt(p, base.spots, base.badge)));
const inside = (r: Rect) => r.x0 >= 0 && r.x1 <= MAP_W && r.y0 >= 0 && r.y1 <= IMG;
const insideMap = (r: Rect) => r.x0 >= 0 && r.x1 <= MAP_W && r.y0 >= 0 && r.y1 <= base.h - 20;
const free = (r: Rect) =>
  insideMap(r) &&
  !overlap(r, base.carPad) &&
  !solid.some((o) => overlap(r, o)) &&
  !signs.some((o) => overlap(r, o)) &&
  !overlap(r, cb) &&
  !base.spots.some((sp) => onPad(sp, (r.x0 + r.x1) / 2, r.y1) < 1) &&
  !paths.some((p) => pathHits(p, r, 6)) &&
  ![[r.x0, r.y0], [r.x1, r.y1], [r.x0, r.y1], [r.x1, r.y0]].some(([x, y]) => y < IMG && (KEEP_OUT[district](x, y) || onMain(x, y)));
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

// Фонари: вдоль подъезда сбоку, на 30 и 70 % длины, где свободно.
const slotRects = slots.map(([x, b]) => slotRect({ x, base: b }));
const lamps = paths.map((p) => {
  const out: { x: number; y: number }[] = [];
  for (const f of [0.3, 0.7]) {
    const { x, y, nx, ny } = pathPoint(p, f * pathLen(p));
    for (const side of [1, -1]) {
      const q = { x: Math.round(x + nx * side * (R + 14)), y: Math.round(y + ny * side * (R + 14)) };
      const r = lampRect(q);
      if (!inside(r) || solid.some((o) => overlap(r, o)) || slotRects.some((o) => overlap(r, o)) || signs.some((o) => overlap(r, o))) continue;
      out.push(q);
      break;
    }
  }
  return out;
});

const fmt = (o: unknown) => JSON.stringify(o).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ');
console.log(`const ${district.toUpperCase()}_EXTRAS: YardExtras = {`);
console.log(`  paths: ${fmt(paths)},`);
console.log(`  slots: ${fmt(slots)},`);
console.log(`  lamps: ${fmt(lamps)},`);
console.log('};');
