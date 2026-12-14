// Покрасочная камера (этап 10.2): полка-камера — ряд с подсветкой цвета камеры и брызгами краски на стенке,
// подтёки краски на доске и краскопульт с бачком этого цвета на правой стойке. Положенная деталь перекрашивается:
// краскопульт «пшикает» облачком краски, деталь меняет цвет. Общий для уровня (GameScene) и мини-стеллажа карточки правил.

import Phaser from 'phaser';
import { COLORS } from '../core/types';
import type { ShelfBox } from './layout';
import { rng, roundRect, type Ctx } from './paint';
import { PIECE_COLORS } from './theme';

export const GUN_TEX = { w: 150, h: 170 };
export const gunKey = (color: number) => `paint-gun-${COLORS[color]}`;

/** Краскопульт: стальной корпус с курком, сопло влево, сверху бачок с краской цвета камеры. */
export function drawSprayGun(ctx: Ctx, color: string) {
  const c = PIECE_COLORS[color];
  // Бачок: прозрачный стакан с краской.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  roundRect(ctx, 60, 10, 62, 66, 12);
  ctx.fill();
  ctx.fillStyle = 'rgba(230,240,245,0.55)';
  roundRect(ctx, 56, 6, 62, 66, 12);
  ctx.fill();
  const g = ctx.createLinearGradient(0, 26, 0, 72);
  g.addColorStop(0, c.light);
  g.addColorStop(0.35, c.base);
  g.addColorStop(1, c.dark);
  ctx.fillStyle = g;
  roundRect(ctx, 60, 24, 54, 44, 9);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  roundRect(ctx, 64, 28, 10, 34, 5);
  ctx.fill();
  // Крышка бачка.
  ctx.fillStyle = '#5b6168';
  roundRect(ctx, 52, 0, 70, 14, 6);
  ctx.fill();
  // Корпус пистолета.
  const body = ctx.createLinearGradient(0, 72, 0, 118);
  body.addColorStop(0, '#d7dde3');
  body.addColorStop(0.5, '#9aa3ac');
  body.addColorStop(1, '#5d656d');
  ctx.fillStyle = body;
  roundRect(ctx, 24, 74, 112, 40, 14);
  ctx.fill();
  ctx.strokeStyle = '#3c4249';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Горловина к бачку.
  ctx.fillStyle = '#7d858d';
  ctx.fillRect(78, 64, 18, 14);
  // Сопло влево.
  ctx.fillStyle = '#3c4249';
  roundRect(ctx, 2, 84, 30, 20, 6);
  ctx.fill();
  ctx.fillStyle = c.base;
  ctx.beginPath();
  ctx.arc(6, 94, 5, 0, Math.PI * 2);
  ctx.fill();
  // Рукоять и курок.
  const grip = ctx.createLinearGradient(96, 0, 132, 0);
  grip.addColorStop(0, '#30353b');
  grip.addColorStop(1, '#4c535a');
  ctx.fillStyle = grip;
  ctx.beginPath();
  ctx.moveTo(100, 110);
  ctx.lineTo(132, 110);
  ctx.lineTo(140, 166);
  ctx.lineTo(112, 166);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2a2e33';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(82, 112);
  ctx.quadraticCurveTo(76, 136, 90, 146);
  ctx.stroke();
  // Капли краски на корпусе.
  ctx.fillStyle = c.base;
  for (const [x, y, r] of [[40, 112, 5], [58, 116, 3.5], [118, 76, 4]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  roundRect(ctx, 34, 78, 70, 6, 3);
  ctx.fill();
}

/** Камера на одной полке. */
export class PaintView {
  readonly gun: Phaser.GameObjects.Image;
  readonly back: Phaser.GameObjects.Graphics;
  readonly drips: Phaser.GameObjects.Graphics;
  readonly x: number;
  readonly y: number;
  /** Центр ряда камеры (для плашки обучения). */
  readonly cx: number;
  readonly cy: number;
  private readonly hex: number;

  constructor(private scene: Phaser.Scene, box: ShelfBox, private piece: number, readonly color: number, depth = 40, backDepth = 0.5) {
    const name = COLORS[color];
    const c = PIECE_COLORS[name];
    this.hex = c.hex;
    // Стенка камеры: мягкая подсветка цвета и брызги краски (за деталями и доской).
    const top = box.baseY - box.rowH + piece * 0.12;
    this.cx = box.x;
    this.cy = (top + box.baseY) / 2;
    const w = box.right - box.left;
    this.back = scene.add.graphics().setDepth(backDepth);
    this.back.fillStyle(c.hex, 0.3);
    this.back.fillRoundedRect(box.left, top, w, box.baseY - top, 14);
    this.back.lineStyle(4, c.hex, 0.55);
    this.back.strokeRoundedRect(box.left, top, w, box.baseY - top, 14);
    const r = rng(color * 31 + Math.round(box.baseY));
    for (let k = 0; k < 14; k++) {
      this.back.fillStyle(k % 3 ? c.hex : Phaser.Display.Color.HexStringToColor(c.light).color, 0.4 + r() * 0.35);
      this.back.fillCircle(box.left + 20 + r() * (w - 40), top + 14 + r() * (box.baseY - top - 40), 3 + r() * piece * 0.07);
    }
    // Подтёки краски с доски.
    this.drips = scene.add.graphics().setDepth(backDepth + 2.5);
    this.drips.fillStyle(c.hex, 0.9);
    for (let k = 0; k < 5; k++) {
      const x = box.left + w * (0.15 + 0.18 * k + r() * 0.05);
      const y = box.baseY + piece * 0.04 + (x - box.x) * Math.tan(-0.035);
      const len = piece * (0.1 + r() * 0.16);
      this.drips.fillRoundedRect(x - 4, y, 8, len, 4);
      this.drips.fillCircle(x, y + len, 6);
    }
    // Краскопульт на правой стойке, сопло — к деталям.
    const scale = (piece * 0.92) / GUN_TEX.h;
    this.x = box.right + GUN_TEX.w * scale * 0.18;
    this.y = box.baseY - piece * 0.62;
    this.gun = scene.add.image(this.x, this.y, gunKey(color)).setScale(scale).setDepth(depth + 1);
  }

  get parts() {
    return [this.back, this.drips, this.gun];
  }

  /** Пульс — для обучения. */
  pulse(on: boolean) {
    this.scene.tweens.killTweensOf(this.gun);
    const s = this.gun.scale;
    if (on) this.scene.tweens.add({ targets: this.gun, scale: s * 1.15, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', onStop: () => this.gun.setScale(s) });
  }

  /** Краскопульт пшикает в сторону точки (x, y): отдача и облачко краски. */
  spray(points: { x: number; y: number }[]) {
    this.scene.tweens.add({ targets: this.gun, x: this.x + 10, duration: 70, yoyo: true, ease: 'Quad.easeOut' });
    for (const p of points) {
      for (let k = 0; k < 9; k++) {
        const dot = this.scene.add.circle(this.x - this.piece * 0.3, this.y + this.piece * 0.05, 4 + Math.random() * 7, this.hex, 0.9).setDepth(60);
        this.scene.tweens.add({
          targets: dot,
          x: p.x + (Math.random() - 0.5) * this.piece * 0.7,
          y: p.y + (Math.random() - 0.5) * this.piece * 0.6,
          scale: 2.2,
          alpha: 0,
          duration: 380 + Math.random() * 160,
          ease: 'Quad.easeOut',
          onComplete: () => dot.destroy(),
        });
      }
    }
  }

  destroy() {
    for (const o of this.parts) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
  }
}
