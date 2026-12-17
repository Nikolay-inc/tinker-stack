// Дорога двора мастерской на дворе-картинке (10В.6): одна дорога района, четыре участка от въезда, у каждого своё
// покрытие. Рисуется слоями по всей длине, чтобы покрытие лежало «как в жизни»: колея по земле → щебёночная
// подушка → асфальт поверх неё (щебень остаётся обочиной) → разметка. Края мягкие — пыль и камешки уходят в землю
// картинки, без бордюров и тёмной обводки, поэтому асфальт не выглядит наклейкой на свалке.
// «Завод» (look 'paved'): дорога уже нарисована на картинке — ступени — ямочный ремонт, новый асфальт, разметка.

import type { DistrictId } from '../core/workshopData';
import { rng, type Ctx } from './paint';
import { PATH_W, pathLen, pathPoint, subPath, type Pt } from './workshopLayout';

export type RoadLook = 'dirt' | 'paved';
export const roadLook = (d: DistrictId): RoadLook => (d === 'factory' ? 'paved' : 'dirt');

/** Цвет пыли по краю дороги — тон земли двора. */
const DUST: Record<DistrictId, string> = { garage: '122,98,64', scrapyard: '132,92,54', factory: '60,62,68' };
/** Цвет земли под образцом покрытия в окне дороги. */
export const GROUND: Record<DistrictId, string> = { garage: '#8a7150', scrapyard: '#94693f', factory: '#5d5b5c' };

const tiles = new Map<string, HTMLCanvasElement>();
function tile(name: string, draw: (ctx: Ctx, s: number) => void) {
  let c = tiles.get(name);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 128;
    draw(c.getContext('2d')!, 128);
    tiles.set(name, c);
  }
  return c;
}

/** Камешки на плитке: n штук радиуса r0…r1 из цветов (бесшовно — у края рисуются ещё раз с другой стороны). */
function speckle(ctx: Ctx, s: number, n: number, colors: string[], r0: number, r1: number, seed: number, shadow = false) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * s;
    const y = r() * s;
    const rad = r0 + r() * (r1 - r0);
    const col = colors[Math.floor(r() * colors.length)];
    for (const [dx, dy] of [[0, 0], [-s, 0], [s, 0], [0, -s], [0, s]]) {
      if (shadow) {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(x + dx + rad * 0.3, y + dy + rad * 0.4, rad, rad * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy, rad, rad * 0.8, r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Щебень: тёплый серо-бурый, камешки с тенью и бликом. */
const gravelTile = () =>
  tile('gravel', (ctx, s) => {
    ctx.fillStyle = '#857967';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, 160, ['#9a8e7b', '#6e6556', '#ab9f8b', '#5e564b', '#8f7f69'], 1.6, 3.6, 11, true);
    speckle(ctx, s, 70, ['rgba(255,245,225,0.35)'], 0.5, 1.1, 12);
  });

/** Асфальт: тёплый тёмно-серый (на «Заводе» — холоднее), мелкое зерно и редкие светлые камешки. */
const asphaltTile = (look: RoadLook) =>
  tile(`asphalt_${look}`, (ctx, s) => {
    ctx.fillStyle = look === 'paved' ? '#383a40' : '#4a4540';
    ctx.fillRect(0, 0, s, s);
    const tone = look === 'paved' ? ['#2f3136', '#44464d', '#3c3e44'] : ['#3f3a35', '#56504a', '#443f3a'];
    speckle(ctx, s, 420, tone, 0.6, 1.5, 21);
    speckle(ctx, s, 40, look === 'paved' ? ['#5a5c63'] : ['#6d665c', '#7a7266'], 0.8, 1.6, 22);
  });

/** Ломаная, сдвинутая вбок на off (по нормали влево по ходу). */
export function offsetPath(p: readonly Pt[], off: number): Pt[] {
  return p.map((q, i) => {
    const a = p[Math.max(0, i - 1)];
    const b = p[Math.min(p.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    return [q[0] + (dy / l) * off, q[1] - (dx / l) * off] as Pt;
  });
}

function stroke(ctx: Ctx, p: readonly Pt[], width: number, style: string | CanvasPattern, dash: number[] = [], cap: CanvasLineCap = 'round') {
  if (p.length < 2) return;
  ctx.beginPath();
  p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Мягкий край: несколько полупрозрачных полос всё уже — пыль уходит в землю. */
function halo(ctx: Ctx, p: readonly Pt[], w: number, rgb: string, a: number) {
  for (let k = 0; k < 5; k++) stroke(ctx, p, w + 26 - k * 6, `rgba(${rgb},${a})`);
}

/** Камешки и комья по краям полосы шириной w. */
function edgeStones(ctx: Ctx, p: readonly Pt[], w: number, r: () => number, colors: string[]) {
  const len = pathLen(p);
  for (let d = 0; d < len; d += 5) {
    for (const side of [1, -1]) {
      if (r() > 0.55) continue;
      const q = pathPoint(p, d);
      const off = side * (w / 2 - 4 + r() * 14);
      const rad = 1.2 + r() * 2.6;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(q.x + q.nx * off + 0.8, q.y + q.ny * off + 1, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colors[Math.floor(r() * colors.length)];
      ctx.beginPath();
      ctx.arc(q.x + q.nx * off, q.y + q.ny * off, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Трещины в асфальте: короткие изломы внутри полосы. */
function cracks(ctx: Ctx, p: readonly Pt[], w: number, r: () => number, color: string) {
  const len = pathLen(p);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let d = 20 + r() * 60; d < len - 10; d += 70 + r() * 110) {
    const q = pathPoint(p, d);
    const off = (r() - 0.5) * w * 0.6;
    let x = q.x + q.nx * off;
    let y = q.y + q.ny * off;
    let a = r() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0, n = 3 + Math.floor(r() * 3); k < n; k++) {
      a += (r() - 0.5) * 1.6;
      const l = 6 + r() * 12;
      x += Math.cos(a) * l;
      y += Math.sin(a) * l;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

/** Заплатки ямочного ремонта («Завод», ступень 1): тёмные прямоугольники свежего асфальта с кромкой. */
function patches(ctx: Ctx, p: readonly Pt[], w: number, r: () => number) {
  const len = pathLen(p);
  for (let d = 10 + r() * 30; d < len - 10; d += 34 + r() * 40) {
    const q = pathPoint(p, d);
    const off = (r() - 0.5) * w * 0.5;
    const pw = 18 + r() * 26;
    const ph = 12 + r() * 16;
    ctx.save();
    ctx.translate(q.x + q.nx * off, q.y + q.ny * off);
    ctx.rotate(Math.atan2(-q.nx, q.ny) + (r() - 0.5) * 0.4);
    // Неровный многоугольник свежего асфальта, кромка залита битумом — заплатка, а не мусор на дороге.
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const rr = 0.8 + r() * 0.25;
      ctx[k ? 'lineTo' : 'moveTo']((Math.cos(a) * pw * rr) / 2, (Math.sin(a) * ph * rr) / 2);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(40,42,47,0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(18,18,20,0.45)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Дорога по ломаной p с покрытием участков steps (от начала, равные доли длины) на ctx в координатах ломаной.
 * w — ширина полосы, seed — узор камешков и трещин (свой у каждого участка: покупка одного не меняет другие).
 */
export function paintRoad(ctx: Ctx, p: readonly Pt[], steps: readonly number[], d: DistrictId, w = PATH_W, seed = 7) {
  const look = roadLook(d);
  const n = steps.length;
  const len = pathLen(p);
  const part = (i0: number, i1: number) => subPath(p, (len * i0) / n, (len * i1) / n);
  /** Непрерывные куски участков со ступенью не ниже lvl. */
  const runs = (lvl: number) => {
    const out: Pt[][] = [];
    for (let i = 0; i < n; ) {
      if (steps[i] < lvl) {
        i++;
        continue;
      }
      let j = i;
      while (j + 1 < n && steps[j + 1] >= lvl) j++;
      out.push(part(i, j + 1));
      i = j + 1;
    }
    return out;
  };
  const each = (lvl: number, f: (q: Pt[], r: () => number) => void) => {
    for (let i = 0; i < n; i++) if (steps[i] >= lvl) f(part(i, i + 1), rng(seed * 31 + i * 7 + lvl * 1013));
  };
  const dust = DUST[d];
  const gravel = ctx.createPattern(gravelTile(), 'repeat')!;
  const asphalt = ctx.createPattern(asphaltTile(look), 'repeat')!;
  if (look === 'dirt') {
    // Колея по земле — по всей длине: видно, куда ляжет дорога.
    halo(ctx, p, w * 0.8, dust, 0.05);
    stroke(ctx, p, w * 0.78, `rgba(${dust},0.2)`);
    for (const s of [1, -1]) stroke(ctx, offsetPath(p, s * w * 0.2), 9, 'rgba(55,40,26,0.18)');
    // Щебень (и подушка под асфальтом — он остаётся обочиной).
    for (const q of runs(1)) {
      halo(ctx, q, w + 6, dust, 0.06);
      stroke(ctx, q, w + 8, gravel);
    }
    each(1, (q, r) => edgeStones(ctx, q, w + 8, r, ['#9a8e7b', '#6e6556', '#ab9f8b', '#7d6a52']));
    for (const q of runs(1)) for (const s of [1, -1]) stroke(ctx, offsetPath(q, s * w * 0.22), 10, 'rgba(60,50,40,0.16)');
    // Асфальт: уже щебня, по краю — пыль, посередине — накатанные колёсами полосы.
    for (const q of runs(2)) {
      stroke(ctx, q, w - 10, asphalt);
      // Лёгкий налёт пыли двора по всему асфальту — тон под землю картинки, по краю пыли больше.
      stroke(ctx, q, w - 10, `rgba(${dust},0.12)`);
      for (const s of [1, -1]) stroke(ctx, offsetPath(q, s * (w / 2 - 9)), 9, `rgba(${dust},0.3)`);
      for (const s of [1, -1]) stroke(ctx, offsetPath(q, s * w * 0.2), 12, 'rgba(255,240,215,0.05)');
    }
    each(2, (q, r) => cracks(ctx, q, w - 10, r, 'rgba(24,20,17,0.5)'));
  } else {
    // «Завод»: дорога нарисована на картинке; ямочный ремонт → новый асфальт (уже нарисованной — её края и
    // жёлтая линия остаются видны) → разметка.
    each(1, (q, r) => patches(ctx, q, w - 10, r));
    for (const q of runs(2)) {
      stroke(ctx, q, w + 4, 'rgba(20,22,26,0.18)');
      stroke(ctx, q, w - 4, asphalt);
    }
  }
  // Разметка: пунктир посередине и бледные линии по краям асфальта.
  for (const q of runs(3)) {
    stroke(ctx, q, 6, 'rgba(240,230,200,0.85)', [30, 26], 'butt');
    if (look === 'dirt') for (const s of [1, -1]) stroke(ctx, offsetPath(q, s * (w / 2 - 16)), 3, 'rgba(236,226,196,0.4)');
  }
}

/** Последняя текстура дороги района — старую убираем при покупке (большой холст). */
const lastKey = new Map<string, string>();

/** Текстура дороги двора с покрытием участков steps; customData — левый верхний угол на карте. */
export function yardRoadKey(scene: Phaser.Scene, d: DistrictId, p: readonly Pt[], steps: readonly number[]): string {
  const key = `ws_yroad_${d}_${steps.join('')}`;
  if (scene.textures.exists(key)) return key;
  const prev = lastKey.get(d);
  if (prev && scene.textures.exists(prev)) scene.textures.remove(prev);
  lastKey.set(d, key);
  const pad = PATH_W;
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  const x0 = Math.floor(Math.min(...xs) - pad);
  const y0 = Math.floor(Math.min(...ys) - pad);
  const t = scene.textures.createCanvas(key, Math.ceil(Math.max(...xs) + pad - x0), Math.ceil(Math.max(...ys) + pad - y0))!;
  t.customData = { x: x0, y: y0 };
  const ctx = t.getContext();
  ctx.translate(-x0, -y0);
  paintRoad(ctx, p, steps, d);
  t.refresh();
  return key;
}

/** Образец покрытия для окна дороги: кусок дороги поперёк земли двора (w × h). */
export function roadSampleKey(scene: Phaser.Scene, d: DistrictId, step: number, w: number, h: number): string {
  const key = `ws_yroad_sample_${d}_${step}_${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, w, h)!;
  const ctx = t.getContext();
  ctx.fillStyle = GROUND[d];
  ctx.fillRect(0, 0, w, h);
  const r = rng(5);
  for (let i = 0; i < (w * h) / 60; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,240,210,0.07)';
    ctx.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3);
  }
  // «Завод»: под образцом — старая нарисованная дорога (тёмный асфальт с жёлтой линией по краю).
  const k = h / 175;
  const line: Pt[] = [
    [-20, h / 2],
    [w + 20, h / 2],
  ];
  if (roadLook(d) === 'paved') {
    stroke(ctx, line, PATH_W * k + 14, '#45474d', [], 'butt');
    stroke(ctx, offsetPath(line, -(PATH_W * k) / 2 - 4), 4, 'rgba(230,180,60,0.85)', [], 'butt');
  }
  ctx.save();
  ctx.scale(k, k);
  paintRoad(
    ctx,
    line.map(([x, y]) => [x / k, y / k] as Pt),
    [step],
    d,
  );
  ctx.restore();
  t.refresh();
  return key;
}
