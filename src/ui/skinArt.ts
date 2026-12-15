// Как выглядят скины (этап 11.2): фильтры холста поверх обычных текстур — и картинок, и графики в коде, поэтому
// скины работают в обоих режимах. Детали — отделка (ретро, хром, неон), цвета детали всегда узнаваемы; машина —
// перекраска красного кузова седана; стеллаж — окраска стальных стоек и полок; лампа — абажур и цвет света.
// Список скинов — src/core/skins.ts; где применяются — artLevel.ts (детали, стеллаж, фон с лампой), draw.ts (лампа
// в коде), artWorkshop.ts / workshopArt.ts (машина).

import type { WorldId } from '../levels/worlds';
import type { Ctx } from './paint';

type Px = Uint8ClampedArray;

const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const luma = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;
/** Детерминированный шум 0…1 по координате (зерно ретро-краски). */
const noise = (x: number, y: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// ── Детали ─────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Отделка детали по скину (холст size × size, деталь уже нарисована). color — основной цвет детали `#rrggbb`
 * (неоновое свечение — его цвета). pieces-classic — без изменений.
 */
export function pieceSkin(ctx: Ctx, size: number, skin: string, color: string) {
  if (skin === 'pieces-retro') return retro(ctx, size);
  if (skin === 'pieces-chrome') return chrome(ctx, size);
  if (skin === 'pieces-neon') return neon(ctx, size, color);
}

/** Ретро: выцветшая эмаль — сепия почти наполовину (цвет детали узнаётся), тени приподняты (старая фотография), зерно, темнее по краю. */
function retro(ctx: Ctx, S: number) {
  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const x = (i / 4) % S;
    const y = Math.floor(i / 4 / S);
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    const sr = 0.393 * r + 0.769 * g + 0.189 * b;
    const sg = 0.349 * r + 0.686 * g + 0.168 * b;
    const sb = 0.272 * r + 0.534 * g + 0.131 * b;
    const k = 0.44;
    const lift = 26;
    const grain = (noise(x, y) - 0.5) * 26;
    const edge = 1 - 0.22 * Math.min(1, Math.hypot(x - S / 2, y - S / 2) / (S * 0.48)) ** 3;
    d[i] = (lift + (r * (1 - k) + sr * k) * 0.88 + grain) * edge;
    d[i + 1] = (lift * 0.85 + (g * (1 - k) + sg * k) * 0.86 + grain) * edge;
    d[i + 2] = (lift * 0.6 + (b * (1 - k) + sb * k * 0.8) * 0.8 + grain) * edge;
  }
  ctx.putImageData(img, 0, 0);
}

/** Хром: металл с оттенком цвета детали (цвет — наполовину), зеркальные полосы по яркости, блик наискосок. */
function chrome(ctx: Ctx, S: number) {
  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const l = luma(d[i], d[i + 1], d[i + 2]) / 255;
    const band = (0.5 + 0.5 * Math.cos(l * Math.PI * 3.2)) ** 4;
    const steel = 70 + 170 * l;
    for (let k = 0; k < 3; k++) d[i + k] = (d[i + k] * 0.52 + steel * 0.48) * (0.6 + 0.6 * l) + 255 * band * 0.5;
  }
  ctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createLinearGradient(S * 0.15, S * 0.1, S * 0.75, S * 0.7);
  g.addColorStop(0.38, 'rgba(255,255,255,0)');
  g.addColorStop(0.47, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.53, 'rgba(255,255,255,0.08)');
  g.addColorStop(0.6, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
}

/** Неон: тёмная деталь, контуры светятся цветом детали, вокруг — ореол. */
function neon(ctx: Ctx, S: number, color: string) {
  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  const L = new Float32Array(S * S);
  for (let p = 0; p < S * S; p++) L[p] = (luma(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) * d[p * 4 + 3]) / 255;
  const [nr, ng, nb] = rgbOf(color).map((c) => Math.min(255, c * 0.75 + 255 * 0.3));
  const out = new Uint8ClampedArray(d);
  for (let y = 1; y < S - 1; y++)
    for (let x = 1; x < S - 1; x++) {
      const p = y * S + x;
      if (!d[p * 4 + 3]) continue;
      // Собель по яркости с прозрачностью: края детали и рельеф.
      const gx = L[p - S + 1] + 2 * L[p + 1] + L[p + S + 1] - L[p - S - 1] - 2 * L[p - 1] - L[p + S - 1];
      const gy = L[p + S - 1] + 2 * L[p + S] + L[p + S + 1] - L[p - S - 1] - 2 * L[p - S] - L[p - S + 1];
      const e = Math.min(1, Math.hypot(gx, gy) / 160);
      const i = p * 4;
      const dark = 0.2;
      out[i] = d[i] * dark * 0.6 + 14 + nr * e * 1.3;
      out[i + 1] = d[i + 1] * dark * 0.6 + 12 + ng * e * 1.3;
      out[i + 2] = d[i + 2] * dark * 0.6 + 22 + nb * e * 1.3;
    }
  setPixels(ctx, S, S, out);
  // Ореол: та же деталь, размытая тенью цвета неона, — под деталью.
  const copy = document.createElement('canvas');
  copy.width = copy.height = S;
  copy.getContext('2d')!.drawImage(ctx.canvas, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  ctx.shadowColor = `rgb(${nr},${ng},${nb})`;
  ctx.shadowBlur = S * 0.07;
  ctx.globalAlpha = 0.9;
  ctx.drawImage(copy, 0, 0);
  ctx.restore();
}

function setPixels(ctx: Ctx, w: number, h: number, px: Px) {
  const img = ctx.createImageData(w, h);
  img.data.set(px);
  ctx.putImageData(img, 0, 0);
}

// ── Машина в гараже ────────────────────────────────────────────────────────────────────────────────────────────

/** Покраска седана: оттенок (градусы), множители насыщенности и яркости. car-cherry — заводской красный. */
export const CAR_PAINT: Record<string, { h: number; s: number; v: number } | null> = {
  'car-cherry': null,
  'car-sky': { h: 205, s: 0.85, v: 1.05 },
  'car-mint': { h: 158, s: 0.55, v: 1.12 },
  'car-gold': { h: 44, s: 0.8, v: 1.2 },
};

/** Перекрасить красный кузов (оттенок около красного, насыщенный) — шины, хром, стёкла и салон не меняются. */
export function paintCar(ctx: Ctx, w: number, h: number, skin: string) {
  const p = CAR_PAINT[skin];
  if (!p || !w || !h) return;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i] / 255;
    const g = d[i + 1] / 255;
    const b = d[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const c = max - min;
    if (max < 0.12 || c / max < 0.38 || max !== r) continue;
    let hue = (((g - b) / c) % 6) * 60;
    if (hue < 0) hue += 360;
    if (hue > 16 && hue < 340) continue;
    const s = Math.min(1, (c / max) * p.s);
    const v = Math.min(1, max * p.v);
    const [nr, ng, nb] = hsv(p.h, s, v);
    d[i] = nr;
    d[i + 1] = ng;
    d[i + 2] = nb;
  }
  ctx.putImageData(img, 0, 0);
}

function hsv(h: number, s: number, v: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}

// ── Стеллаж ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Окраска стального стеллажа: цвет краски или хром (null — сталь как есть). */
export const RACK_PAINT: Record<string, string | 'chrome' | null> = {
  'rack-steel': null,
  'rack-red': '#c8372b',
  'rack-blue': '#2f66c4',
  'rack-chrome': 'chrome',
};

/** Перекрасить стойку или полку (холст w × h с картинкой): краска по яркости с бликами стали или хром. */
export function paintRack(ctx: Ctx, w: number, h: number, skin: string) {
  const p = RACK_PAINT[skin];
  if (!p) return;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const t = p === 'chrome' ? null : rgbOf(p);
  const tl = t ? Math.max(1, luma(...t)) : 1;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const l = luma(d[i], d[i + 1], d[i + 2]);
    if (!t) {
      const v = l / 255;
      const band = (0.5 + 0.5 * Math.cos(v * Math.PI * 2.6)) ** 3;
      const c = 255 * (0.3 + 0.62 * v ** 0.8) + band * 60;
      d[i] = c;
      d[i + 1] = c * 1.01;
      d[i + 2] = c * 1.05;
    } else for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, ((t[k] * l) / tl) * 0.82 + l * 0.22);
  }
  ctx.putImageData(img, 0, 0);
}

// ── Лампа ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Лампа: цвет абажура (null — как нарисован; 'chrome' — полированный металл) и цвет света. */
export const LAMP_LOOK: Record<string, { shade: string | 'chrome' | null; light: number | null }> = {
  'lamp-classic': { shade: null, light: null },
  'lamp-red': { shade: '#c0392b', light: 0xffb070 },
  'lamp-search': { shade: 'chrome', light: 0xd8f0ff },
  'lamp-neon': { shade: '#3a1d6a', light: 0xff4fd8 },
};

/** Где на фоне мира (картинка bg/level_<мир>, 864 × 1536) висит лампа: абажур и лампочка. */
export const LAMP_ON_BG: Record<WorldId, { x: number; y: number; w: number; h: number; bulbX: number; bulbY: number }> = {
  garage: { x: 326, y: 36, w: 208, h: 136, bulbX: 430, bulbY: 146 },
  scrapyard: { x: 378, y: 6, w: 106, h: 90, bulbX: 431, bulbY: 80 },
  factory: { x: 366, y: 8, w: 144, h: 136, bulbX: 438, bulbY: 110 },
};

/**
 * Перекрасить абажур (участок холста): тёмные и средние пиксели — в цвет абажура по яркости, яркие (лампочка,
 * отсвет изнутри) не трогаются.
 */
export function paintLampShade(ctx: Ctx, x: number, y: number, w: number, h: number, skin: string) {
  const look = LAMP_LOOK[skin];
  if (!look?.shade) return;
  const img = ctx.getImageData(x, y, w, h);
  const d = img.data;
  const t = look.shade === 'chrome' ? null : rgbOf(look.shade);
  const tl = t ? Math.max(1, luma(...t)) : 1;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const l = luma(d[i], d[i + 1], d[i + 2]);
    // Лампочка и тёплый отсвет — яркие и жёлтые: оставляем.
    if (l > 150 || (d[i] > 170 && d[i + 1] > 120 && d[i + 2] < 120)) continue;
    // Стена, балки и небо вокруг абажура тоже попадают в прямоугольник — они тёплые (красный преобладает), а абажуры
    // на фонах холодные: зелёная эмаль, сине-серый и тёмно-серый металл.
    if (d[i] > Math.max(d[i + 1], d[i + 2]) + 8) continue;
    if (!t) {
      const c = Math.min(255, 40 + l * 1.5);
      d[i] = c;
      d[i + 1] = c;
      d[i + 2] = Math.min(255, c * 1.08);
    } else for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, (t[k] * l * 1.25) / tl);
  }
  ctx.putImageData(img, x, y);
}
