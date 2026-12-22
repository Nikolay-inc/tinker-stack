// Места украшений двора района (Украшения 2.0): 22 малых, 14 больших и 4 над дорогой. Ищет их на свободной земле —
// не на постройках, бирках, площадках, дороге, фонарях, табличке дороги и машине — и печатает таблицу для
// src/core/decorPlaces.ts (правила — как в tests/workshopLayout.test.ts).
// npx vite-node scripts/decor-places.ts [-- garage] — без района: все дворы и двор в коде.
import { PLACE_KINDS, type PlaceKind } from '../src/core/decorPlaces';
import {
  artRect, artYardOf, badgeRect, carBadgeRect, carRect, CODE_DECOR_K, CODE_YARD, lampRect, MAP_W, onPad, overlap, PATH_W, pathHits, pathLen, pathPoint, placeRect, signRect,
  type Rect, type YardLayout,
} from '../src/ui/workshopLayout';

const only = process.argv.slice(2).filter((a) => a !== '--')[0];
/** Куда нельзя: стены, забор, деревья, кусты, рельсы, цех (в единицах карты, картинка двора — 1080 × 1920). */
const KEEP_OUT: Record<string, (x: number, y: number) => boolean> = {
  garage: (x, y) => y < 175 - x * 0.12 + 60 || x < 26 || (y > 1660 && x < 700) || (x > 1000 && y > 620 && y < 1050) || (y > 1660 && x > 940),
  scrapyard: (x, y) => y < 150 || x < 20 || (y > 1660 && (x < 330 || x > 900)) || (x > 1010 && y < 300),
  factory: (x, y) => y < 130 + x * 0.3 || Math.abs(y - (1310 + x * 0.745)) < 70 || (x < 260 && y > 1640 && y < 1850) || (x > 940 && y > 1450 && y < 1700) || x > 1066 || (y < 660 && x > 850 && y < 420 + (x - 850) * 1.2),
  code: () => false,
};
/** Дороги, нарисованные на картинке двора, кроме дороги игры: через них тоже можно перекинуть арку (ось и ширина). */
const DRAWN_ROADS: Record<string, { path: [number, number][]; w: number }[]> = {
  garage: [{ path: [[1010, 1290], [985, 1420], [915, 1560], [800, 1720], [770, 1900]], w: 110 }, { path: [[880, 130], [965, 250], [1010, 400], [1060, 590]], w: 120 }],
  scrapyard: [],
  factory: [{ path: [[735, 357], [850, 410], [905, 480], [950, 580], [1060, 680]], w: 130 }],
};

function rng(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
}

function search(name: string, Y: YardLayout) {
  const IMG = Y.img ?? Y.h;
  const code = Y === CODE_YARD;
  const k = code ? CODE_DECOR_K : 1;
  const min = code ? 0 : 112;
  const solid: Rect[] = [...Y.spots.map(artRect), ...Y.spots.map((s) => badgeRect(s, Y.badge)), carRect(Y.car), carBadgeRect(Y.carBadge), signRect(Y.sign), ...Y.lamps.flat().map(lampRect), ...(code ? [] : [Y.carPad])];
  const ok = (r: Rect, road: boolean) => {
    if (r.x0 < 4 || r.x1 > MAP_W - 4 || r.y0 < 4 || r.y1 > Y.h - 12) return false;
    if (solid.some((o) => overlap(r, o))) return false;
    if (road || code) return true;
    if (Y.spots.some((sp) => [r.x0 + 14, (r.x0 + r.x1) / 2, r.x1 - 14].some((x) => onPad(sp, x, r.y1) < 1))) return false;
    if (Y.road && pathHits(Y.road, r, 4)) return false;
    return ![[r.x0, r.y1], [r.x1, r.y1], [(r.x0 + r.x1) / 2, r.y1]].some(([x, y]) => y < IMG && KEEP_OUT[name](x, y));
  };
  // Над дорогой: по ходу дороги, ширина — от обочины до обочины по горизонтали.
  type P = { x: number; base: number; w?: number };
  const roads: P[] = [];
  if (code) {
    for (const [i, r] of Y.roads.entries()) for (let x = r.x0 + 90; x <= r.x1 - 90; x += 6) if (i < 4) roads.push({ x, base: r.y1 - 6, w: 130 });
  } else
    for (const { path, w } of [{ path: Y.road!, w: PATH_W }, ...DRAWN_ROADS[name]]) {
      const len = pathLen(path);
      for (let d = 20; d < len - 20; d += 6) {
        const q = pathPoint(path, d);
        const cross = w / Math.max(0.2, Math.abs(q.nx));
        if (cross + 50 > 370) continue;
        roads.push({ x: Math.round(q.x), base: Math.round(q.y + 10), w: Math.round(cross + 50) });
      }
    }
  // Дороги не хватило (у «Завода» она пологая и упирается в штаб) — над проездами между постройками.
  const lanes: P[] = [];
  if (!code) for (let b = 420; b < IMG - 40; b += 14) for (let x = 120; x < MAP_W - 100; x += 14) if (!KEEP_OUT[name](x - 90, b) && !KEEP_OUT[name](x + 90, b)) lanes.push({ x, base: b, w: 180 });
  const rect = (kind: PlaceKind, p: P) => placeRect({ kind, ...p }, k);
  const roadOk = roads.filter((p) => ok(rect('road', p), true));
  const laneOk = lanes.filter((p) => ok(rect('road', p), true) && !pathHits(Y.road!, rect('road', p), 0));
  const candsOf = (kind: 'large' | 'small') => {
    const step = code ? 6 : 12;
    const out: P[] = [];
    for (let b = 60; b <= Y.h - 14; b += step) for (let x = 24; x <= MAP_W - 24; x += step) if (ok(rect(kind, { x, base: b }), false)) out.push({ x, base: b });
    return out;
  };
  const cands = { large: candsOf('large'), small: candsOf('small') };
  const t0 = Date.now();
  let best: { score: number; out: Record<PlaceKind, P[]> } | null = null;
  for (let seed = 1; Date.now() - t0 < 25000; seed++) {
    const rnd = rng(seed * 7919);
    const shuffle = <T>(a: T[]) => (a.map((v) => [rnd(), v] as const).sort((x, y) => x[0] - y[0]).map((v) => v[1]));
    const out: Record<PlaceKind, P[]> = { small: [], large: [], road: [] };
    const taken: Rect[] = [];
    const centers: [number, number][] = [];
    const put = (kind: PlaceKind, p: P) => {
      const r = rect(kind, p);
      const c: [number, number] = [p.x, (r.y0 + r.y1) / 2];
      if (taken.some((o) => overlap(r, o)) || centers.some(([x, y]) => Math.hypot(x - c[0], y - c[1]) < min)) return false;
      out[kind].push(p);
      taken.push(r);
      centers.push(c);
      return true;
    };
    for (const p of [...shuffle(roadOk), ...shuffle(laneOk)]) {
      if (out.road.length >= PLACE_KINDS.road) break;
      if (out.road.some((q) => Math.hypot(q.x - p.x, q.base - p.base) < (code ? 150 : 200))) continue;
      put('road', p);
    }
    // Плотная укладка: по случайному направлению с разбросом — так помещается больше, чем в случайном порядке.
    const a = rnd() * Math.PI * 2;
    const jitter = 40 + rnd() * 900;
    for (const kind of ['large', 'small'] as const) {
      const order = cands[kind].map((p) => [p.x * Math.cos(a) + p.base * Math.sin(a) + rnd() * jitter, p] as const).sort((x, y) => x[0] - y[0]);
      for (const [, p] of order) {
        if (out[kind].length >= PLACE_KINDS[kind]) break;
        put(kind, p);
      }
    }
    const score = out.road.length * 100 + out.large.length * 10 + out.small.length;
    if (!best || score > best.score) best = { score, out };
    if (out.road.length === PLACE_KINDS.road && out.large.length === PLACE_KINDS.large && out.small.length === PLACE_KINDS.small) break;
  }
  const { out } = best!;
  console.error(name, Object.fromEntries(Object.entries(out).map(([kk, v]) => [kk, v.length])), 'мест над дорогой возможно:', roadOk.length);
  const row = (kind: PlaceKind) => out[kind].sort((a, b) => a.base - b.base).map((p) => (p.w ? `[${p.x}, ${p.base}, ${p.w}]` : `[${p.x}, ${p.base}]`)).join(', ');
  console.log(`  ${name}: {\n    small: [${row('small')}],\n    large: [${row('large')}],\n    road: [${row('road')}],\n  },`);
}

for (const d of ['garage', 'scrapyard', 'factory'] as const) if (!only || only === d) search(d, artYardOf(d)!);
if (!only || only === 'code') search('code', CODE_YARD);
