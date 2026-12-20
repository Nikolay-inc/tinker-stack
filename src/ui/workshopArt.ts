// Рисунки мастерской (этап 6), всё на canvas: постройки района «Гараж» (район «Свалка» — scrapyardArt.ts) на четырёх ступенях — «Руины»,
// «Восстановлено», «Улучшено», «Тюнинг». Каждая постройка — рабочий бокс: кирпичная стенка с балкой, бетонный пол
// и своё оборудование спереди. «Улучшено» добавляет рабочую лампу, табличку и больше оборудования, «Тюнинг» —
// неон по балке, хром и полосы «осторожно». «Руины» — та же постройка, выцветшая, с доской наискосок,
// паутиной и мусором. Примитивы — src/ui/paint.ts.

import Phaser from 'phaser';
import { ART_H, ART_W } from './workshopLayout';
import { CAR_OF, type DistrictId } from '../core/workshopData';
import { drawDirtTile, drawFenceTile, drawPickup, SCRAPYARD_ART } from './scrapyardArt';
import { drawFactoryFloorTile, drawFactoryWallTile, drawRacer, FACTORY_ART } from './factoryArt';
import { bricks, carWheel, cinderBlock, glow, groundShadow, hazard, metalPanel, neon, rng, roundRect, shade, steel, tyre, tyreFlat, type Ctx } from './paint';
import { paintCar } from './skinArt';
import { equipped } from '../skinStore';

/** Текстуры рисуются вдвое крупнее (окно постройки показывает их крупно). */
export const ART_RES = 2;
export const buildingKey = (id: string, step: number) => `ws_${id}_${step}`;

type Draw = (ctx: Ctx, step: number) => void;

/** Цвет постройки: табличка, неон, акценты. */
const ACCENT: Record<string, string> = {
  workbench: '#ffb347',
  lift: '#4fc3f7',
  tyres: '#9ccc65',
  welding: '#4dd0e1',
  compressor: '#ef5350',
  racks: '#ffd54f',
  'paint-corner': '#f06292',
  'radio-room': '#ba68c8',
  storage: '#ffa726',
  'neon-sign': '#ff4081',
};

// ---------------------------------------------------------------------------
// Общий бокс

function bay(ctx: Ctx, step: number, accent: string, wall = true) {
  groundShadow(ctx, 110, 194, 104, 6, 0.35);
  // Бетонный пол.
  ctx.fillStyle = '#6d6862';
  ctx.beginPath();
  ctx.moveTo(4, 196);
  ctx.lineTo(216, 196);
  ctx.lineTo(206, 176);
  ctx.lineTo(14, 176);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(14, 176, 192, 3);
  if (step >= 3) hazard(ctx, 18, 186, 184, 6, 8);
  if (!wall) return;
  bricks(ctx, 14, 46, 192, 132, 24, 12, undefined, undefined, accent.length * 7);
  // Балка сверху.
  ctx.fillStyle = '#2f2a27';
  ctx.fillRect(8, 30, 204, 18);
  ctx.fillStyle = '#4a4440';
  ctx.fillRect(8, 30, 204, 5);
  if (step >= 2) {
    // Табличка на балке.
    ctx.fillStyle = shade(accent, -0.25);
    roundRect(ctx, 80, 22, 60, 22, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(88, 31, 44, 4);
    // Рабочая лампа над боксом.
    ctx.strokeStyle = '#1d1a18';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(176, 48);
    ctx.lineTo(176, 64);
    ctx.stroke();
    ctx.fillStyle = '#3a3531';
    ctx.beginPath();
    ctx.moveTo(164, 74);
    ctx.lineTo(188, 74);
    ctx.lineTo(182, 62);
    ctx.lineTo(170, 62);
    ctx.closePath();
    ctx.fill();
    glow(ctx, 176, 80, 46, '255,214,140', 0.35);
    ctx.fillStyle = '#fff1c4';
    ctx.beginPath();
    ctx.ellipse(176, 75, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (step >= 3) neon(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(14, 50);
    ctx.lineTo(206, 50);
  }, accent, 4);
}

// ---------------------------------------------------------------------------
// Постройки «Гаража»

const workbench: Draw = (ctx, step) => {
  bay(ctx, step, ACCENT.workbench);
  // Перфопанель с инструментом на стене.
  ctx.fillStyle = '#c9a36a';
  ctx.fillRect(40, 64, 140, 52);
  ctx.fillStyle = 'rgba(60,40,20,0.45)';
  for (let x = 46; x < 178; x += 10) for (let y = 70; y < 114; y += 10) ctx.fillRect(x, y, 2, 2);
  ctx.fillStyle = steel(ctx, 52, 64);
  ctx.fillRect(54, 72, 6, 36);
  ctx.fillRect(66, 70, 18, 7);
  ctx.fillStyle = '#b5452f';
  ctx.fillRect(90, 74, 6, 32);
  ctx.fillStyle = steel(ctx, 104, 130);
  ctx.beginPath();
  ctx.arc(116, 82, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(113, 88, 6, 20);
  if (step >= 2) {
    ctx.fillStyle = '#d6542f';
    ctx.fillRect(138, 74, 30, 8);
    ctx.fillStyle = steel(ctx, 138, 170);
    ctx.fillRect(146, 84, 4, 24);
    ctx.fillRect(156, 84, 4, 24);
  }
  // Стол.
  ctx.fillStyle = '#7a4a26';
  ctx.fillRect(26, 128, 168, 14);
  ctx.fillStyle = '#9a6234';
  ctx.fillRect(26, 128, 168, 4);
  ctx.fillStyle = '#5a3519';
  ctx.fillRect(32, 142, 10, 40);
  ctx.fillRect(178, 142, 10, 40);
  if (step >= 2) {
    // Тумба с ящиками и красный ящик с инструментом.
    ctx.fillStyle = '#6b4426';
    ctx.fillRect(128, 142, 52, 38);
    ctx.fillStyle = '#c9a36a';
    for (const y of [150, 164]) ctx.fillRect(146, y, 16, 3);
    ctx.fillStyle = '#c0392b';
    roundRect(ctx, 120, 108, 46, 20, 3);
    ctx.fill();
    ctx.fillStyle = '#8e2a1f';
    ctx.fillRect(132, 102, 22, 6);
  }
  // Тиски.
  ctx.fillStyle = step >= 3 ? steel(ctx, 40, 76) : '#55606a';
  ctx.fillRect(44, 112, 30, 16);
  ctx.fillRect(40, 106, 10, 12);
  ctx.fillStyle = '#2b2f33';
  ctx.fillRect(74, 117, 14, 3);
};

const lift: Draw = (ctx, step) => {
  bay(ctx, step, ACCENT.lift);
  const post = (x: number) => {
    ctx.fillStyle = step >= 3 ? '#2f86c4' : '#3d6f96';
    ctx.fillRect(x - 8, 62, 16, 118);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(x - 8, 62, 4, 118);
    ctx.fillStyle = '#26313a';
    ctx.fillRect(x - 12, 176, 24, 6);
    if (step >= 3) hazard(ctx, x - 8, 150, 16, 26, 5);
  };
  post(30);
  post(190);
  // Поднятая машина (с «Улучшено»).
  const armY = step >= 2 ? 112 : 158;
  if (step >= 2) {
    ctx.fillStyle = '#3c7fb0';
    roundRect(ctx, 48, 74, 124, 30, 10);
    ctx.fill();
    ctx.fillStyle = '#2b5f86';
    roundRect(ctx, 70, 58, 80, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#9fc6dc';
    ctx.fillRect(78, 62, 30, 13);
    ctx.fillRect(112, 62, 30, 13);
    tyre(ctx, 76, 104, 13);
    tyre(ctx, 146, 104, 13);
  }
  // Лапы подъёмника.
  ctx.fillStyle = '#e0a72e';
  ctx.fillRect(36, armY, 60, 7);
  ctx.fillRect(124, armY, 60, 7);
  if (step >= 2) {
    // Гидростанция с манометром.
    metalPanel(ctx, 198, 120, 16, 50, '#4a5560', false, 3);
    ctx.fillStyle = '#f2f2f2';
    ctx.beginPath();
    ctx.arc(206, 132, 5, 0, Math.PI * 2);
    ctx.fill();
  }
};

const tyres: Draw = (ctx, step) => {
  bay(ctx, step, ACCENT.tyres);
  const rim = step >= 3 ? '#dfe3e6' : '#5d5952';
  // Стопка шин.
  for (let i = 0; i < 4; i++) tyreFlat(ctx, 56, 180 - i * 18, 34, 18);
  if (step >= 2) for (let i = 0; i < 2; i++) tyreFlat(ctx, 56 + 0, 108 - i * 18, 34, 18, '#252019');
  // Шиномонтажный станок с колесом.
  metalPanel(ctx, 112, 118, 70, 62, '#5c7a3c', false, 6);
  ctx.fillStyle = '#2b2f33';
  ctx.fillRect(140, 104, 14, 16);
  tyre(ctx, 147, 100, 26, rim);
  ctx.fillStyle = '#2b2f33';
  ctx.fillRect(176, 72, 6, 50);
  ctx.fillRect(160, 72, 22, 6);
  if (step >= 2) {
    // Балансировочный станок и колёса на стене.
    tyre(ctx, 120, 72, 14, rim);
    tyre(ctx, 196, 82, 12, rim);
  }
};

const welding: Draw = (ctx, step) => {
  bay(ctx, step, ACCENT.welding);
  // Баллоны.
  const cyl = (x: number, color: string) => {
    ctx.fillStyle = color;
    roundRect(ctx, x - 11, 92, 22, 88, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x - 7, 98, 4, 76);
    ctx.fillStyle = step >= 3 ? steel(ctx, x - 6, x + 6) : '#6b7177';
    ctx.fillRect(x - 5, 82, 10, 12);
  };
  cyl(36, '#c0392b');
  cyl(62, '#2f6fb0');
  // Сварочный аппарат на тележке.
  metalPanel(ctx, 92, 122, 56, 44, '#2f7c8a', false, 5);
  ctx.fillStyle = '#ffd54f';
  ctx.fillRect(100, 130, 14, 8);
  ctx.fillStyle = '#1d1d1d';
  ctx.beginPath();
  ctx.arc(130, 140, 7, 0, Math.PI * 2);
  ctx.fill();
  tyre(ctx, 100, 172, 8);
  tyre(ctx, 140, 172, 8);
  // Шторка.
  ctx.fillStyle = step >= 2 ? 'rgba(80,170,90,0.85)' : 'rgba(70,120,80,0.8)';
  ctx.fillRect(160, 60, 40, 118);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = 166; x < 200; x += 10) ctx.fillRect(x, 60, 3, 118);
  if (step >= 2) {
    // Вытяжка и искры.
    ctx.fillStyle = '#5b6166';
    ctx.beginPath();
    ctx.moveTo(96, 64);
    ctx.lineTo(146, 64);
    ctx.lineTo(136, 84);
    ctx.lineTo(106, 84);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(116, 48, 10, 16);
    const r = rng(9);
    ctx.fillStyle = '#ffe082';
    for (let i = 0; i < 9; i++) ctx.fillRect(116 + r() * 26, 100 + r() * 18, 2, 2);
  }
};

const compressor: Draw = (ctx, step) => {
  bay(ctx, step, ACCENT.compressor);
  const tank = (x: number, y: number, w: number, h: number) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, step >= 3 ? '#f2f4f6' : '#e35d50');
    g.addColorStop(0.5, step >= 3 ? '#a9b0b6' : '#c0392b');
    g.addColorStop(1, step >= 3 ? '#6f757b' : '#7e231a');
    ctx.fillStyle = g;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
  };
  tank(30, 130, 150, 40);
  ctx.fillStyle = '#2b2f33';
  for (const x of [52, 156]) ctx.fillRect(x, 168, 8, 12);
  // Мотор и манометр.
  metalPanel(ctx, 70, 98, 54, 34, '#3d454c', false, 4);
  ctx.fillStyle = '#f2f2f2';
  ctx.beginPath();
  ctx.arc(150, 118, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(150, 118);
  ctx.lineTo(155, 112);
  ctx.stroke();
  // Шланг кольцами на стене.
  ctx.strokeStyle = '#f0c040';
  ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(176, 82, 18 - i * 4, 14 - i * 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (step >= 2) tank(40, 70, 70, 26);
};

const racks: Draw = (ctx, step) => {
  bay(ctx, step, ACCENT.racks);
  const r = rng(4);
  const colors = ['#c0392b', '#2f6fb0', '#e0a72e', '#4f9a4f', '#8e5cb5'];
  ctx.fillStyle = '#56606a';
  for (const x of [26, 108, 190]) ctx.fillRect(x, 60, 6, 120);
  for (const y of [94, 132, 172]) {
    ctx.fillStyle = '#6d7880';
    ctx.fillRect(26, y, 170, 6);
    // Коробки и детали на полке.
    let x = 32;
    const fill = step >= 2 ? 6 : 3;
    for (let k = 0; k < fill && x < 186; k++) {
      const w = 16 + Math.floor(r() * 12);
      const h = 14 + Math.floor(r() * 14);
      ctx.fillStyle = k % 2 ? '#a97b4a' : colors[Math.floor(r() * colors.length)];
      ctx.fillRect(x, y - h, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x, y - h, w, 3);
      x += w + 6;
    }
  }
  if (step >= 3) for (const y of [62, 100, 138]) neon(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(34, y);
    ctx.lineTo(188, y);
  }, ACCENT.racks, 2.5);
};

const paintCorner: Draw = (ctx, step) => {
  bay(ctx, step, ACCENT['paint-corner']);
  // Плёночная штора.
  ctx.fillStyle = 'rgba(210,225,235,0.55)';
  ctx.fillRect(16, 52, 60, 126);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  for (let x = 22; x < 76; x += 12) ctx.fillRect(x, 52, 3, 126);
  // Дверь машины на подставке.
  ctx.fillStyle = '#3a3f45';
  ctx.fillRect(118, 150, 6, 30);
  ctx.fillRect(104, 176, 34, 4);
  ctx.fillStyle = step >= 2 ? '#d85b8a' : '#8c9aa3';
  roundRect(ctx, 90, 86, 66, 66, 10);
  ctx.fill();
  ctx.fillStyle = '#9fc6dc';
  ctx.fillRect(98, 92, 50, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(96, 124, 54, 3);
  // Банки с краской.
  const cans = step >= 2 ? ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#8e24aa'] : ['#9e9e9e', '#bdbdbd'];
  cans.forEach((c, i) => {
    const x = 164 + (i % 2) * 20;
    const y = 178 - Math.floor(i / 2) * 22;
    ctx.fillStyle = '#c9ced2';
    ctx.fillRect(x, y - 20, 18, 20);
    ctx.fillStyle = c;
    ctx.fillRect(x, y - 14, 18, 9);
  });
  // Краскопульт на крючке.
  ctx.fillStyle = step >= 3 ? steel(ctx, 30, 60) : '#6b7177';
  ctx.fillRect(34, 98, 26, 10);
  ctx.fillRect(44, 108, 6, 18);
};

const radioRoom: Draw = (ctx, step) => {
  bay(ctx, step, ACCENT['radio-room']);
  // Каморка: дощатая будка с окном и дверью.
  ctx.fillStyle = '#7a5434';
  ctx.fillRect(30, 70, 160, 110);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = 30; x < 190; x += 16) ctx.fillRect(x, 70, 2, 110);
  ctx.fillStyle = '#4e3420';
  ctx.fillRect(24, 62, 172, 10);
  // Окно: тёплый свет с «Улучшено».
  ctx.fillStyle = step >= 2 ? '#ffd27a' : '#3b4650';
  ctx.fillRect(46, 90, 60, 44);
  if (step >= 2) glow(ctx, 76, 112, 60, '255,210,120', 0.35);
  ctx.strokeStyle = '#4e3420';
  ctx.lineWidth = 4;
  ctx.strokeRect(46, 90, 60, 44);
  ctx.beginPath();
  ctx.moveTo(76, 90);
  ctx.lineTo(76, 134);
  ctx.stroke();
  // Радиоприёмник на подоконнике.
  ctx.fillStyle = '#b5452f';
  roundRect(ctx, 54, 118, 40, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#f2e3b0';
  ctx.fillRect(58, 122, 18, 8);
  // Дверь.
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(126, 94, 46, 86);
  ctx.fillStyle = '#e0a72e';
  ctx.beginPath();
  ctx.arc(164, 140, 3, 0, Math.PI * 2);
  ctx.fill();
  // Антенна на крыше.
  ctx.strokeStyle = '#9aa1a6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(150, 62);
  ctx.lineTo(160, 34);
  ctx.moveTo(150, 62);
  ctx.lineTo(176, 44);
  ctx.stroke();
  if (step >= 3) neon(ctx, () => {
    // Нота неоном над дверью.
    ctx.beginPath();
    ctx.moveTo(140, 88);
    ctx.lineTo(140, 68);
    ctx.lineTo(156, 64);
    ctx.lineTo(156, 82);
    ctx.moveTo(140, 88);
    ctx.arc(136, 88, 4, 0, Math.PI * 2);
    ctx.moveTo(156, 82);
    ctx.arc(152, 82, 4, 0, Math.PI * 2);
  }, ACCENT['radio-room'], 3);
};

const storage: Draw = (ctx, step) => {
  bay(ctx, step, ACCENT.storage, false);
  // Ангар из гофролиста с полукруглой крышей.
  ctx.fillStyle = '#7d878f';
  ctx.beginPath();
  ctx.moveTo(14, 178);
  ctx.lineTo(14, 84);
  ctx.quadraticCurveTo(110, 20, 206, 84);
  ctx.lineTo(206, 178);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let x = 14; x < 206; x += 12) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, 30, 4, 150);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(x + 7, 30, 3, 150);
  }
  ctx.restore();
  // Ворота: с «Улучшено» приоткрыты, внутри ящики.
  const open = step >= 2 ? 0.45 : 0;
  ctx.fillStyle = '#1b1714';
  ctx.fillRect(56, 96, 108, 82);
  if (open) {
    ctx.fillStyle = '#a97b4a';
    ctx.fillRect(66, 150, 30, 28);
    ctx.fillRect(100, 156, 26, 22);
    ctx.fillRect(80, 128, 26, 22);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(66, 162, 30, 2);
  }
  ctx.fillStyle = '#b8bec3';
  const sh = 82 * (1 - open);
  ctx.fillRect(56, 96, 108, sh);
  for (let y = 104; y < 96 + sh - 2; y += 10) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(56, y, 108, 3);
  }
  if (step >= 3) {
    hazard(ctx, 50, 88, 120, 8, 8);
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(14, 84);
      ctx.quadraticCurveTo(110, 20, 206, 84);
    }, ACCENT.storage, 4);
  }
};

const neonSign: Draw = (ctx, step) => {
  bay(ctx, step, ACCENT['neon-sign'], false);
  // Столбы и щит.
  ctx.fillStyle = '#3a3f45';
  ctx.fillRect(46, 120, 10, 60);
  ctx.fillRect(164, 120, 10, 60);
  metalPanel(ctx, 16, 36, 188, 92, '#2b2f36', true, 8);
  // Лампочки по рамке (горят с «Улучшено»).
  for (let x = 26; x <= 194; x += 14) {
    for (const y of [44, 120]) {
      if (step >= 2) glow(ctx, x, y, 8, '255,220,140', 0.7);
      ctx.fillStyle = step >= 2 ? '#fff3c4' : '#6b6560';
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Неоновые шестерёнка и ключ: тусклые трубки, на «Тюнинге» горят.
  const lit = step >= 3;
  neon(ctx, () => {
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 ? 22 : 30;
      const x = 80 + Math.cos(a) * r;
      const y = 82 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.moveTo(90, 82);
    ctx.arc(80, 82, 10, 0, Math.PI * 2);
  }, '#ffb347', 4, lit);
  neon(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(122, 108);
    ctx.lineTo(166, 64);
    ctx.moveTo(160, 56);
    ctx.arc(170, 60, 10, Math.PI * 0.9, Math.PI * 2.4);
  }, ACCENT['neon-sign'], 4, lit);
};

export const BUILDING_ART: Record<string, Draw> = {
  workbench,
  lift,
  tyres,
  welding,
  compressor,
  racks,
  'paint-corner': paintCorner,
  'radio-room': radioRoom,
  storage,
  'neon-sign': neonSign,
  ...SCRAPYARD_ART,
  ...FACTORY_ART,
};
export const hasArt = (id: string) => id in BUILDING_ART;

// ---------------------------------------------------------------------------
// Руины

/** Выцветить и затемнить нарисованное, сверху — доска наискосок, паутина, трещины и мусор. */
export function ruin(ctx: Ctx, seed: number) {
  const w = ART_W * ART_RES;
  const h = ART_H * ART_RES;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    d[i] = (g * 0.6 + d[i] * 0.4) * 0.7 + 14;
    d[i + 1] = (g * 0.6 + d[i + 1] * 0.4) * 0.66 + 8;
    d[i + 2] = (g * 0.6 + d[i + 2] * 0.4) * 0.6 + 4;
  }
  ctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.scale(ART_RES, ART_RES);
  const r = rng(seed);
  // Трещины на стене.
  ctx.strokeStyle = 'rgba(20,12,8,0.7)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 3; k++) {
    let x = 30 + r() * 160;
    let y = 50 + r() * 30;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (r() - 0.5) * 24;
      y += 8 + r() * 12;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Доски крест-накрест.
  const plank = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
    const len = Math.hypot(x1 - x0, y1 - y0);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(2, 2, len, 16);
    ctx.fillStyle = '#8a6440';
    ctx.fillRect(0, 0, len, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, 2, len, 3);
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(8, 6, 4, 4);
    ctx.fillRect(len - 12, 6, 4, 4);
    ctx.restore();
  };
  // Одна доска наискосок — оборудование за ней видно и узнаётся.
  plank(20, 150 - r() * 30, 200, 70 + r() * 20);
  // Паутина в углу.
  ctx.strokeStyle = 'rgba(230,230,230,0.45)';
  ctx.lineWidth = 1;
  for (let k = 1; k <= 3; k++) {
    ctx.beginPath();
    ctx.arc(14, 48, k * 9, 0, Math.PI / 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(14, 48);
  ctx.lineTo(44, 48);
  ctx.moveTo(14, 48);
  ctx.lineTo(14, 78);
  ctx.moveTo(14, 48);
  ctx.lineTo(36, 70);
  ctx.stroke();
  // Мусор на полу.
  for (let k = 0; k < 9; k++) {
    ctx.fillStyle = ['#5a4636', '#4b4b4b', '#6b5a48'][k % 3];
    const x = 20 + r() * 180;
    ctx.beginPath();
    ctx.ellipse(x, 184 + r() * 8, 6 + r() * 10, 4 + r() * 4, r(), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Текстуры построек района на всех ступенях (рисуются один раз за запуск). */
export function createBuildingTextures(scene: Phaser.Scene, ids: readonly string[]) {
  ids.forEach((id, n) => {
    if (!BUILDING_ART[id]) return;
    for (let step = 0; step <= 3; step++) {
      const key = buildingKey(id, step);
      if (scene.textures.exists(key)) continue;
      const t = scene.textures.createCanvas(key, ART_W * ART_RES, ART_H * ART_RES)!;
      drawBuildingCode(t.getContext(), id, step, 31 + n * 7);
      t.refresh();
    }
  });
}

/** Постройка в коде на холсте ART_W × ART_H × ART_RES (и для отката с картинок, этап 10Б.5). */
export function drawBuildingCode(ctx: Ctx, id: string, step: number, seed: number) {
  const draw = BUILDING_ART[id];
  if (!draw) return;
  ctx.save();
  ctx.scale(ART_RES, ART_RES);
  draw(ctx, Math.max(1, step));
  ctx.restore();
  if (step === 0) ruin(ctx, seed);
}

// ---------------------------------------------------------------------------
// Двор: бетон, задняя кирпичная стена, дороги четырёх ступеней

export const ROAD_TILE = 128;
export const roadKey = (step: number) => `ws_road_${step}`;

function tile(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h)!;
  draw(t.getContext());
  t.refresh();
}

/** Пятна с переносом через край плитки — плитка бесшовная. */
function speckle(ctx: Ctx, size: number, n: number, colors: string[], rMin: number, rMax: number, seed: number) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[i % colors.length];
    const x = r() * size;
    const y = r() * size;
    const rad = rMin + r() * (rMax - rMin);
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function createYardTextures(scene: Phaser.Scene) {
  tile(scene, 'ws_concrete', 256, 256, (ctx) => {
    ctx.fillStyle = '#4a4540';
    ctx.fillRect(0, 0, 256, 256);
    speckle(ctx, 256, 90, ['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.12)'], 1, 4, 3);
    // Швы бетонных плит.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 0, 256, 3);
    ctx.fillRect(0, 0, 3, 256);
    // Масляное пятно.
    ctx.fillStyle = 'rgba(15,12,10,0.25)';
    ctx.beginPath();
    ctx.ellipse(170, 150, 34, 16, 0.3, 0, Math.PI * 2);
    ctx.fill();
  });
  // «Свалка» (этап 8.3): утоптанная земля и забор из гофролиста.
  tile(scene, 'ws_dirt', 256, 256, (ctx) => drawDirtTile(ctx, (n, colors, rMin, rMax, seed) => speckle(ctx, 256, n, colors, rMin, rMax, seed)));
  tile(scene, 'ws_fence', 256, 128, drawFenceTile);
  // «Завод» (этап 10.3): бетонный пол цеха с разметкой и стена цеха из гофролиста с окнами.
  tile(scene, 'ws_factory_floor', 256, 256, (ctx) => drawFactoryFloorTile(ctx, (n, colors, rMin, rMax, seed) => speckle(ctx, 256, n, colors, rMin, rMax, seed)));
  tile(scene, 'ws_factory_wall', 256, 128, drawFactoryWallTile);
  tile(scene, 'ws_wall', 256, 128, (ctx) => {
    bricks(ctx, 0, 0, 256, 128, 32, 16, ['#5e2f20', '#673424', '#56291c', '#6f3a28'], '#331a10', 21);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, 256, 128);
  });
  // Грунт: колея и камешки.
  tile(scene, roadKey(0), ROAD_TILE, ROAD_TILE, (ctx) => {
    ctx.fillStyle = '#6b5136';
    ctx.fillRect(0, 0, ROAD_TILE, ROAD_TILE);
    speckle(ctx, ROAD_TILE, 40, ['rgba(40,25,12,0.35)', 'rgba(160,130,90,0.3)'], 1.5, 5, 5);
  });
  // Щебень.
  tile(scene, roadKey(1), ROAD_TILE, ROAD_TILE, (ctx) => {
    ctx.fillStyle = '#77736c';
    ctx.fillRect(0, 0, ROAD_TILE, ROAD_TILE);
    speckle(ctx, ROAD_TILE, 140, ['#8f8a82', '#5d5953', '#a39d93', '#4b4843'], 1.5, 3.5, 7);
  });
  // Асфальт (ступени 2 и 3 — разметку и фонари рисует сцена).
  for (const s of [2, 3]) {
    tile(scene, roadKey(s), ROAD_TILE, ROAD_TILE, (ctx) => {
      ctx.fillStyle = '#34312f';
      ctx.fillRect(0, 0, ROAD_TILE, ROAD_TILE);
      speckle(ctx, ROAD_TILE, 70, ['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.2)'], 0.8, 2, 11);
    });
  }
}

// ---------------------------------------------------------------------------
// Украшения: 8 типов по кругу слотов, у каждого до 5 вариантов (цвет и детали)

export const decorTexKey = (type: string, v: number) => `ws_decor_${type}_${v}`;
const DW = 60;
const DH = 76;
/** Палитры вариантов: основной цвет, тёмный, акцент. */
const VAR: readonly [string, string, string][] = [
  ['#2f6fb0', '#1d4a78', '#f2c14e'],
  ['#c0392b', '#7e231a', '#f5f0e0'],
  ['#e0a72e', '#9a6a14', '#2b2f33'],
  ['#3f8f4f', '#255c31', '#ffd45a'],
  ['#8e5cb5', '#5a3478', '#5ee0ff'],
];

type DecorDraw = (ctx: Ctx, v: number) => void;

const DECOR_ART: Record<string, DecorDraw> = {
  barrel: (ctx, v) => {
    const [c, d, a] = VAR[v];
    const g = ctx.createLinearGradient(14, 0, 46, 0);
    g.addColorStop(0, d);
    g.addColorStop(0.45, c);
    g.addColorStop(1, d);
    ctx.fillStyle = g;
    roundRect(ctx, 14, 26, 32, 48, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (const y of [38, 58]) ctx.fillRect(14, y, 32, 3);
    ctx.fillStyle = shade(c, 0.3);
    ctx.beginPath();
    ctx.ellipse(30, 27, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (v >= 2) {
      // Значок на бочке.
      ctx.fillStyle = a;
      ctx.beginPath();
      ctx.moveTo(30, 42);
      ctx.lineTo(36, 54);
      ctx.lineTo(24, 54);
      ctx.closePath();
      ctx.fill();
    }
    if (v === 4) neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(14, 70);
      ctx.lineTo(46, 70);
    }, a, 2);
  },
  canister: (ctx, v) => {
    const [c, d, a] = VAR[(v + 1) % 5];
    ctx.fillStyle = d;
    roundRect(ctx, 14, 30, 34, 44, 5);
    ctx.fill();
    ctx.fillStyle = c;
    roundRect(ctx, 14, 28, 32, 44, 5);
    ctx.fill();
    // Крест-накрест выштамповка и ручка.
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(18, 34);
    ctx.lineTo(42, 66);
    ctx.moveTo(42, 34);
    ctx.lineTo(18, 66);
    ctx.stroke();
    ctx.strokeStyle = d;
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 18, 14, 10);
    ctx.fillStyle = v >= 3 ? steel(ctx, 36, 46) : '#3a3f45';
    ctx.fillRect(37, 20, 8, 9);
    if (v >= 2) {
      ctx.fillStyle = a;
      ctx.fillRect(18, 48, 24, 6);
    }
  },
  'tyre-bed': (ctx, v) => {
    const flowers = ['#ff6f91', '#ffd45a', '#ffffff', '#7ec8ff', '#c08bff'];
    tyreFlat(ctx, 30, 74, 26, 16, v >= 3 ? '#2a2a2a' : '#1c1915');
    if (v >= 1) tyreFlat(ctx, 30, 58, 22, 14, '#211d18');
    const top = v >= 1 ? 46 : 60;
    ctx.fillStyle = '#4a7a2e';
    ctx.beginPath();
    ctx.ellipse(30, top, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    const r = rng(v + 3);
    for (let k = 0; k < 7; k++) {
      const x = 14 + r() * 32;
      const y = top - 4 - r() * 14;
      ctx.strokeStyle = '#3c6b25';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = flowers[(v + k) % flowers.length];
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  sign: (ctx, v) => {
    const [c, d, a] = VAR[(v + 2) % 5];
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(27, 34, 6, 42);
    ctx.fillStyle = d;
    roundRect(ctx, 6, 8, 48, 30, 5);
    ctx.fill();
    ctx.fillStyle = c;
    roundRect(ctx, 8, 8, 44, 27, 5);
    ctx.fill();
    ctx.fillStyle = a;
    ctx.strokeStyle = a;
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (v % 3 === 0) {
      // Стрелка.
      ctx.moveTo(16, 22);
      ctx.lineTo(40, 22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(44, 22);
      ctx.lineTo(36, 15);
      ctx.lineTo(36, 29);
      ctx.closePath();
      ctx.fill();
    } else if (v % 3 === 1) {
      // Гаечный ключ.
      ctx.moveTo(18, 30);
      ctx.lineTo(38, 15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(40, 14, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Шестерёнка.
      ctx.arc(30, 22, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const x of [12, 48]) rivetSmall(ctx, x, 13);
  },
  neon: (ctx, v) => {
    const [, , a] = VAR[v];
    const col = ['#ff4081', '#4fc3f7', '#ffd54f', '#69f0ae', '#ea80fc'][v];
    ctx.fillStyle = '#3a3f45';
    ctx.fillRect(28, 40, 4, 36);
    metalPanel(ctx, 6, 6, 48, 38, '#23262b', false, 6);
    neon(ctx, () => {
      ctx.beginPath();
      if (v % 3 === 0) {
        // Звезда.
        for (let i = 0; i <= 10; i++) {
          const ang = -Math.PI / 2 + (i / 10) * Math.PI * 2;
          const r = i % 2 ? 6 : 14;
          const x = 30 + Math.cos(ang) * r;
          const y = 25 + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      } else if (v % 3 === 1) {
        // Молния.
        ctx.moveTo(34, 12);
        ctx.lineTo(24, 27);
        ctx.lineTo(33, 27);
        ctx.lineTo(26, 39);
      } else {
        // Сердечко.
        ctx.moveTo(30, 37);
        ctx.bezierCurveTo(14, 26, 20, 12, 30, 20);
        ctx.bezierCurveTo(40, 12, 46, 26, 30, 37);
      }
    }, col, 3);
    if (v === 4) neon(ctx, () => {
      ctx.beginPath();
      ctx.rect(8, 8, 44, 34);
    }, a, 1.5);
  },
  flags: (ctx, v) => {
    ctx.fillStyle = '#5b6166';
    ctx.fillRect(6, 6, 4, 70);
    ctx.fillRect(50, 14, 4, 62);
    const cols = [VAR[v][0], VAR[(v + 1) % 5][0], VAR[(v + 2) % 5][2], VAR[(v + 3) % 5][0]];
    ctx.strokeStyle = '#2b2f33';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(8, 10);
    ctx.quadraticCurveTo(30, 26, 52, 16);
    ctx.stroke();
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.5) / 4;
      const x = 8 + t * 44;
      const y = 10 + Math.sin(t * Math.PI) * 9 + t * 4;
      ctx.fillStyle = cols[k];
      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.lineTo(x + 5, y);
      ctx.lineTo(x, y + 13);
      ctx.closePath();
      ctx.fill();
    }
    if (v >= 2) {
      // Клетчатый флажок на столбе.
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#f5f0e0' : '#1d1d1d';
        ctx.fillRect(10 + c * 5, 34 + r * 5, 5, 5);
      }
    }
  },
  toolbox: (ctx, v) => {
    const [c, d] = VAR[(v + 1) % 5];
    ctx.fillStyle = d;
    roundRect(ctx, 8, 30, 44, 42, 4);
    ctx.fill();
    ctx.fillStyle = c;
    roundRect(ctx, 8, 28, 44, 40, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (const y of [38, 48, 58]) ctx.fillRect(10, y, 40, 2);
    ctx.fillStyle = v >= 3 ? steel(ctx, 20, 40) : '#c9ced2';
    for (const y of [33, 43, 53, 63]) ctx.fillRect(22, y, 16, 3);
    tyre(ctx, 14, 72, 4);
    tyre(ctx, 46, 72, 4);
    if (v >= 2) {
      // Ключ на крышке.
      ctx.fillStyle = steel(ctx, 14, 46);
      ctx.fillRect(14, 22, 30, 5);
      ctx.beginPath();
      ctx.arc(44, 24, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  cone: (ctx, v) => {
    const cone = (x: number, h: number) => {
      ctx.fillStyle = '#2b2f33';
      ctx.fillRect(x - 13, 70, 26, 5);
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(x - 10, 70);
      ctx.lineTo(x + 10, 70);
      ctx.lineTo(x + 2, 70 - h);
      ctx.lineTo(x - 2, 70 - h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f5f0e0';
      ctx.fillRect(x - 7, 70 - h * 0.55, 14, 5);
    };
    if (v === 0) cone(30, 44);
    else if (v === 1) {
      cone(18, 36);
      cone(42, 44);
    } else {
      // Барьер с конусами.
      cone(12, 30);
      cone(48, 30);
      hazard(ctx, 4, 30, 52, 10, 6);
      if (v >= 3) {
        glow(ctx, 30, 24, 14, '255,180,60', 0.8);
        ctx.fillStyle = '#ffcc33';
        ctx.beginPath();
        ctx.arc(30, 24, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (v === 4) cone(30, 26);
    }
  },
};

function rivetSmall(ctx: Ctx, x: number, y: number) {
  ctx.fillStyle = '#c9ced2';
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Крупный образец украшения для окна выбора: тот же рисунок, что на дворе, но в 2,5 раза чётче (на дворе — ×2, в
 * карточке окна он втрое крупнее). Ключ начинается с ws_ — уход из мастерской его удаляет (releaseWorkshopArt).
 */
export function decorPreviewKey(scene: Phaser.Scene, type: string, v: number): string {
  const key = `ws_decorbig_${type}_${v}`;
  if (scene.textures.exists(key)) return key;
  const draw = DECOR_ART[type];
  if (!draw) return decorTexKey(type, v);
  const R = 5;
  const tex = scene.textures.createCanvas(key, DW * R, DH * R)!;
  const ctx = tex.getContext();
  ctx.scale(R, R);
  groundShadow(ctx, 30, 74, 22, 3, 0.35);
  draw(ctx, v);
  tex.refresh();
  return key;
}

export function createDecorTextures(scene: Phaser.Scene) {
  for (const [type, draw] of Object.entries(DECOR_ART)) {
    for (let v = 0; v < 5; v++) {
      const key = decorTexKey(type, v);
      if (scene.textures.exists(key)) continue;
      const t = scene.textures.createCanvas(key, DW * ART_RES, DH * ART_RES)!;
      const ctx = t.getContext();
      ctx.scale(ART_RES, ART_RES);
      groundShadow(ctx, 30, 74, 22, 3, 0.35);
      draw(ctx, v);
      t.refresh();
    }
  }
}

// ---------------------------------------------------------------------------
// Машина мечты: седан по этапам (0 — под брезентом, 1 кузов … 8 выезд). Координаты — как у drawCar: 920 × 350.

export const DREAM_W = 920;
export const DREAM_H = 350;
export const dreamCarKey = (d: string, stage: number) => `ws_car_${d}_${stage}`;
const DREAM_PAINT = '#c0392b';
const PRIMER = '#8f969c';

export function drawDreamCar(ctx: Ctx, stage: number) {
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(455, 330, 430, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  if (stage === 0) {
    // Ржавый остов под брезентом: горб кузова, торчат голые ступицы.
    for (const wx of [200, 712]) cinderBlock(ctx, wx);
    ctx.fillStyle = '#5d6b4a';
    ctx.beginPath();
    ctx.moveTo(20, 290);
    ctx.quadraticCurveTo(40, 160, 220, 150);
    ctx.quadraticCurveTo(300, 70, 460, 66);
    ctx.quadraticCurveTo(640, 70, 700, 150);
    ctx.quadraticCurveTo(880, 160, 900, 290);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 6;
    for (const [x0, x1] of [[260, 240], [460, 470], [640, 690]] as const) {
      ctx.beginPath();
      ctx.moveTo(x0, 90);
      ctx.quadraticCurveTo((x0 + x1) / 2 + 20, 190, x1, 288);
      ctx.stroke();
    }
    ctx.fillStyle = '#4a5639';
    ctx.fillRect(20, 278, 880, 12);
    return;
  }
  const paint = stage >= 5 ? DREAM_PAINT : PRIMER;
  const chrome = stage >= 6;
  // Колёса (этап 4) или кирпичи-подставки.
  if (stage < 4) for (const wx of [200, 712]) cinderBlock(ctx, wx);
  // Крыша.
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.moveTo(228, 156);
  ctx.lineTo(300, 72);
  ctx.quadraticCurveTo(306, 64, 318, 64);
  ctx.lineTo(600, 64);
  ctx.quadraticCurveTo(612, 64, 618, 72);
  ctx.lineTo(694, 156);
  ctx.closePath();
  ctx.fill();
  // Стёкла — с фарами (этап 7); до этого пустые проёмы.
  if (stage >= 7) {
    const glass = ctx.createLinearGradient(0, 80, 0, 150);
    glass.addColorStop(0, '#24323b');
    glass.addColorStop(1, '#6c8794');
    ctx.fillStyle = glass;
  } else ctx.fillStyle = '#17191b';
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
  if (stage >= 7) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(340, 80);
    ctx.lineTo(372, 80);
    ctx.lineTo(320, 150);
    ctx.lineTo(288, 150);
    ctx.closePath();
    ctx.fill();
  }
  // Кузов.
  const g = ctx.createLinearGradient(0, 150, 0, 268);
  g.addColorStop(0, stage >= 5 ? '#ffd9cc' : '#c9cdd1');
  g.addColorStop(0.12, paint);
  g.addColorStop(1, shade(paint, -0.35));
  ctx.fillStyle = g;
  roundRect(ctx, 28, 150, 856, 116, 20);
  ctx.fill();
  ctx.strokeStyle = shade(paint, -0.5);
  ctx.lineWidth = 3;
  ctx.stroke();
  if (stage < 5) {
    // Пятна шпаклёвки на грунте.
    ctx.fillStyle = 'rgba(214,200,160,0.55)';
    for (const [x, y, r] of [[120, 210, 22], [560, 230, 18], [790, 196, 26]] as const) {
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Двери.
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 3;
  for (const x of [292, 460, 626]) {
    ctx.beginPath();
    ctx.moveTo(x, 152);
    ctx.lineTo(x, 258);
    ctx.stroke();
  }
  // Хром: молдинг, ручки, бамперы.
  if (chrome) {
    ctx.fillStyle = '#ece8dc';
    ctx.fillRect(40, 186, 832, 6);
    ctx.fillStyle = '#d9d6cc';
    ctx.fillRect(410, 200, 34, 8);
    ctx.fillRect(578, 200, 34, 8);
    ctx.fillStyle = steel(ctx, 206, 228);
    roundRect(ctx, 866, 206, 34, 22, 8);
    ctx.fill();
    roundRect(ctx, 10, 206, 34, 22, 8);
    ctx.fill();
  }
  // Рама снизу во всю длину: тёмный лонжерон с заклёпками (до покраски — с рыжими пятнами).
  if (stage >= 2) {
    ctx.fillStyle = '#2b2f33';
    roundRect(ctx, 0, 262, 912, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#8a9096';
    for (let x = 24; x < 900; x += 56) {
      ctx.beginPath();
      ctx.arc(x, 273, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (stage < 5) {
      ctx.fillStyle = 'rgba(176,96,40,0.6)';
      for (const x of [90, 420, 830]) ctx.fillRect(x, 264, 46, 18);
    }
  }
  // Колёсные арки и колёса.
  for (const wx of [200, 712]) {
    ctx.fillStyle = '#140e0b';
    ctx.beginPath();
    ctx.arc(wx, 266, 72, Math.PI, Math.PI * 2);
    ctx.fill();
    if (stage >= 4) carWheel(ctx, wx, chrome);
  }
  // Двигатель (этап 3): капот поднят, мотор виден, пока машину не закрыли фарами.
  if (stage >= 3 && stage < 7) {
    ctx.fillStyle = '#3a3f45';
    roundRect(ctx, 720, 118, 120, 36, 6);
    ctx.fill();
    ctx.fillStyle = steel(ctx, 104, 124);
    for (let k = 0; k < 4; k++) ctx.fillRect(732 + k * 26, 104, 16, 18);
    ctx.fillStyle = paint;
    ctx.save();
    ctx.translate(700, 152);
    ctx.rotate(-0.75);
    ctx.fillRect(0, -10, 190, 12);
    ctx.restore();
  }
  // Фары и фонарь (этап 7); до этого — пустые гнёзда.
  if (stage >= 7) {
    glow(ctx, 878, 176, 60, '255,236,170', stage >= 8 ? 0.9 : 0.5);
    const lamp = ctx.createRadialGradient(876, 176, 2, 876, 176, 18);
    lamp.addColorStop(0, '#fffbe6');
    lamp.addColorStop(1, '#f2c75a');
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.arc(876, 176, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff3b2f';
    roundRect(ctx, 30, 166, 14, 24, 4);
    ctx.fill();
  } else {
    ctx.fillStyle = '#17191b';
    ctx.beginPath();
    ctx.arc(876, 176, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  // Выезд (этап 8): блик и гоночная полоса.
  if (stage >= 8) {
    ctx.fillStyle = '#f5f0e0';
    ctx.fillRect(40, 228, 832, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (const [x, y] of [[180, 160], [520, 70], [800, 166]] as const) {
      ctx.beginPath();
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x + 4, y - 4);
      ctx.lineTo(x + 16, y);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x, y + 16);
      ctx.lineTo(x - 4, y + 4);
      ctx.lineTo(x - 16, y);
      ctx.lineTo(x - 4, y - 4);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/** Текстуры машины района по этапам (0…8), ширина — CAR_BOX.w × ART_RES. */
export function createCarTextures(scene: Phaser.Scene, d: string, width = 300) {
  const k = (width * ART_RES) / DREAM_W;
  for (let s = 0; s <= 8; s++) {
    const key = dreamCarKey(d, s);
    if (scene.textures.exists(key)) continue;
    const t = scene.textures.createCanvas(key, Math.ceil(DREAM_W * k), Math.ceil(DREAM_H * k))!;
    drawCarCode(t.getContext(), d, s, k);
    // Скин машины в гараже (этап 11.2) — покраска седана «Гаража».
    if (d === 'garage') paintCar(t.getContext(), t.width, t.height, equipped('car'));
    t.refresh();
  }
}

/** Машина района в коде (масштаб k от DREAM_W × DREAM_H) — и для отката с картинок. */
export function drawCarCode(ctx: Ctx, d: string, s: number, k: number) {
  ctx.save();
  ctx.scale(k, k);
  if (CAR_OF[d as DistrictId] === 'pickup') drawPickup(ctx, s);
  else if (CAR_OF[d as DistrictId] === 'racer') drawRacer(ctx, s);
  else drawDreamCar(ctx, s);
  ctx.restore();
}
