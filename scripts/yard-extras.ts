// Подбор дорог, слотов украшений и фонарей для двора района картинкой (10В.0): по площадкам pads.json ищет свободные
// места по тем же правилам, что tests/workshopLayout.test.ts, и печатает YardExtras для src/ui/workshopLayout.ts.
// npx vite-node scripts/yard-extras.ts -- scrapyard [seed]
import { readFileSync } from 'node:fs';
import { artRect, artYard, badgeRect, carBadgeRect, carRect, lampRect, MAP_W, overlap, signRect, slotRect, type Rect, type YardPads } from '../src/ui/workshopLayout';

const args = process.argv.slice(2).filter((a) => a !== '--');
const district = args[0];
let seed = Number(args[1] ?? 1);
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pads = JSON.parse(readFileSync(`public/art/workshop/${district}/pads.json`, 'utf8')) as YardPads;
const base = artYard(pads, { roads: [], slots: [], lamps: [] });
const H = base.h;
const inside = (r: Rect) => r.x0 >= 0 && r.x1 <= MAP_W && r.y0 >= 0 && r.y1 <= H;
const arts = base.spots.map(artRect);
const badges = base.spots.map((s) => badgeRect(s, base.badge));
const solid = [...arts, ...badges, carRect(base.car)];
/** Места двора, где дорогам и украшениям не место (по картинке, в единицах карты): стена, забор, рельсы. */
const KEEP_OUT: Record<string, (x: number, y: number) => boolean> = {
  scrapyard: (_x, y) => y < 150,
  factory: (x, y) => y < 260 || (x > 860 && y < 440) || y > 1150 + x * 0.97,
};
const banned = (r: Rect) => [[r.x0, r.y0], [r.x1, r.y0], [r.x0, r.y1], [r.x1, r.y1]].some(([x, y]) => KEEP_OUT[district]?.(x, y));
const hit = (r: Rect, list: Rect[]) => banned(r) || list.some((o) => overlap(r, o));

// Сами площадки: машина и бирки не на постройках (как в тесте).
for (let i = 0; i < solid.length; i++)
  for (let j = i + 1; j < solid.length; j++) {
    const n = arts.length;
    if (i < n && j < n) continue;
    if (i < n && j >= n && j < 2 * n && base.spots[i].base > base.spots[j - n].base) continue;
    if (overlap(solid[i], solid[j])) console.log(`!! пересечение ${i} × ${j}`);
  }
const cb = carBadgeRect(base.carBadge);
if (hit(cb, solid) || !inside(cb)) console.log('!! бирка машины');

// Дороги 240 × 50: по одной в четырёх полосах высоты двора, ближе к середине своей полосы.
const roads: Rect[] = [];
const signs: Rect[] = [];
const block = [...arts, ...badges, carRect(base.car), base.carPad];
const free = (band: number[]) => {
  for (let y = band[0]; y <= band[1] - 50; y += 10)
    for (let x = 20; x <= MAP_W - 260; x += 10) {
      const r = { x0: x, y0: y, x1: x + 240, y1: y + 50 };
      const sign = signRect({ x: x + 120, y: y + 25 });
      if (inside(r) && inside(sign) && !hit(r, block) && !hit(sign, solid) && !hit(r, roads) && !hit(sign, signs) && !roads.some((o) => Math.abs(o.y0 - y) < 200)) return true;
    }
  return false;
};
for (let k = 0; k < 4; k++) {
  // Своя полоса высоты; в ней тесно — где угодно, но не ближе 200 по высоте к другим дорогам.
  const own = [180 + (k * (H - 360)) / 4, 180 + ((k + 1) * (H - 360)) / 4];
  const band = free(own) ? own : [60, H - 60];
  let best: Rect | null = null;
  let bestD = Infinity;
  for (let y = band[0]; y <= band[1] - 50; y += 10)
    for (let x = 20; x <= MAP_W - 260; x += 10) {
      const r = { x0: x, y0: y, x1: x + 240, y1: y + 50 };
      const sign = signRect({ x: x + 120, y: y + 25 });
      if (!inside(r) || !inside(sign) || hit(r, block) || hit(sign, solid) || hit(r, roads) || hit(sign, signs)) continue;
      if (roads.some((o) => Math.abs(o.y0 - y) < 200)) continue;
      const d = Math.abs(y + 25 - (band[0] + band[1]) / 2) + Math.abs(x + 120 - MAP_W / 2) * 0.3 + rnd() * 40;
      if (d < bestD) (bestD = d), (best = r);
    }
  if (!best) throw new Error(`дорога ${k}: нет места`);
  roads.push(best);
  signs.push(signRect({ x: (best.x0 + best.x1) / 2, y: (best.y0 + best.y1) / 2 }));
}
roads.sort((a, b) => a.y0 - b.y0);

// Слоты украшений 60 × 76: разбросаны по свободной земле, не ближе 150 друг к другу.
const slots: [number, number][] = [];
const cands: [number, number][] = [];
for (let b = 90; b <= H - 10; b += 10) for (let x = 30; x <= MAP_W - 30; x += 10) cands.push([x, b]);
for (let i = cands.length - 1; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [cands[i], cands[j]] = [cands[j], cands[i]];
}
const signRects = roads.map((r) => signRect({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 }));
for (const [x, b] of cands) {
  if (slots.length >= 24) break;
  const r = slotRect({ x, base: b });
  if (!inside(r) || hit(r, solid) || hit(r, signRects) || hit(r, [cb])) continue;
  if (slots.some(([sx, sb]) => Math.hypot(sx - x, sb - b) < 150)) continue;
  slots.push([x, b]);
}
if (slots.length < 24) throw new Error(`слотов только ${slots.length}`);

// Фонари: по краям дороги, если там свободно.
const slotRects = slots.map(([x, b]) => slotRect({ x, base: b }));
const lamps = roads.map((r) =>
  [r.x0 + 40, r.x1 - 40]
    .map((x) => ({ x, y: r.y0 + 2 }))
    .filter((p) => inside(lampRect(p)) && !hit(lampRect(p), [...solid, ...slotRects, cb])),
);

const fmt = (o: unknown) => JSON.stringify(o).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ');
console.log(`const ${district.toUpperCase()}_EXTRAS: YardExtras = {`);
console.log(`  roads: ${fmt(roads)},`);
console.log(`  slots: ${fmt(slots)},`);
console.log(`  lamps: ${fmt(lamps)},`);
console.log('};');
