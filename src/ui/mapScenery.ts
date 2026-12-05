// Декорации трассы (этап 2.3), всё рисуется в коде на canvas: земля трёх участков (плитки для TileSprite)
// и предметы вдоль дороги. Гаражная улица — кирпич, фонари, гаражи; свалка — горы шин, кран, забор из сетки;
// завод — цеха, трубы, прожекторы. Где что стоит — sceneryPlan в mapLayout.ts.
// Точка опоры предмета — середина низа; «смотрит» влево (на дорогу, если стоит справа), слева — зеркалится.

import Phaser from 'phaser';
import { PROP_SIZE, type PropKind, type Zone } from './mapLayout';

type Ctx = CanvasRenderingContext2D;

/** Плитка земли участка (256×256, бесшовная). */
export const GROUND_TILE = 256;
export const groundKey = (z: Zone) => `map_ground_${z}`;
export const propKey = (k: PropKind) => `map_${k}`;

/** Где у фонаря и прожектора светящаяся головка — от точки опоры, для неотзеркаленного предмета. */
export const LIGHT_AT: Partial<Record<PropKind, { x: number; y: number }>> = {
  lamp: { x: -21, y: -214 },
  floodlight: { x: -33, y: -243 },
};

export function createMapTextures(scene: Phaser.Scene) {
  tex(scene, groundKey('garage'), GROUND_TILE, GROUND_TILE, groundGarage);
  tex(scene, groundKey('scrapyard'), GROUND_TILE, GROUND_TILE, groundScrap);
  tex(scene, groundKey('factory'), GROUND_TILE, GROUND_TILE, groundFactory);
  const draw: Record<PropKind, (ctx: Ctx, w: number, h: number) => void> = {
    garage: drawGarageBox,
    lamp: drawStreetLamp,
    wall: drawBrickWall,
    tyres: drawTyres,
    crane: drawCrane,
    fence: drawFence,
    workshop: drawWorkshop,
    pipes: drawPipes,
    floodlight: drawFloodlight,
  };
  for (const k of Object.keys(draw) as PropKind[]) {
    const { w, h } = PROP_SIZE[k];
    tex(scene, propKey(k), w, h, (ctx) => draw[k](ctx, w, h));
  }
  tex(scene, 'map_beam', 220, 260, drawBeam);
}

function tex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h)!;
  draw(t.getContext());
  t.refresh();
}

/** Повторяемый «случайный» ряд — одна и та же картинка при каждом запуске. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Точка с переносом через край плитки — чтобы плитка была бесшовной. */
function wrapDot(ctx: Ctx, x: number, y: number, r: number) {
  const T = GROUND_TILE;
  for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function shadow(ctx: Ctx, w: number, h: number, rw = 0.46) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(w / 2, h - 7, w * rw, 7, 0, 0, Math.PI * 2);
  ctx.fill();
}

function bricks(ctx: Ctx, x: number, y: number, w: number, h: number, bw: number, bh: number, colors: string[], mortar: string, seed: number) {
  const r = rng(seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = mortar;
  ctx.fillRect(x, y, w, h);
  for (let row = 0; row * bh < h; row++) {
    const off = row % 2 ? -bw / 2 : 0;
    for (let bx = off; bx < w; bx += bw) {
      ctx.fillStyle = colors[Math.floor(r() * colors.length)];
      ctx.fillRect(x + bx + 1.5, y + row * bh + 1.5, bw - 3, bh - 3);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Земля

function groundGarage(ctx: Ctx) {
  // Старая кирпичная мостовая, притушенная, чтобы дорога и кружки читались лучше.
  bricks(ctx, 0, 0, GROUND_TILE, GROUND_TILE, 64, 32, ['#3d2619', '#41281a', '#38231a', '#442a1b', '#3a2418'], '#2b1a11', 7);
  const r = rng(11);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < 6; i++) wrapDot(ctx, r() * 256, r() * 256, 10 + r() * 18);
}

function groundScrap(ctx: Ctx) {
  // Утоптанная земля: камешки, пятна масла.
  ctx.fillStyle = '#3a3123';
  ctx.fillRect(0, 0, GROUND_TILE, GROUND_TILE);
  const r = rng(23);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.06})`;
    wrapDot(ctx, r() * 256, r() * 256, 10 + r() * 16);
  }
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(120,104,80,0.45)' : 'rgba(20,16,10,0.4)';
    wrapDot(ctx, r() * 256, r() * 256, 1.5 + r() * 3.5);
  }
}

function groundFactory(ctx: Ctx) {
  // Бетонные плиты со швами и мелкой крошкой.
  ctx.fillStyle = '#2a2f35';
  ctx.fillRect(0, 0, GROUND_TILE, GROUND_TILE);
  const r = rng(37);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.015 + r() * 0.03})`;
    ctx.fillRect((i % 2) * 128, Math.floor(i / 2) * 128, 128, 128);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 4;
  for (const v of [0, 128, 256]) {
    ctx.beginPath();
    ctx.moveTo(v, 0);
    ctx.lineTo(v, 256);
    ctx.moveTo(0, v);
    ctx.lineTo(256, v);
    ctx.stroke();
  }
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.25)';
    wrapDot(ctx, r() * 256, r() * 256, 1 + r() * 2.5);
  }
}

// ---------------------------------------------------------------------------
// Гаражная улица

function drawGarageBox(ctx: Ctx, w: number, h: number) {
  shadow(ctx, w, h, 0.5);
  // Кирпичные стены и плоская крыша с козырьком.
  bricks(ctx, 12, 46, w - 24, h - 56, 30, 15, ['#8a4630', '#7d3f2b', '#93503a', '#743a27'], '#4a2a1c', 3);
  ctx.fillStyle = '#2f2a27';
  ctx.fillRect(2, 28, w - 4, 22);
  ctx.fillStyle = '#45403b';
  ctx.fillRect(2, 28, w - 4, 6);
  // Подъёмные ворота.
  const dx = 46;
  const dw = w - 92;
  const dy = 92;
  ctx.fillStyle = '#9aa1a6';
  ctx.fillRect(dx, dy, dw, h - 10 - dy);
  for (let y = dy + 8; y < h - 12; y += 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(dx, y, dw, 3);
  }
  ctx.fillStyle = '#5b6166';
  ctx.fillRect(dx - 5, dy - 6, dw + 10, 7);
  ctx.fillRect(w / 2 - 14, h - 26, 28, 5);
  // Табличка над воротами — номер уровня пишет сцена.
  ctx.fillStyle = '#f2e3b0';
  ctx.fillRect(w / 2 - 34, 56, 68, 28);
  ctx.strokeStyle = '#3b2414';
  ctx.lineWidth = 3;
  ctx.strokeRect(w / 2 - 34, 56, 68, 28);
}

function drawStreetLamp(ctx: Ctx, w: number, h: number) {
  shadow(ctx, w, h, 0.3);
  const px = w - 18;
  // Столб с основанием и изогнутый кронштейн к дороге (влево).
  ctx.fillStyle = '#26221f';
  ctx.fillRect(px - 9, h - 22, 18, 14);
  ctx.fillStyle = '#3a3531';
  ctx.fillRect(px - 4, 40, 8, h - 56);
  ctx.strokeStyle = '#3a3531';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(px, 48);
  ctx.quadraticCurveTo(px, 22, px - 22, 22);
  ctx.lineTo(px - 38, 22);
  ctx.stroke();
  // Плафон и тёплая лампа.
  ctx.fillStyle = '#2b2622';
  ctx.beginPath();
  ctx.moveTo(px - 52, 30);
  ctx.lineTo(px - 24, 30);
  ctx.lineTo(px - 30, 20);
  ctx.lineTo(px - 46, 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.ellipse(px - 38, 32, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBrickWall(ctx: Ctx, w: number, h: number) {
  shadow(ctx, w, h, 0.48);
  bricks(ctx, 6, 22, w - 12, h - 30, 28, 14, ['#7d3f2b', '#8a4630', '#6f3826', '#93503a'], '#43261a', 5);
  ctx.fillStyle = '#9b8f80';
  ctx.fillRect(2, 14, w - 4, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(2, 14, w - 4, 3);
  // Объявление на стене.
  ctx.fillStyle = '#e9dcc0';
  ctx.fillRect(w * 0.58, 36, 34, 26);
  ctx.fillStyle = 'rgba(59,36,20,0.6)';
  ctx.fillRect(w * 0.58 + 6, 42, 22, 3);
  ctx.fillRect(w * 0.58 + 6, 49, 16, 3);
}

// ---------------------------------------------------------------------------
// Свалка

function tyre(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = '#16130f';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2c2721';
  ctx.lineWidth = 3;
  for (let a = 0; a < 12; a++) {
    const t = (a / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(t) * r * 0.78, y + Math.sin(t) * r * 0.78);
    ctx.lineTo(x + Math.cos(t) * r * 0.97, y + Math.sin(t) * r * 0.97);
    ctx.stroke();
  }
  ctx.fillStyle = '#5d5952';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#26221d';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
}

function drawTyres(ctx: Ctx, w: number, h: number) {
  shadow(ctx, w, h, 0.48);
  // Пирамида 4 – 3 – 1.
  const r = 23;
  const base = h - 8 - r;
  for (let i = 0; i < 4; i++) tyre(ctx, w / 2 + (i - 1.5) * r * 1.62, base, r);
  for (let i = 0; i < 3; i++) tyre(ctx, w / 2 + (i - 1) * r * 1.62, base - r * 1.45, r);
  tyre(ctx, w / 2 - r * 0.3, base - r * 2.9, r);
  // Ржавый колпак, прислонённый сбоку.
  ctx.fillStyle = '#9c6a3c';
  ctx.beginPath();
  ctx.ellipse(w - 22, h - 22, 14, 16, 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawCrane(ctx: Ctx, w: number, h: number) {
  shadow(ctx, w, h, 0.3);
  const tx = w - 60;
  const yellow = '#e3a72f';
  const dark = '#7a5418';
  // Башня-ферма.
  ctx.strokeStyle = yellow;
  ctx.lineWidth = 6;
  ctx.strokeRect(tx - 14, 60, 28, h - 74);
  ctx.lineWidth = 3;
  for (let y = 60; y < h - 20; y += 28) {
    ctx.beginPath();
    ctx.moveTo(tx - 14, y);
    ctx.lineTo(tx + 14, y + 28);
    ctx.moveTo(tx + 14, y);
    ctx.lineTo(tx - 14, y + 28);
    ctx.stroke();
  }
  ctx.fillStyle = '#3d3a36';
  ctx.fillRect(tx - 30, h - 20, 60, 14);
  // Стрела влево и противовес вправо.
  ctx.strokeStyle = yellow;
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 40, tx - 4, 18);
  ctx.lineWidth = 2.5;
  for (let x = 10; x < tx; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 58);
    ctx.lineTo(x + 11, 40);
    ctx.lineTo(x + 22, 58);
    ctx.stroke();
  }
  ctx.fillStyle = yellow;
  ctx.fillRect(tx, 40, w - tx - 4, 14);
  ctx.fillStyle = '#4a4744';
  ctx.fillRect(w - 34, 54, 30, 30);
  // Кабина и вершина.
  ctx.fillStyle = yellow;
  ctx.fillRect(tx - 22, 62, 44, 34);
  ctx.fillStyle = '#9fd0e0';
  ctx.fillRect(tx - 16, 68, 20, 16);
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tx, 8);
  ctx.lineTo(tx, 40);
  ctx.moveTo(tx, 10);
  ctx.lineTo(24, 42);
  ctx.moveTo(tx, 10);
  ctx.lineTo(w - 10, 42);
  ctx.stroke();
  // Трос с крюком-магнитом.
  const hx = 40;
  ctx.strokeStyle = '#1d1a17';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hx, 58);
  ctx.lineTo(hx, 200);
  ctx.stroke();
  ctx.fillStyle = '#55504a';
  ctx.beginPath();
  ctx.ellipse(hx, 210, 26, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(hx - 26, 206, 52, 6);
}

function drawFence(ctx: Ctx, w: number, h: number) {
  shadow(ctx, w, h, 0.48);
  const top = 22;
  const bottom = h - 12;
  // Сетка-рабица ромбами.
  ctx.save();
  ctx.beginPath();
  ctx.rect(12, top, w - 24, bottom - top);
  ctx.clip();
  ctx.strokeStyle = 'rgba(170,176,180,0.55)';
  ctx.lineWidth = 1.6;
  for (let x = -bottom; x < w + bottom; x += 13) {
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + (bottom - top), bottom);
    ctx.moveTo(x, bottom);
    ctx.lineTo(x + (bottom - top), top);
    ctx.stroke();
  }
  ctx.restore();
  // Столбы, верхняя проволока и колючка.
  ctx.fillStyle = '#6d7377';
  for (const x of [10, w / 2, w - 10]) ctx.fillRect(x - 4, top - 10, 8, bottom - top + 12);
  ctx.strokeStyle = '#8c9296';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(10, top);
  ctx.lineTo(w - 10, top);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 14; x < w - 14; x += 8) {
    ctx.moveTo(x, top - 8 + ((x / 8) % 2) * 4);
    ctx.lineTo(x + 8, top - 4 - ((x / 8) % 2) * 4);
  }
  ctx.stroke();
  // Табличка «осторожно».
  ctx.fillStyle = '#e3a72f';
  ctx.fillRect(w * 0.27 - 14, 48, 28, 22);
  ctx.fillStyle = '#2b2116';
  ctx.fillRect(w * 0.27 - 2, 52, 4, 9);
  ctx.fillRect(w * 0.27 - 2, 63, 4, 4);
}

// ---------------------------------------------------------------------------
// Завод

function drawWorkshop(ctx: Ctx, w: number, h: number) {
  shadow(ctx, w, h, 0.5);
  const top = 90;
  // Труба с красно-белыми полосами.
  const cx = w - 40;
  for (let y = 8, k = 0; y < top; y += 16, k++) {
    ctx.fillStyle = k % 2 ? '#e7e2d8' : '#b8452f';
    ctx.fillRect(cx - 13, y, 26, 16);
  }
  // Цех: пилообразная крыша, стены, окна со светом.
  ctx.fillStyle = '#4b5560';
  ctx.fillRect(8, top, w - 16, h - 8 - top);
  ctx.fillStyle = '#39424b';
  const teeth = 3;
  const tw = (w - 16) / teeth;
  for (let i = 0; i < teeth; i++) {
    const x = 8 + i * tw;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, top - 46);
    ctx.lineTo(x + tw, top);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,214,120,0.75)';
    ctx.fillRect(x + 3, top - 40, 8, 38);
    ctx.fillStyle = '#39424b';
  }
  ctx.fillStyle = '#2b3138';
  ctx.fillRect(8, top, w - 16, 8);
  for (let i = 0; i < 4; i++) {
    const x = 22 + i * ((w - 44) / 4);
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(x, top + 26, (w - 44) / 4 - 14, 34);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x + ((w - 44) / 4 - 14) / 2 - 1.5, top + 26, 3, 34);
  }
  // Ворота цеха с жёлто-чёрной полосой.
  ctx.fillStyle = '#6b7580';
  ctx.fillRect(w / 2 - 34, h - 72, 68, 62);
  for (let x = w / 2 - 34; x < w / 2 + 34; x += 14) {
    ctx.fillStyle = '#e3a72f';
    ctx.fillRect(x, h - 80, 7, 8);
    ctx.fillStyle = '#1d1d1d';
    ctx.fillRect(x + 7, h - 80, 7, 8);
  }
}

function drawPipes(ctx: Ctx, w: number, h: number) {
  shadow(ctx, w, h, 0.48);
  const pipe = (y: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(8, y - r, w - 16, r * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(8, y - r + 2, w - 16, r * 0.5);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (let x = 30; x < w - 20; x += 70) ctx.fillRect(x, y - r - 3, 8, r * 2 + 6);
  };
  // Опоры.
  ctx.fillStyle = '#3a3f45';
  for (const x of [34, w - 34]) ctx.fillRect(x - 6, 40, 12, h - 50);
  pipe(h - 36, 15, '#6f7a84');
  pipe(h - 78, 11, '#8d6b3e');
  // Колено вверх и вентиль.
  ctx.fillStyle = '#6f7a84';
  ctx.fillRect(w - 70, 20, 26, h - 70);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(w - 66, 20, 6, h - 70);
  ctx.fillStyle = '#4b555e';
  ctx.fillRect(w - 76, 18, 38, 10);
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(70, h - 98, 16, 0, Math.PI * 2);
  ctx.moveTo(54, h - 98);
  ctx.lineTo(86, h - 98);
  ctx.moveTo(70, h - 114);
  ctx.lineTo(70, h - 82);
  ctx.stroke();
}

function drawFloodlight(ctx: Ctx, w: number, h: number) {
  shadow(ctx, w, h, 0.3);
  const mx = w - 28;
  // Мачта-ферма.
  ctx.strokeStyle = '#5c646b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(mx - 12, h - 12);
  ctx.lineTo(mx - 5, 50);
  ctx.moveTo(mx + 12, h - 12);
  ctx.lineTo(mx + 5, 50);
  ctx.stroke();
  ctx.lineWidth = 2;
  for (let y = 60; y < h - 20; y += 22) {
    const k = (y - 50) / (h - 62);
    const a = 5 + k * 7;
    ctx.beginPath();
    ctx.moveTo(mx - a, y);
    ctx.lineTo(mx + a, y + 22);
    ctx.stroke();
  }
  ctx.fillStyle = '#3a3f45';
  ctx.fillRect(mx - 18, h - 16, 36, 10);
  // Площадка и два прожектора, повёрнутые к дороге (влево).
  ctx.fillStyle = '#3a3f45';
  ctx.fillRect(mx - 30, 44, 56, 8);
  for (const y of [20, 34]) {
    ctx.fillStyle = '#2a2e33';
    ctx.fillRect(mx - 46, y - 10, 30, 20);
    ctx.fillStyle = '#fff4cf';
    ctx.fillRect(mx - 50, y - 8, 6, 16);
  }
}

/** Луч прожектора: треугольник света вниз-влево, к дороге (рисуется с ADD). */
function drawBeam(ctx: Ctx) {
  const g = ctx.createLinearGradient(220, 0, 0, 260);
  g.addColorStop(0, 'rgba(255,240,200,0.9)');
  g.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(220, 0);
  ctx.lineTo(220, 18);
  ctx.lineTo(60, 260);
  ctx.lineTo(0, 200);
  ctx.closePath();
  ctx.fill();
}
