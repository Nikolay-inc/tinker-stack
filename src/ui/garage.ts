// Гараж, нарисованный в коде: кирпичная стена, перфопанель с инструментами, календарь, часы,
// бетонный пол, ретро-седан, лампа с конусом света и деревянный стеллаж с полками.
// Фон — заглушка прототипа: его можно заменить картинкой, не трогая игру (текстура 'bg').
// Машина — собирательный седан 70-х, без марок и логотипов.

import Phaser from 'phaser';
import { H, W } from './theme';
import type { BoardLayout } from './layout';
import { POST } from './layout';

type Ctx = CanvasRenderingContext2D;
type G = Phaser.GameObjects.Graphics;

/** Фон рисуется выше и ниже поля 1080×1920 — чтобы на вытянутых телефонах не растягивать его. */
export const BG_EXTRA = 240;
export const BG_H = H + BG_EXTRA * 2;
/** Где висит лампа (точка подвеса над экраном и длина шнура до плафона). */
export const LAMP = { x: 300, y: -110 };

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Фон

export function drawGarage(ctx: Ctx) {
  ctx.save();
  ctx.translate(0, BG_EXTRA);
  const top = -BG_EXTRA;
  const floorY = 1630;
  const rnd = rng(11);

  // Кирпичная стена.
  ctx.fillStyle = '#2e1a12';
  ctx.fillRect(0, top, W, floorY - top);
  const bw = 108;
  const bh = 48;
  for (let row = 0, y = top; y < floorY; row++, y += bh) {
    const shift = row % 2 ? bw / 2 : 0;
    for (let x = -shift; x < W; x += bw) {
      const t = rnd();
      const r = 118 + Math.round(t * 34);
      const g = 62 + Math.round(t * 18);
      const b = 42 + Math.round(rnd() * 12);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      roundRect(ctx, x + 3, y + 3, bw - 6, bh - 6, 4);
      ctx.fill();
      // Фактура: светлый верх, тёмный низ, редкие сколы.
      ctx.fillStyle = 'rgba(255,220,180,0.08)';
      ctx.fillRect(x + 5, y + 5, bw - 10, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x + 5, y + bh - 12, bw - 10, 6);
      if (rnd() > 0.85) {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath();
        ctx.arc(x + 10 + rnd() * (bw - 20), y + 10 + rnd() * (bh - 20), 3 + rnd() * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Стена темнее к верху и к полу — глубина.
  const shade = ctx.createLinearGradient(0, top, 0, floorY);
  shade.addColorStop(0, 'rgba(10,5,2,0.55)');
  shade.addColorStop(0.35, 'rgba(10,5,2,0.1)');
  shade.addColorStop(0.8, 'rgba(10,5,2,0.2)');
  shade.addColorStop(1, 'rgba(10,5,2,0.6)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, top, W, floorY - top);

  drawPegboard(ctx, 14, 560, 160, 600);
  drawCalendar(ctx, 872, 560, 180, 270);
  drawClock(ctx, 962, 980, 64);

  // Плинтус и бетонный пол с пятнами масла.
  ctx.fillStyle = '#1c120c';
  ctx.fillRect(0, floorY - 14, W, 20);
  const floor = ctx.createLinearGradient(0, floorY, 0, H + BG_EXTRA);
  floor.addColorStop(0, '#5a4c40');
  floor.addColorStop(1, '#2a221c');
  ctx.fillStyle = floor;
  ctx.fillRect(0, floorY + 6, W, H + BG_EXTRA - floorY);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 3;
  for (const x of [180, 520, 860]) {
    ctx.beginPath();
    ctx.moveTo(x, floorY + 6);
    ctx.lineTo(x + (x - 540) * 0.6, H + BG_EXTRA);
    ctx.stroke();
  }
  for (const [x, y, rx] of [
    [150, 1760, 90],
    [820, 1840, 120],
    [520, 1980, 70],
  ]) {
    ctx.fillStyle = 'rgba(10,8,6,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Тёплое пятно света от лампы и виньетка.
  const lampY = LAMP.y + 260;
  const pool = ctx.createRadialGradient(LAMP.x, lampY, 40, LAMP.x + 120, lampY + 500, 1300);
  pool.addColorStop(0, 'rgba(255,196,120,0.30)');
  pool.addColorStop(0.45, 'rgba(255,170,90,0.10)');
  pool.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, top, W, H + BG_EXTRA * 2);
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, top, W, H + BG_EXTRA * 2);
  ctx.restore();
}

function steel(ctx: Ctx, x0: number, x1: number) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, '#6f757b');
  g.addColorStop(0.45, '#e2e5e8');
  g.addColorStop(1, '#7d838a');
  return g;
}

function drawPegboard(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, x + 6, y + 10, w, h, 8);
  ctx.fill();
  ctx.fillStyle = '#a77a4c';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = '#6e4a2a';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = 'rgba(40,24,12,0.6)';
  for (let yy = y + 20; yy < y + h - 10; yy += 28) for (let xx = x + 18; xx < x + w - 10; xx += 28) {
    ctx.beginPath();
    ctx.arc(xx, yy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Гаечный ключ.
  const kx = x + 46;
  ctx.fillStyle = steel(ctx, kx - 10, kx + 10);
  roundRect(ctx, kx - 9, y + 70, 18, 230, 8);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(kx, y + 64, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a77a4c';
  ctx.fillRect(kx - 9, y + 32, 18, 34);
  ctx.fillStyle = steel(ctx, kx - 20, kx + 20);
  ctx.beginPath();
  ctx.arc(kx, y + 304, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a77a4c';
  ctx.beginPath();
  ctx.arc(kx, y + 304, 9, 0, Math.PI * 2);
  ctx.fill();
  // Молоток.
  const hx = x + 116;
  ctx.fillStyle = '#b8834b';
  roundRect(ctx, hx - 8, y + 70, 16, 250, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(hx + 2, y + 74, 4, 240);
  ctx.fillStyle = steel(ctx, hx - 40, hx + 40);
  roundRect(ctx, hx - 38, y + 46, 76, 34, 6);
  ctx.fill();
  // Отвёртка.
  const sx = x + 84;
  ctx.fillStyle = steel(ctx, sx - 4, sx + 4);
  ctx.fillRect(sx - 4, y + 380, 8, 120);
  ctx.fillStyle = '#c4382b';
  roundRect(ctx, sx - 16, y + 500, 32, 80, 12);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(sx - 9, y + 508, 5, 62);
  // Крючки.
  ctx.fillStyle = '#3a2a1c';
  for (const [px, py] of [
    [kx, y + 30],
    [hx, y + 40],
    [sx, y + 372],
  ])
    ctx.fillRect(px - 3, py - 6, 6, 12);
}

function drawCalendar(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x + 6, y + 10, w, h);
  ctx.fillStyle = '#efe4c8';
  ctx.fillRect(x, y, w, h);
  // Картинка: небо, дорога и машина.
  const ph = h * 0.48;
  const sky = ctx.createLinearGradient(0, y + 16, 0, y + 16 + ph);
  sky.addColorStop(0, '#8fb8c8');
  sky.addColorStop(1, '#e8cf9c');
  ctx.fillStyle = sky;
  ctx.fillRect(x + 10, y + 16, w - 20, ph);
  ctx.fillStyle = '#6d6a5e';
  ctx.fillRect(x + 10, y + 16 + ph * 0.78, w - 20, ph * 0.22);
  drawCar(ctx, x + 18, y + 16 + ph * 0.36, 0.16, '#b8432f');
  // Сетка дней.
  ctx.fillStyle = '#8a6a4d';
  for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
    ctx.fillStyle = c === 6 ? '#b8432f' : '#8a6a4d';
    ctx.fillRect(x + 16 + c * 22, y + 32 + ph + r * 26, 14, 12);
  }
  // Пружина и гвоздик.
  ctx.fillStyle = '#3a2a1c';
  for (let i = 0; i < 8; i++) ctx.fillRect(x + 14 + i * 21, y - 6, 4, 16);
  ctx.fillStyle = '#9a9ea3';
  ctx.beginPath();
  ctx.arc(x + w / 2, y - 14, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawClock(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(cx + 5, cy + 8, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2d2a26';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2e6c9';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2a1c';
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    ctx.lineWidth = i % 3 ? 2 : 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14));
    ctx.lineTo(cx + Math.cos(a) * (r - 22), cy + Math.sin(a) * (r - 22));
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + r * 0.32, cy - r * 0.3);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx - r * 0.1, cy - r * 0.58);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

// ---------------------------------------------------------------------------
// Ретро-седан (вид сбоку). Локальные координаты: 900 × 340, низ колёс — y ≈ 330.

export const CAR_W = 920;
export const CAR_H = 350;

export function drawCar(ctx: Ctx, ox: number, oy: number, s: number, body = '#d8c08c') {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  // Тень.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(455, 326, 430, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  // Крыша и стёкла.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(228, 156);
  ctx.lineTo(300, 72);
  ctx.quadraticCurveTo(306, 64, 318, 64);
  ctx.lineTo(600, 64);
  ctx.quadraticCurveTo(612, 64, 618, 72);
  ctx.lineTo(694, 156);
  ctx.closePath();
  ctx.fill();
  const glass = ctx.createLinearGradient(0, 80, 0, 150);
  glass.addColorStop(0, '#24323b');
  glass.addColorStop(1, '#6c8794');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(256, 150);
  ctx.lineTo(316, 80);
  ctx.lineTo(450, 80);
  ctx.lineTo(450, 150);
  ctx.closePath();
  ctx.moveTo(470, 150);
  ctx.lineTo(470, 80);
  ctx.lineTo(598, 80);
  ctx.lineTo(662, 150);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(340, 80);
  ctx.lineTo(372, 80);
  ctx.lineTo(320, 150);
  ctx.lineTo(288, 150);
  ctx.closePath();
  ctx.moveTo(520, 80);
  ctx.lineTo(540, 80);
  ctx.lineTo(494, 150);
  ctx.lineTo(474, 150);
  ctx.closePath();
  ctx.fill();
  // Кузов.
  const g = ctx.createLinearGradient(0, 150, 0, 268);
  g.addColorStop(0, '#fff3d6');
  g.addColorStop(0.12, body);
  g.addColorStop(1, shadeColor(body, -0.35));
  ctx.fillStyle = g;
  roundRect(ctx, 28, 150, 856, 116, 20);
  ctx.fill();
  ctx.strokeStyle = shadeColor(body, -0.5);
  ctx.lineWidth = 3;
  ctx.stroke();
  // Хромированный молдинг, двери, ручки.
  ctx.fillStyle = '#ece8dc';
  ctx.fillRect(40, 186, 832, 6);
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 3;
  for (const x of [292, 460, 626]) {
    ctx.beginPath();
    ctx.moveTo(x, 152);
    ctx.lineTo(x, 258);
    ctx.stroke();
  }
  ctx.fillStyle = '#d9d6cc';
  ctx.fillRect(410, 200, 34, 8);
  ctx.fillRect(578, 200, 34, 8);
  // Колёсные арки и колёса.
  for (const wx of [200, 712]) {
    ctx.fillStyle = '#140e0b';
    ctx.beginPath();
    ctx.arc(wx, 266, 72, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1614';
    ctx.beginPath();
    ctx.arc(wx, 266, 62, 0, Math.PI * 2);
    ctx.fill();
    const rim = ctx.createRadialGradient(wx - 10, 256, 4, wx, 266, 38);
    rim.addColorStop(0, '#ffffff');
    rim.addColorStop(0.6, '#c4c8cc');
    rim.addColorStop(1, '#6e747a');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(wx, 266, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a6066';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.4;
      ctx.beginPath();
      ctx.arc(wx + Math.cos(a) * 20, 266 + Math.sin(a) * 20, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Бамперы, фара, фонарь.
  ctx.fillStyle = '#e4e1d8';
  roundRect(ctx, 866, 206, 34, 22, 8);
  ctx.fill();
  roundRect(ctx, 10, 206, 34, 22, 8);
  ctx.fill();
  const lamp = ctx.createRadialGradient(876, 176, 2, 876, 176, 18);
  lamp.addColorStop(0, '#fffbe6');
  lamp.addColorStop(1, '#f2c75a');
  ctx.fillStyle = lamp;
  ctx.beginPath();
  ctx.arc(876, 176, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b3261e';
  roundRect(ctx, 30, 166, 14, 24, 4);
  ctx.fill();
  ctx.restore();
}

/** Темнее/светлее на долю amount (−1…1). */
function shadeColor(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ---------------------------------------------------------------------------
// Лампа (шнур, эмалированный плафон, лампочка) и конус света.

export const LAMP_TEX = { w: 220, h: 330, bulbY: 268 };

export function drawLamp(ctx: Ctx) {
  const cx = LAMP_TEX.w / 2;
  ctx.strokeStyle = '#1e1612';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, 180);
  ctx.stroke();
  ctx.fillStyle = '#2b2622';
  ctx.fillRect(cx - 12, 176, 24, 22);
  const shade = ctx.createLinearGradient(20, 0, 200, 0);
  shade.addColorStop(0, '#2c4434');
  shade.addColorStop(0.45, '#5f8a6c');
  shade.addColorStop(1, '#263b2d');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(cx - 42, 196);
  ctx.lineTo(cx + 42, 196);
  ctx.lineTo(cx + 102, 258);
  ctx.lineTo(cx - 102, 258);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#efe6cc';
  ctx.beginPath();
  ctx.ellipse(cx, 258, 102, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  const bulb = ctx.createRadialGradient(cx, LAMP_TEX.bulbY, 2, cx, LAMP_TEX.bulbY, 30);
  bulb.addColorStop(0, '#ffffff');
  bulb.addColorStop(0.5, '#ffe7a6');
  bulb.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = bulb;
  ctx.beginPath();
  ctx.arc(cx, LAMP_TEX.bulbY, 30, 0, Math.PI * 2);
  ctx.fill();
}

export const CONE_TEX = { w: 900, h: 1400 };

/** Мягкий конус: несколько наложенных трапеций с малой прозрачностью — без размытия canvas. */
export function drawCone(ctx: Ctx) {
  const { w, h } = CONE_TEX;
  const cx = w / 2;
  for (let k = 0; k < 9; k++) {
    const top = 60 + k * 6;
    const bottom = 180 + k * 34;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,214,150,0.07)');
    g.addColorStop(0.6, 'rgba(255,190,110,0.025)');
    g.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - top, 0);
    ctx.lineTo(cx + top, 0);
    ctx.lineTo(cx + bottom, h);
    ctx.lineTo(cx - bottom, h);
    ctx.closePath();
    ctx.fill();
  }
}

// ---------------------------------------------------------------------------
// Стеллаж: фанерный щит на стене, стойка слева и полки, открытые справа.

export function drawRack(g: G, L: BoardLayout) {
  const { rackLeft, rackRight, rackTop, rackBottom } = L;
  const w = rackRight - rackLeft;
  const h = rackBottom - rackTop;
  g.clear();
  // Тень и фанерный щит.
  g.fillStyle(0x000000, 0.35);
  g.fillRoundedRect(rackLeft + 8, rackTop + 14, w, h, 14);
  g.fillStyle(0x3b2719, 1);
  g.fillRoundedRect(rackLeft, rackTop, w, h, 14);
  g.fillStyle(0x4a3220, 1);
  g.fillRoundedRect(rackLeft + 8, rackTop + 8, w - 16, h - 16, 10);
  // Волокна фанеры.
  const rnd = rng(5);
  for (let i = 0; i < 26; i++) {
    const y = rackTop + 12 + rnd() * (h - 24);
    g.fillStyle(rnd() > 0.5 ? 0x000000 : 0xffe0b0, 0.05 + rnd() * 0.04);
    g.fillRect(rackLeft + 12, y, w - 24, 2 + rnd() * 3);
  }
  // Шурупы по углам щита.
  g.fillStyle(0xc9b38a, 1);
  for (const [x, y] of [
    [rackLeft + 18, rackTop + 18],
    [rackRight - 18, rackTop + 18],
    [rackLeft + 18, rackBottom - 18],
    [rackRight - 18, rackBottom - 18],
  ])
    g.fillCircle(x, y, 6);
  // Стойка слева.
  g.fillStyle(0x5e3a1c, 1);
  g.fillRoundedRect(rackLeft - 4, rackTop - 18, POST + 8, h + 36, 8);
  g.fillStyle(0x9a6233, 1);
  g.fillRoundedRect(rackLeft, rackTop - 14, POST, h + 28, 6);
  g.fillStyle(0xc88a4e, 1);
  g.fillRect(rackLeft + 5, rackTop - 10, 5, h + 20);
}

/**
 * Доска одной полки (в своих координатах: x = 0 — центр доски, y = 0 — верх доски).
 * Слева — упор: эта сторона закрыта, детали стоят к нему вплотную. Правый край открыт.
 */
export function drawPlank(g: G, width: number, stopH: number) {
  const x0 = -width / 2;
  g.clear();
  // Упор слева.
  g.fillStyle(0x000000, 0.3);
  g.fillRoundedRect(x0 + 4, -stopH + 4, 16, stopH, 4);
  g.fillStyle(0x7a4a24, 1);
  g.fillRoundedRect(x0, -stopH, 16, stopH + 4, 4);
  g.fillStyle(0xd9a066, 1);
  g.fillRoundedRect(x0 + 3, -stopH + 2, 5, stopH - 2, 2);
  g.fillStyle(0x000000, 0.35);
  g.fillRoundedRect(x0, 8, width + 10, 24, 6);
  // Кронштейны под полкой.
  g.fillStyle(0x2f2a26, 1);
  for (const x of [x0 + 40, x0 + width - 50]) {
    g.fillTriangle(x, 18, x + 14, 18, x, 52);
    g.fillRect(x, 18, 6, 34);
  }
  g.fillStyle(0x7a4a24, 1);
  g.fillRoundedRect(x0, 0, width, 22, 5);
  g.fillStyle(0xd9a066, 1);
  g.fillRoundedRect(x0, -2, width, 8, 4);
  g.fillStyle(0x000000, 0.18);
  for (const x of [x0 + width * 0.3, x0 + width * 0.62]) g.fillRect(x, 8, 2, 12);
}
