// Вся графика рисуется в коде: детали, фон мастерской, полки, иконки, кнопки, рука-подсказка.

import { createRaccoonTextures } from './raccoon';
import Phaser from 'phaser';
import { COLORS, MAX_RANK } from '../core/types';
import { code, grease, isHidden } from '../core/pieces';
import { C, FONT, FONT_BODY, H, W } from './theme';
import { drawBox, drawGrease, drawPiece, drawRust, PIECE_TEX } from './parts';
import { setFitted } from './UIText';
import { keepFitted, type ViewRect } from './viewport';
import { BG_H, CAR_H, CAR_W, CONE_TEX, DECOR_PAD, decorTextures, drawCar, drawCone, drawGarage, drawLamp, drawVignette, LAMP, LAMP_TEX } from './garage';
import { decorLayout, type Rect } from './decorLayout';
import { drawPadlock, LOCK_TEX } from './lockView';
import { drawSprayGun, GUN_TEX, gunKey } from './paintView';
import { CHEST_TEX, drawToolChest } from './narrowView';
import { artKey, artOn, hasArt } from './art';
import { plate, uiImage, uiOn, type Plate } from './uiArt';
import { LAMP_LOOK, paintLampShade } from './skinArt';
import { equipped } from '../skinStore';
import { iconObj } from './currency';

export { PIECE_TEX };

type G = Phaser.GameObjects.Graphics;
type Ctx = CanvasRenderingContext2D;

/** Текстура детали; деталь в ящике (этап 8.1) — одна общая текстура ящика: что внутри, не видно. */
export const pieceKey = (p: string) => (isHidden(p) ? 'piece-box' : `piece-${p}`);

/** Создаёт все текстуры один раз при загрузке. */
export function createTextures(scene: Phaser.Scene) {
  createRaccoonTextures(scene);
  canvasTex(scene, 'glow', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  canvasTex(scene, 'spark', 32, 32, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.quadraticCurveTo(18, 14, 32, 16);
    ctx.quadraticCurveTo(18, 18, 16, 32);
    ctx.quadraticCurveTo(14, 18, 0, 16);
    ctx.quadraticCurveTo(14, 14, 16, 0);
    ctx.fill();
  });
  canvasTex(scene, 'dot', 16, 16, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(8, 8, 8, 0, Math.PI * 2);
    ctx.fill();
  });
  canvasTex(scene, 'chip', 20, 12, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 20, 12);
  });
  canvasTex(scene, 'bg', W, BG_H, drawGarage);
  decorTextures((key, w, h, draw) => canvasTex(scene, key, w, h, draw));
  canvasTex(scene, 'vignette', 512, 512, drawVignette);
  canvasTex(scene, 'lamp', LAMP_TEX.w, LAMP_TEX.h, drawLamp);
  canvasTex(scene, 'cone', CONE_TEX.w, CONE_TEX.h, drawCone);
  canvasTex(scene, 'car', CAR_W, CAR_H, (ctx) => drawCar(ctx, 0, 0, 1));
  canvasTex(scene, 'hand', 150, 190, drawHand);
  canvasTex(scene, 'piece-box', PIECE_TEX, PIECE_TEX, drawBox);
  // Открытый ящик — крышка, которая отлетает при открытии (в коде — тот же ящик; картинкой — crate_open, artLevel.ts).
  canvasTex(scene, 'piece-box-open', PIECE_TEX, PIECE_TEX, drawBox);
  canvasTex(scene, 'lock-pad', LOCK_TEX.w, LOCK_TEX.h, drawPadlock);
  canvasTex(scene, 'narrow-chest', CHEST_TEX.w, CHEST_TEX.h, drawToolChest);
  COLORS.forEach((c, i) => canvasTex(scene, gunKey(i), GUN_TEX.w, GUN_TEX.h, (ctx) => drawSprayGun(ctx, c)));
  for (const r of [1, 2] as const) canvasTex(scene, pieceKey(grease(r)), PIECE_TEX, PIECE_TEX, (ctx) => drawGrease(ctx, r));
  for (const c of COLORS) for (let r = 1; r <= MAX_RANK; r++) {
    const p = code(c, r as 1 | 2 | 3);
    canvasTex(scene, pieceKey(p), PIECE_TEX, PIECE_TEX, (ctx) => drawPiece(ctx, c, r));
    // Ржавая деталь (тот же код в верхнем регистре) — со своей текстурой.
    canvasTex(scene, pieceKey(code(c, r as 1 | 2 | 3, true)), PIECE_TEX, PIECE_TEX, (ctx) => {
      drawPiece(ctx, c, r);
      drawRust(ctx, COLORS.indexOf(c) * 3 + r);
    });
  }
}

/** Лампа в коде со скином: копия текстуры 'lamp' с перекрашенным абажуром. */
function codeLampKey(scene: Phaser.Scene, skin: string): string {
  if (!LAMP_LOOK[skin]?.shade) return 'lamp';
  const key = `lamp#${skin}`;
  canvasTex(scene, key, LAMP_TEX.w, LAMP_TEX.h, (ctx) => {
    drawLamp(ctx);
    paintLampShade(ctx, 0, 0, LAMP_TEX.w, LAMP_TEX.h, skin);
  });
  return key;
}

function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h)!;
  draw(tex.getContext());
  tex.refresh();
}

// ---------------------------------------------------------------------------
// Рука-подсказка (указательный палец вверх, кончик пальца — точка (75, 8)).

export const HAND_TIP = { x: 75 / 150, y: 8 / 190 };

function drawHand(ctx: Ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const outline = '#3b2414';
  const skin = '#fff6e8';
  const shade = '#f0d9bd';
  const path = () => {
    ctx.beginPath();
    // Указательный палец.
    ctx.moveTo(60, 100);
    ctx.lineTo(60, 26);
    ctx.arc(75, 26, 15, Math.PI, 0);
    ctx.lineTo(90, 90);
    // Согнутые пальцы.
    ctx.arc(102, 96, 12, Math.PI, 0);
    ctx.arc(124, 104, 11, Math.PI * 1.1, 0.1);
    ctx.lineTo(136, 150);
    ctx.quadraticCurveTo(132, 182, 98, 184);
    ctx.lineTo(70, 184);
    ctx.quadraticCurveTo(42, 180, 32, 150);
    // Большой палец.
    ctx.lineTo(18, 116);
    ctx.arc(30, 110, 12, Math.PI * 0.9, Math.PI * 1.9);
    ctx.lineTo(60, 128);
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(4, 6);
  path();
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fill();
  ctx.restore();
  path();
  const g = ctx.createLinearGradient(0, 0, 150, 0);
  g.addColorStop(0, skin);
  g.addColorStop(1, shade);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = outline;
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(90, 112);
  ctx.lineTo(90, 128);
  ctx.moveTo(113, 116);
  ctx.lineTo(113, 130);
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// Иконки интерфейса

export type IconName =
  | 'restart'
  | 'undo'
  | 'menu'
  | 'stats'
  | 'sound'
  | 'mute'
  | 'play'
  | 'lock'
  | 'copy'
  | 'back'
  | 'trash'
  | 'bulb'
  | 'skip'
  | 'plus'
  | 'magnet'
  | 'check'
  | 'cloud'
  | 'user'
  | 'close'
  | 'wrench'
  | 'spare'
  | 'pencil'
  | 'mail'
  | 'shield'
  | 'note'
  | 'gift'
  | 'clipboard'
  | 'tag'
  | 'vibrate'
  | 'novibrate'
  | 'video'
  | 'cart'
  | 'flip';

function arrowHead(g: G, tipX: number, tipY: number, angle: number, size: number) {
  const a1 = angle + Math.PI * 0.78;
  const a2 = angle - Math.PI * 0.78;
  g.fillTriangle(tipX, tipY, tipX + Math.cos(a1) * size, tipY + Math.sin(a1) * size, tipX + Math.cos(a2) * size, tipY + Math.sin(a2) * size);
}

export function drawIcon(g: G, name: IconName, s: number, color: number) {
  const lw = s * 0.12;
  g.lineStyle(lw, color, 1);
  g.fillStyle(color, 1);
  switch (name) {
    case 'restart': {
      const r = s * 0.3;
      g.beginPath();
      g.arc(0, 0, r, -Math.PI * 0.35, Math.PI * 1.35, false);
      g.strokePath();
      // Стрелка — на конце дуги (слева вверху) и смотрит дальше по ходу, по часовой стрелке.
      const e = Math.PI * 1.35;
      const d = e + Math.PI / 2;
      arrowHead(g, Math.cos(e) * r + Math.cos(d) * s * 0.17, Math.sin(e) * r + Math.sin(d) * s * 0.17, d, s * 0.26);
      break;
    }
    case 'undo': {
      const r = s * 0.24;
      g.beginPath();
      g.arc(s * 0.02, s * 0.04, r, Math.PI, Math.PI * 2.5, false);
      g.strokePath();
      g.lineBetween(s * 0.02, s * 0.04 + r, -s * 0.14, s * 0.04 + r);
      arrowHead(g, -r + s * 0.02, s * 0.04 - s * 0.16, -Math.PI / 2, s * 0.26);
      break;
    }
    case 'menu': {
      const q = s * 0.2;
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        g.fillRoundedRect(x * q * 1.15 - q * 0.9, y * q * 1.15 - q * 0.9, q * 1.8, q * 1.8, q * 0.4);
      break;
    }
    case 'stats':
      g.fillRoundedRect(-s * 0.34, s * 0.02, s * 0.18, s * 0.3, s * 0.04);
      g.fillRoundedRect(-s * 0.09, -s * 0.3, s * 0.18, s * 0.62, s * 0.04);
      g.fillRoundedRect(s * 0.16, -s * 0.12, s * 0.18, s * 0.44, s * 0.04);
      break;
    case 'sound':
    case 'mute':
      g.fillRect(-s * 0.36, -s * 0.12, s * 0.16, s * 0.24);
      g.fillTriangle(-s * 0.24, -s * 0.12, -s * 0.02, -s * 0.32, -s * 0.02, 0);
      g.fillTriangle(-s * 0.24, s * 0.12, -s * 0.02, s * 0.32, -s * 0.02, 0);
      g.fillRect(-s * 0.24, -s * 0.12, s * 0.22, s * 0.24);
      g.lineStyle(lw * 0.8, color, 1);
      if (name === 'sound') {
        g.beginPath();
        g.arc(s * 0.02, 0, s * 0.16, -Math.PI / 3, Math.PI / 3, false);
        g.strokePath();
        g.beginPath();
        g.arc(s * 0.02, 0, s * 0.3, -Math.PI / 3, Math.PI / 3, false);
        g.strokePath();
      } else {
        g.lineBetween(s * 0.08, -s * 0.14, s * 0.36, s * 0.14);
        g.lineBetween(s * 0.36, -s * 0.14, s * 0.08, s * 0.14);
      }
      break;
    case 'play':
      g.fillTriangle(-s * 0.2, -s * 0.32, -s * 0.2, s * 0.32, s * 0.34, 0);
      break;
    case 'vibrate':
    case 'novibrate':
      // Телефон с волнами по бокам (вибрация); выключена — телефон перечёркнут.
      g.lineStyle(lw * 0.8, color, 1);
      g.strokeRoundedRect(-s * 0.13, -s * 0.3, s * 0.26, s * 0.6, s * 0.06);
      g.fillRect(-s * 0.05, s * 0.2, s * 0.1, s * 0.04);
      if (name === 'vibrate') {
        for (const side of [-1, 1]) {
          g.lineBetween(side * s * 0.24, -s * 0.14, side * s * 0.24, s * 0.14);
          g.lineBetween(side * s * 0.34, -s * 0.08, side * s * 0.34, s * 0.08);
        }
      } else {
        g.lineBetween(-s * 0.32, -s * 0.3, s * 0.32, s * 0.3);
      }
      break;
    case 'lock':
      g.fillRoundedRect(-s * 0.26, -s * 0.04, s * 0.52, s * 0.38, s * 0.06);
      g.beginPath();
      g.arc(0, -s * 0.06, s * 0.16, Math.PI, Math.PI * 2, false);
      g.strokePath();
      break;
    case 'copy':
      g.strokeRoundedRect(-s * 0.3, -s * 0.2, s * 0.4, s * 0.5, s * 0.06);
      g.strokeRoundedRect(-s * 0.1, -s * 0.34, s * 0.4, s * 0.5, s * 0.06);
      break;
    case 'back':
      g.lineBetween(s * 0.3, 0, -s * 0.16, 0);
      arrowHead(g, -s * 0.34, 0, Math.PI, s * 0.32);
      break;
    case 'bulb':
      g.fillCircle(0, -s * 0.1, s * 0.24);
      g.fillRoundedRect(-s * 0.12, s * 0.08, s * 0.24, s * 0.16, s * 0.04);
      g.fillRect(-s * 0.09, s * 0.27, s * 0.18, s * 0.06);
      g.lineStyle(lw * 0.6, color, 1);
      for (const a of [-150, -110, -70, -30]) {
        const r = (a * Math.PI) / 180;
        g.lineBetween(Math.cos(r) * s * 0.33, -s * 0.1 + Math.sin(r) * s * 0.33, Math.cos(r) * s * 0.44, -s * 0.1 + Math.sin(r) * s * 0.44);
      }
      break;
    case 'skip':
      g.fillTriangle(-s * 0.34, -s * 0.26, -s * 0.34, s * 0.26, 0, 0);
      g.fillTriangle(-s * 0.04, -s * 0.26, -s * 0.04, s * 0.26, s * 0.3, 0);
      g.fillRect(s * 0.26, -s * 0.26, s * 0.08, s * 0.52);
      break;
    case 'wrench': {
      // Гаечный ключ по диагонали: ручка и открытый зев сверху справа.
      g.lineStyle(s * 0.15, color, 1);
      g.lineBetween(-s * 0.3, s * 0.3, s * 0.08, -s * 0.08);
      g.fillCircle(-s * 0.3, s * 0.3, s * 0.1);
      g.lineStyle(s * 0.13, color, 1);
      g.beginPath();
      g.arc(s * 0.17, -s * 0.17, s * 0.15, Math.PI * 0.05, Math.PI * 1.45, false);
      g.strokePath();
      break;
    }
    case 'spare': {
      // Запасная полка: ящик-лоток, над ним деталь со стрелкой вниз.
      g.lineStyle(s * 0.1, color, 1);
      g.beginPath();
      g.moveTo(-s * 0.34, s * 0.02);
      g.lineTo(-s * 0.3, s * 0.32);
      g.lineTo(s * 0.3, s * 0.32);
      g.lineTo(s * 0.34, s * 0.02);
      g.strokePath();
      g.fillCircle(0, -s * 0.2, s * 0.12);
      arrowHead(g, 0, s * 0.12, Math.PI / 2, s * 0.14);
      break;
    }
    case 'plus':
      g.fillRoundedRect(-s * 0.07, -s * 0.3, s * 0.14, s * 0.6, s * 0.04);
      g.fillRoundedRect(-s * 0.3, -s * 0.07, s * 0.6, s * 0.14, s * 0.04);
      break;
    case 'trash':
      g.fillRoundedRect(-s * 0.22, -s * 0.16, s * 0.44, s * 0.48, s * 0.06);
      g.fillRect(-s * 0.32, -s * 0.28, s * 0.64, s * 0.08);
      g.fillRect(-s * 0.08, -s * 0.36, s * 0.16, s * 0.08);
      break;
    case 'magnet': {
      // Подкова: дуга сверху, полюса снизу с красными кончиками.
      const r = s * 0.24;
      g.lineStyle(s * 0.17, color, 1);
      g.beginPath();
      g.arc(0, -s * 0.02, r, Math.PI, 0, false);
      g.strokePath();
      g.fillRect(-r - s * 0.085, -s * 0.02, s * 0.17, s * 0.2);
      g.fillRect(r - s * 0.085, -s * 0.02, s * 0.17, s * 0.2);
      g.fillStyle(0xff6b5b, 1);
      g.fillRect(-r - s * 0.085, s * 0.18, s * 0.17, s * 0.13);
      g.fillRect(r - s * 0.085, s * 0.18, s * 0.17, s * 0.13);
      break;
    }
    case 'cloud':
      g.fillCircle(-s * 0.16, s * 0.04, s * 0.17);
      g.fillCircle(s * 0.06, -s * 0.06, s * 0.22);
      g.fillCircle(s * 0.24, s * 0.08, s * 0.14);
      g.fillRoundedRect(-s * 0.33, s * 0.04, s * 0.71, s * 0.18, s * 0.09);
      break;
    case 'user':
      g.fillCircle(0, -s * 0.12, s * 0.17);
      g.fillRoundedRect(-s * 0.3, s * 0.1, s * 0.6, s * 0.26, { tl: s * 0.2, tr: s * 0.2, bl: s * 0.04, br: s * 0.04 });
      break;
    case 'pencil': {
      // Карандаш наискосок: корпус, грифель снизу слева.
      const k = Math.SQRT1_2;
      const L = s * 0.3;
      const wdt = s * 0.1;
      const pt = (u: number, v: number) => ({ x: (u - v) * k, y: (-u - v) * k });
      const a = pt(-L * 0.5, -wdt);
      const b = pt(L, -wdt);
      const c = pt(L, wdt);
      const d = pt(-L * 0.5, wdt);
      g.fillPoints([a, b, c, d], true);
      const tip = pt(-L * 1.05, 0);
      g.fillTriangle(a.x, a.y, d.x, d.y, tip.x, tip.y);
      break;
    }
    case 'mail':
      g.lineStyle(s * 0.09, color, 1);
      g.strokeRoundedRect(-s * 0.32, -s * 0.22, s * 0.64, s * 0.44, s * 0.06);
      g.beginPath();
      g.moveTo(-s * 0.3, -s * 0.18);
      g.lineTo(0, s * 0.06);
      g.lineTo(s * 0.3, -s * 0.18);
      g.strokePath();
      break;
    case 'shield':
      g.fillPoints(
        [
          { x: 0, y: -s * 0.34 },
          { x: s * 0.28, y: -s * 0.22 },
          { x: s * 0.24, y: s * 0.08 },
          { x: 0, y: s * 0.34 },
          { x: -s * 0.24, y: s * 0.08 },
          { x: -s * 0.28, y: -s * 0.22 },
        ],
        true,
      );
      break;
    case 'tag':
      // Бирка заказа: скошенный ярлык с дыркой и шнурком, строки.
      g.fillPoints(
        [
          { x: -s * 0.34, y: -s * 0.1 },
          { x: -s * 0.12, y: -s * 0.32 },
          { x: s * 0.36, y: -s * 0.32 },
          { x: s * 0.36, y: s * 0.32 },
          { x: -s * 0.12, y: s * 0.32 },
          { x: -s * 0.34, y: s * 0.1 },
        ],
        true,
      );
      g.fillStyle(0x000000, 0.45);
      g.fillCircle(-s * 0.17, 0, s * 0.06);
      g.fillRect(s * 0.0, -s * 0.13, s * 0.26, s * 0.05);
      g.fillRect(s * 0.0, -s * 0.02, s * 0.26, s * 0.05);
      g.fillRect(s * 0.0, s * 0.09, s * 0.18, s * 0.05);
      g.lineStyle(lw * 0.6, color, 1);
      g.beginPath();
      g.moveTo(-s * 0.17, 0);
      g.lineTo(-s * 0.42, -s * 0.3);
      g.strokePath();
      break;
    case 'clipboard':
      // Планшет с заказом: доска, зажим, строки.
      g.fillRoundedRect(-s * 0.26, -s * 0.3, s * 0.52, s * 0.64, s * 0.06);
      g.fillStyle(0x000000, 0.4);
      g.fillRect(-s * 0.16, -s * 0.12, s * 0.32, s * 0.05);
      g.fillRect(-s * 0.16, 0, s * 0.32, s * 0.05);
      g.fillRect(-s * 0.16, s * 0.12, s * 0.2, s * 0.05);
      g.fillStyle(color, 1);
      g.fillRoundedRect(-s * 0.12, -s * 0.38, s * 0.24, s * 0.12, s * 0.04);
      break;
    case 'video': {
      // Ролик (этап 11.1): экран с кнопкой «пуск».
      g.fillRoundedRect(-s * 0.36, -s * 0.26, s * 0.72, s * 0.52, s * 0.1);
      g.fillStyle(0x000000, 0.45);
      g.fillTriangle(-s * 0.08, -s * 0.14, -s * 0.08, s * 0.14, s * 0.16, 0);
      break;
    }
    case 'cart': {
      // Тележка (покупки, этап 11.1).
      g.lineStyle(s * 0.08, color, 1);
      g.beginPath();
      g.moveTo(-s * 0.4, -s * 0.3);
      g.lineTo(-s * 0.26, -s * 0.3);
      g.lineTo(-s * 0.16, s * 0.12);
      g.lineTo(s * 0.3, s * 0.12);
      g.lineTo(s * 0.38, -s * 0.16);
      g.lineTo(-s * 0.22, -s * 0.16);
      g.strokePath();
      g.fillCircle(-s * 0.1, s * 0.27, s * 0.07);
      g.fillCircle(s * 0.24, s * 0.27, s * 0.07);
      break;
    }
    case 'gift': {
      // Коробка с лентой и бантом.
      g.fillRect(-s * 0.3, -s * 0.06, s * 0.6, s * 0.36);
      g.fillRect(-s * 0.34, -s * 0.18, s * 0.68, s * 0.12);
      g.lineStyle(s * 0.08, color, 1);
      g.strokeEllipse(-s * 0.1, -s * 0.28, s * 0.2, s * 0.14);
      g.strokeEllipse(s * 0.1, -s * 0.28, s * 0.2, s * 0.14);
      g.fillStyle(0x000000, 0.35);
      g.fillRect(-s * 0.04, -s * 0.18, s * 0.08, s * 0.48);
      break;
    }
    case 'note':
      g.fillEllipse(-s * 0.12, s * 0.2, s * 0.24, s * 0.18);
      g.fillEllipse(s * 0.2, s * 0.12, s * 0.24, s * 0.18);
      g.fillRect(-s * 0.02, -s * 0.28, s * 0.07, s * 0.48);
      g.fillRect(s * 0.3, -s * 0.36, s * 0.07, s * 0.48);
      g.fillPoints([{ x: -s * 0.02, y: -s * 0.28 }, { x: s * 0.37, y: -s * 0.36 }, { x: s * 0.37, y: -s * 0.24 }, { x: -s * 0.02, y: -s * 0.16 }], true);
      break;
    case 'flip':
      // Развернуть: фигура и её отражение по сторонам от оси.
      g.fillRect(-s * 0.035, -s * 0.4, s * 0.07, s * 0.8);
      g.fillTriangle(s * 0.13, s * 0.27, s * 0.13, -s * 0.27, s * 0.46, s * 0.27);
      g.lineStyle(s * 0.07, color, 1);
      g.strokeTriangle(-s * 0.15, s * 0.24, -s * 0.15, -s * 0.2, -s * 0.41, s * 0.24);
      break;
    case 'close':
      g.lineStyle(s * 0.14, color, 1);
      g.lineBetween(-s * 0.26, -s * 0.26, s * 0.26, s * 0.26);
      g.lineBetween(s * 0.26, -s * 0.26, -s * 0.26, s * 0.26);
      break;
    case 'check':
      g.lineStyle(s * 0.16, color, 1);
      g.beginPath();
      g.moveTo(-s * 0.3, 0);
      g.lineTo(-s * 0.08, s * 0.22);
      g.lineTo(s * 0.32, -s * 0.22);
      g.strokePath();
      break;
  }
}

export function starPoints(r: number, inner = 0.45): Phaser.Math.Vector2[] {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * inner;
    pts.push(new Phaser.Math.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
  }
  return pts;
}

export function drawStar(g: G, x: number, y: number, r: number, color: number, alpha = 1) {
  g.fillStyle(color, alpha);
  g.fillPoints(
    starPoints(r).map((p) => new Phaser.Math.Vector2(p.x + x, p.y + y)),
    true,
  );
}

// ---------------------------------------------------------------------------
// Текст и кнопки

/**
 * Надпись по центру (x, y). fit — контейнер: ширина w, строк lines (по умолчанию 1), высота h — тогда текст
 * переносится, уменьшается до 70% и в крайнем случае обрезается (src/ui/UIText.ts). Без fit — как есть.
 */
export function text(scene: Phaser.Scene, x: number, y: number, str: string, size: number, color = C.text, bold = true, fit?: { w: number; lines?: number; h?: number }) {
  const t = scene.add
    .text(x, y, str, {
      fontFamily: bold ? FONT : FONT_BODY,
      fontSize: `${size}px`,
      color,
      align: 'center',
    })
    .setOrigin(0.5)
    .setShadow(0, 3, 'rgba(0,0,0,0.35)', 4);
  if (fit) setFitted(t, str, { ...fit, size, bold });
  return t;
}

/**
 * Гараж на весь экран, качающаяся лампа с конусом света и пылинки в луче.
 * Камера ставит раскладку 1080×1920 в безопасную зону экрана (вырез, полоска «домой») — keepFitted;
 * фон нарисован с запасом сверху и снизу и растягивается на всю видимую область, без полос.
 * На растянутых сценах (stretchLayout) вызывать после stretchLayout.
 */
export interface BackgroundOpts {
  /** Полоса поля по x: декор висит рядом с ним (по умолчанию — как на поле 1080: панель у левого края, календарь у правого). */
  field?: () => { left: number; right: number };
  /** Интерфейс, который декор не должен задевать (шапка, кнопки, вкладки…): пересёкся — прячется. */
  avoid?: () => Rect[];
  /** Где по высоте начинается декор. */
  decorTop?: number;
  /** Точка подвеса лампы (по умолчанию — над экраном, LAMP). Экраны с вкладками вешают её ниже шапки. */
  lamp?: { x: number; y: number };
}

/**
 * Гараж за экраном: кирпичная стена с полом — повторяется по ширине (на широком экране кирпичи не растягиваются,
 * по высоте — масштаб не меньше 1), пятно тёплого света и виньетка. Перфопанель, календарь и часы — рядом с полем,
 * не крупнее своего размера; места мало или задевают интерфейс — сжимаются или прячутся (decorLayout).
 */
export function addBackground(scene: Phaser.Scene, opts: BackgroundOpts = {}) {
  const bg = scene.add.tileSprite(W / 2, H / 2, W, BG_H, 'bg').setDepth(-100);
  const pool = scene.add.image(LAMP.x + 100, 700, 'glow').setTint(0xffb46a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.2).setScale(16).setDepth(-95);
  const vignette = scene.add.image(W / 2, H / 2, 'vignette').setDepth(-66);
  const decor = (['peg', 'cal', 'clock'] as const).map((id) => scene.add.image(0, 0, `decor-${id}`).setOrigin(0, 0).setDepth(-90));
  const cover = (v: ViewRect) => {
    const sy = Math.max(v.h / BG_H, 1);
    const w = v.w + 8;
    bg.setPosition(v.cx, v.cy).setSize(w, BG_H * sy).setTileScale(sy, sy);
    bg.tilePositionX = (v.cx - w / 2) / sy;
    vignette.setPosition(v.cx, v.cy).setDisplaySize(v.w + 8, v.h + 8);
    pool.setVisible(true);
    const spots = decorLayout({ x: v.x, y: v.y, w: v.w, h: v.h }, opts.field?.() ?? { left: 190, right: 860 }, opts.avoid?.() ?? [], opts.decorTop);
    spots.forEach((sp, i) => decor[i].setVisible(sp.visible).setScale(sp.scale).setPosition(sp.x - DECOR_PAD.x * sp.scale, sp.y - DECOR_PAD.y * sp.scale));
  };
  cover(keepFitted(scene, cover));

  // Лампа на шнуре чуть покачивается, конус света качается вместе с ней.
  // Скин лампы (этап 11.2): абажур своего цвета, свет — своего (src/ui/skinArt.ts).
  const skin = equipped('lamp');
  const light = LAMP_LOOK[skin]?.light ?? null;
  const lamp = scene.add.container(opts.lamp?.x ?? LAMP.x, opts.lamp?.y ?? LAMP.y).setDepth(-70);
  const cone = scene.add.image(0, LAMP_TEX.bulbY - 10, 'cone').setOrigin(0.5, 0).setBlendMode(Phaser.BlendModes.ADD);
  if (light !== null) cone.setTint(light);
  const glow = scene.add.image(0, LAMP_TEX.bulbY, 'glow').setTint(light ?? 0xffc46b).setScale(2.4).setAlpha(0.55).setBlendMode(Phaser.BlendModes.ADD);
  lamp.add([cone, scene.add.image(0, 0, codeLampKey(scene, skin)).setOrigin(0.5, 0), glow]);
  lamp.setAngle(-1.6);
  scene.tweens.add({ targets: lamp, angle: 1.6, duration: 3200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  // Лёгкое мерцание лампы накаливания.
  scene.tweens.add({ targets: [glow, cone], alpha: { from: 1, to: 0.86 }, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  // Пылинки, медленно плывущие в луче.
  const dust = scene.add.particles(0, 0, 'dot', {
    x: { min: (opts.lamp?.x ?? LAMP.x) - 260, max: (opts.lamp?.x ?? LAMP.x) + 380 },
    y: { min: 220, max: 1500 },
    lifespan: { min: 5000, max: 9000 },
    speedX: { min: -8, max: 10 },
    speedY: { min: -10, max: 6 },
    scale: { min: 0.12, max: 0.32 },
    alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.5 },
    tint: 0xffd9a0,
    frequency: 260,
    blendMode: Phaser.BlendModes.ADD,
  });
  dust.setDepth(-60);
  dust.fastForward(6000);
  return bg;
}

export interface ButtonOpts {
  w: number;
  h: number;
  icon?: IconName;
  label?: string;
  fontSize?: number;
  primary?: boolean;
  /**
   * Рисованная иконка (этап 10Б.2, имя картинки из art.ts): кнопка — стальная плашка с заклёпками (основная — жёлтая),
   * иконка — картинка. Картинки нет или режим `code` — прежняя деревянная кнопка с иконкой icon.
   */
  art?: string;
  /** Без плашки: кнопка — то, что в неё положили (аватар в своей рамке). */
  bare?: boolean;
  /** Самая большая ширина кнопки (по умолчанию — ширина экрана с полями): длиннее — подпись в 2 строки и мельче. */
  maxW?: number;
  /** Значок валюты после подписи — цена на кнопке («Улучшить · 3 [болт]»). */
  suffix?: 'coin' | 'bolt';
  onClick: () => void;
}

/**
 * Деревянная кнопка (основная — оранжевая латунь) с иконкой и/или подписью; нажатие «вдавливает» её.
 * Растёт под содержимое (из Glowtrail): заданная w — минимум, длинная подпись на любом языке не вылезает —
 * сначала кнопка шире, потом 2 строки и до 70% размера. Срабатывает на отпускание, если нажатие началось на ней.
 */
/** Наименьшая сторона зоны нажатия кнопки, единицы раскладки (44 pt на телефоне 375 × 667 с вырезом и полоской). */
export const MIN_HIT = 150;

export class Button extends Phaser.GameObjects.Container {
  private bg: G;
  private iconG: G;
  private artImg?: Phaser.GameObjects.Image;
  private labelT?: Phaser.GameObjects.Text;
  private suffixIcon?: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  private badgeC?: Phaser.GameObjects.Container;
  /** Плашка картинкой (10В.5): ui/button_yellow (+ нажатая), button_steel или круглая button_round. */
  private face?: Plate | Phaser.GameObjects.Image;
  private facePressed?: Plate;
  private enabledState = true;
  /** Стальная кнопка: в рисованной графике (10Б) — все кнопки, как на экране уровня; в графике в коде — дерево. */
  private steel = artOn();
  /** Ширина, заданная при создании: кнопка не бывает уже, но растёт под содержимое. */
  private minW: number;
  /** Масштаб, заданный раскладкой (layoutRow), — к нему возвращается пульсация. */
  private baseScale = 1;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private opts: ButtonOpts,
  ) {
    super(scene, x, y);
    this.minW = opts.w;
    this.bg = scene.add.graphics();
    this.iconG = scene.add.graphics();
    this.add([this.bg, this.iconG]);
    if (opts.art && hasArt(scene, opts.art)) {
      this.artImg = scene.add.image(0, -3, artKey(opts.art));
      const k = (opts.h * 0.66) / Math.max(this.artImg.width, this.artImg.height);
      this.artImg.setScale(k);
      this.add(this.artImg);
    }
    if (opts.label) {
      this.labelT = scene.add
        .text(0, -3, opts.label, {
          fontFamily: FONT,
          fontSize: `${opts.fontSize ?? Math.round(opts.h * 0.36)}px`,
          color: opts.primary ? '#3a1d05' : C.text,
          align: 'center',
        })
        .setOrigin(0.5);
      this.add(this.labelT);
      if (opts.suffix) {
        this.suffixIcon = iconObj(scene, opts.suffix, 0, -3, opts.h * 0.2);
        this.add(this.suffixIcon);
      }
      this.fitLabel(opts.label);
    }
    this.redraw();
    this.setSize(this.opts.w, opts.h);
    this.setInteractive({ useHandCursor: true });
    this.fitHit();
    let pressed = false;
    this.on('pointerdown', () => {
      if (!this.enabledState) return;
      pressed = true;
      this.showPressed(true);
      scene.tweens.add({ targets: this, scaleX: this.baseScale * 0.93, scaleY: this.baseScale * 0.9, duration: 60, yoyo: true, ease: 'Quad.easeOut' });
    });
    this.on('pointerout', () => {
      pressed = false;
      this.showPressed(false);
    });
    this.on('pointerup', () => {
      this.showPressed(false);
      if (!this.enabledState || !pressed) return;
      pressed = false;
      this.opts.onClick();
      // Для тех, кто подписан на нажатие снаружи (кнопка ролика, ui/adButton.ts).
      this.emit('tap');
    });
    scene.add.existing(this);
  }

  /** Подпись не шире кнопки на экране: сначала кнопка растёт, потом — 2 строки и до 70% размера. */
  private fitLabel(label: string) {
    const { h, icon } = this.opts;
    const base = this.opts.fontSize ?? Math.round(h * 0.36);
    const avail = (this.opts.maxW ?? W - 80) - h * 0.6 - (icon ? h * 0.66 : 0) - this.suffixW();
    setFitted(this.labelT!, label, { w: avail, h: h * 0.84, lines: 2, size: base, lineSpacing: -4 });
  }

  /**
   * Зона нажатия не меньше MIN_HIT по обеим сторонам (после аудита сборки 65: кнопки 96–116 единиц — 34–42 pt на
   * телефоне, меньше 44 pt) — по центру кнопки, рисунок не меняется.
   */
  private fitHit() {
    const area = this.input?.hitArea as Phaser.Geom.Rectangle | undefined;
    if (!area) return;
    const w = this.opts.w;
    const h = this.opts.h;
    const hw = Math.max(w, MIN_HIT);
    const hh = Math.max(h, MIN_HIT);
    area.setTo((w - hw) / 2, (h - hh) / 2, hw, hh);
  }

  /** Место под значок цены после подписи (с промежутком). */
  private suffixW() {
    const ic = this.suffixIcon;
    if (!ic) return 0;
    const w = 'displayWidth' in ic && ic.displayWidth > 0 ? ic.displayWidth : this.opts.h * 0.4;
    return w + this.opts.h * 0.1;
  }

  /** Текущая ширина кнопки (с учётом роста под содержимое). */
  get buttonWidth() {
    return this.opts.w;
  }

  /** Масштаб от раскладки (ряд не влезает — все кнопки ряда меньше). */
  setBaseScale(k: number) {
    this.baseScale = k;
    this.setScale(k);
    return this;
  }

  private redraw() {
    const { h, primary, icon } = this.opts;
    // Ширина по содержимому: иконка + промежуток + подпись и поля по краям (не меньше заданной).
    const iconW = h * 0.5;
    const gap = h * 0.16;
    const labelW = (this.labelT?.width ?? 0) * (this.labelT?.scaleX ?? 1);
    const sufW = this.suffixW();
    const content = this.labelT ? (icon ? iconW + gap : 0) + labelW + sufW : 0;
    const w = Math.max(this.minW, Math.ceil(content + h * 0.6));
    if (w !== this.opts.w) {
      this.opts.w = w;
      this.setSize(w, h);
      this.fitHit();
    }
    const g = this.bg;
    g.clear();
    if (this.opts.bare) return;
    const art = this.drawFace(w, h);
    if (!art && this.artImg) {
      this.drawSteel(w, h);
      this.iconG.clear();
      this.artImg.setAlpha(this.enabledState ? 1 : 0.45);
      if (this.badgeC) this.badgeC.setPosition(w / 2 - 18, -h / 2 + 14);
      return;
    }
    if (art && this.artImg) {
      this.iconG.clear();
      this.artImg.setAlpha(this.enabledState ? 1 : 0.45);
      if (this.badgeC) this.badgeC.setPosition(w / 2 - 18, -h / 2 + 14);
      return;
    }
    const alpha = this.enabledState ? 1 : 0.45;
    if (art) {
      // Плашка картинкой уже стоит (drawFace).
    } else if (this.steel) this.drawSteel(w, h, true);
    else {
      const top = primary ? C.primary : C.buttonTop;
      const edge = primary ? C.primaryDark : C.buttonEdge;
      g.fillStyle(0x000000, 0.3 * alpha);
      g.fillRoundedRect(-w / 2 + 2, -h / 2 + 10, w, h, h * 0.3);
      g.fillStyle(edge, alpha);
      g.fillRoundedRect(-w / 2, -h / 2 + 6, w, h, h * 0.3);
      g.fillStyle(top, alpha);
      g.fillRoundedRect(-w / 2, -h / 2, w, h - 4, h * 0.3);
      g.fillStyle(0xffffff, 0.14 * alpha);
      g.fillRoundedRect(-w / 2 + 10, -h / 2 + 6, w - 20, h * 0.28, h * 0.14);
    }
    this.iconG.clear();
    if (icon) {
      drawIcon(this.iconG, icon, h * 0.62, primary ? 0x3a1d05 : 0xfff4dc);
      this.iconG.setAlpha(alpha);
    }
    // Центр лицевой части: у плашки картинкой — её середина (плашка сдвинута на 4 вниз; полосы «осторожно» на жёлтой
    // с исправлений после сборки 89 нет, низ плашки — тёмный борт); иконка и подпись — на одной высоте.
    const cy = this.face && !(this.face instanceof Phaser.GameObjects.Image) ? (primary ? 0 : 4) : -3;
    if (this.labelT && (icon || this.suffixIcon)) {
      // Иконка, подпись и значок цены — одной группой по центру кнопки.
      const left = -content / 2;
      const lx = left + (icon ? iconW + gap : 0);
      if (icon) this.iconG.setPosition(left + iconW / 2, cy);
      this.labelT.setX(lx + labelW / 2);
      if (this.suffixIcon) {
        this.suffixIcon.setPosition(lx + labelW + sufW - (sufW - this.opts.h * 0.1) / 2, cy);
        this.suffixIcon.setAlpha(this.enabledState ? 1 : 0.5);
      }
    } else {
      this.iconG.setPosition(0, cy);
      this.labelT?.setX(0);
    }
    this.labelT?.setAlpha(this.enabledState ? 1 : 0.5);
    if (this.badgeC) this.badgeC.setPosition(w / 2 - 18, -h / 2 + 14);
  }

  /**
   * Плашка кнопки картинкой (10В.5), если стальные кнопки и картинки ui/ есть: основная — button_yellow (нажатая —
   * button_yellow_pressed), остальные — button_steel, квадратная без подписи — круглая button_round. false — нет.
   */
  private drawFace(w: number, h: number): boolean {
    const sc = this.scene;
    const round = !this.labelT && Math.abs(w - h) <= h * 0.25;
    const name = round ? 'buttonRound' : this.opts.primary ? 'buttonYellow' : 'buttonSteel';
    if (!this.steel || !uiOn(sc, name)) {
      this.face?.destroy();
      this.facePressed?.destroy();
      this.face = this.facePressed = undefined;
      return false;
    }
    const a = this.enabledState ? 1 : 0.5;
    if (round) {
      if (!(this.face instanceof Phaser.GameObjects.Image)) {
        this.face?.destroy();
        this.face = uiImage(sc, 'buttonRound', 0, 0, h * 1.12);
        this.addAt(this.face, 0);
      }
      this.face.setScale(Math.min((w * 1.12) / this.face.width, (h * 1.12) / this.face.height));
    } else {
      // Картинка кнопки с тенью и тёмным бортом снизу — плашка чуть выше кнопки.
      const ph = h * 1.12;
      if (!this.face || this.face instanceof Phaser.GameObjects.Image) {
        this.face?.destroy();
        this.face = plate(sc, name, 0, 4, w, ph);
        this.addAt(this.face, 0);
        if (this.opts.primary && uiOn(sc, 'buttonYellowPressed')) {
          this.facePressed = plate(sc, 'buttonYellowPressed', 0, 7, w, ph * (183 / 194)).setVisible(false);
          this.addAt(this.facePressed, 1);
        }
      } else {
        (this.face as Plate).resize(w, ph);
        this.facePressed?.resize(w, ph * (183 / 194));
      }
    }
    this.face.setAlpha(a);
    this.facePressed?.setAlpha(a);
    if (this.labelT) {
      this.labelT.setY(this.opts.primary ? 0 : 4);
      if (!this.opts.primary) this.labelT.setColor('#ffffff').setShadow(0, 2, '#1a1d20', 4, true, true);
    }
    return true;
  }

  /** Нажатая основная кнопка картинкой — плашка button_yellow_pressed. */
  private showPressed(on: boolean) {
    if (!this.facePressed || !this.face) return;
    this.facePressed.setVisible(on);
    this.face.setVisible(!on);
  }

  /** Стальная плашка с заклёпками (основная — жёлтая), как в образце экрана уровня. */
  private drawSteel(w: number, h: number, dark = false) {
    const g = this.bg;
    const a = this.enabledState ? 1 : 0.5;
    const r = h * 0.16;
    // dark — кнопка с подписью в стальном окне: светлый текст на тёмной стали читается лучше.
    const [face, edge, hi] = this.opts.primary ? [0xf2c11d, 0x9a7406, 0xfff0a0] : dark ? [0x4f585f, 0x23282c, 0xa9b2b9] : [0x8b949c, 0x3c4247, 0xd4dadf];
    g.fillStyle(0x000000, 0.35 * a);
    g.fillRoundedRect(-w / 2 + 3, -h / 2 + 10, w, h, r);
    g.fillStyle(0x23272a, a);
    g.fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, r + 3);
    g.fillStyle(edge, a);
    g.fillRoundedRect(-w / 2, -h / 2 + 5, w, h - 5, r);
    g.fillStyle(face, a);
    g.fillRoundedRect(-w / 2, -h / 2, w, h - 9, r);
    g.fillStyle(hi, 0.35 * a);
    g.fillRoundedRect(-w / 2 + 10, -h / 2 + 6, w - 20, h * 0.16, h * 0.08);
    // Заклёпки по углам.
    for (const [x, y] of [[-w / 2 + 14, -h / 2 + 14], [w / 2 - 14, -h / 2 + 14], [-w / 2 + 14, h / 2 - 22], [w / 2 - 14, h / 2 - 22]]) {
      g.fillStyle(0x2a2d30, 0.6 * a);
      g.fillCircle(x + 1, y + 1.5, 5.5);
      g.fillStyle(0xdfe3e6, a);
      g.fillCircle(x, y, 5);
    }
  }

  /** Стальная кнопка (окна в рисованной графике, этап 10Б.5): основная — жёлтая, остальные — тёмная сталь. */
  setSteel(v: boolean) {
    if (v === this.steel) return this;
    this.steel = v;
    this.redraw();
    return this;
  }

  setEnabled(v: boolean) {
    if (v === this.enabledState) return this;
    this.enabledState = v;
    this.redraw();
    return this;
  }

  get enabled() {
    return this.enabledState;
  }

  /** Отразить значок по горизонтали (стрелка «назад» → «вперёд»); доска кнопки не отражается. */
  flipIcon() {
    this.iconG.setScale(-1, 1);
    return this;
  }

  /** Иконка кнопки; у кнопки с картинкой (art) — меняет и картинку (имя из art.ts), если она загружена. */
  setIcon(icon: IconName, art?: string) {
    this.opts.icon = icon;
    if (this.artImg && art && hasArt(this.scene, art)) this.artImg.setTexture(artKey(art));
    this.redraw();
    return this;
  }

  setLabel(label: string) {
    if (this.labelT) this.fitLabel(label);
    this.redraw();
    return this;
  }

  /** Маленький кружок с числом в углу кнопки (null — убрать). */
  setBadge(value: string | null) {
    this.badgeC?.destroy();
    this.badgeC = undefined;
    if (value === null) return this;
    const { w, h } = this.opts;
    const c = this.scene.add.container(w / 2 - 18, -h / 2 + 14);
    const t = this.scene.add.text(0, -1, value, { fontFamily: FONT, fontSize: '34px', color: '#fff' }).setOrigin(0.5).setShadow(0, 2, '#5a0a0a', 3, true, true);
    if (uiOn(this.scene, 'badge')) c.add([uiImage(this.scene, 'badge', 0, 0, 66), t]);
    else {
      const g = this.scene.add.graphics();
      g.fillStyle(C.bad, 1);
      g.fillCircle(0, 0, 26);
      g.lineStyle(5, 0x3a1d05, 1);
      g.strokeCircle(0, 0, 26);
      c.add([g, t]);
    }
    this.add(c);
    this.badgeC = c;
    return this;
  }

  /** Мягкая пульсация — привлечь внимание (после поражений, подсказка). */
  pulse(on: boolean) {
    const tw = this.getData('pulse') as Phaser.Tweens.Tween | undefined;
    tw?.stop();
    this.setScale(this.baseScale);
    if (on) {
      const k = this.baseScale * 1.08;
      this.setData('pulse', this.scene.tweens.add({ targets: this, scaleX: k, scaleY: k, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    } else this.setData('pulse', undefined);
    return this;
  }
}

/**
 * Ряд кнопок по центру cx — по их фактической ширине (кнопки растут под текст на любом языке).
 * Если ряд шире maxW, все кнопки ряда уменьшаются одинаково.
 */
export function layoutRow(buttons: Button[], cx: number, gap = 30, maxW = W - 60) {
  const total = buttons.reduce((s, b) => s + b.buttonWidth, 0) + gap * (buttons.length - 1);
  const k = Math.min(1, maxW / total);
  let x = cx - (total * k) / 2;
  for (const b of buttons) {
    b.setBaseScale(k);
    b.setX(x + (b.buttonWidth * k) / 2);
    x += (b.buttonWidth + gap) * k;
  }
}
