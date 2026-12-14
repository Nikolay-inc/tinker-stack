// Узкая полка (этап 10.3): правую половину доски занимает закрытый ящик с инструментом — места остаётся на
// NARROW_CAPACITY детали, четыре одинаковые здесь не собрать. Ящик стоит за деталями (выдвинутая группа проходит
// перед ним). Общий для уровня (GameScene) и мини-стеллажа карточки правил.

import Phaser from 'phaser';
import { NARROW_CAPACITY } from '../core/types';
import { SHELF_SLOPE, SHELF_TILT, slotPos, type BoardLayout } from './layout';
import { rivet, roundRect, shade, type Ctx } from './paint';

export const CHEST_TEX = { w: 300, h: 130 };

/** Ящик с инструментом: красный стальной корпус, два ящика с ручками, ручка сверху, заклёпки и полоса «осторожно». */
export function drawToolChest(ctx: Ctx) {
  const { w, h } = CHEST_TEX;
  const x = 8, y = 26, bw = w - 16, bh = h - 32;
  // Тень.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, x + 6, y + 8, bw, bh, 14);
  ctx.fill();
  // Ручка сверху.
  ctx.strokeStyle = '#3b4046';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 56, y + 4);
  ctx.lineTo(w / 2 - 48, y - 16);
  ctx.lineTo(w / 2 + 48, y - 16);
  ctx.lineTo(w / 2 + 56, y + 4);
  ctx.stroke();
  ctx.strokeStyle = '#9aa3ac';
  ctx.lineWidth = 5;
  ctx.stroke();
  // Корпус.
  const g = ctx.createLinearGradient(0, y, 0, y + bh);
  g.addColorStop(0, '#e2553f');
  g.addColorStop(0.5, '#b8321f');
  g.addColorStop(1, '#7d1f12');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, bw, bh, 14);
  ctx.fill();
  ctx.strokeStyle = shade('#7d1f12', -0.35);
  ctx.lineWidth = 5;
  ctx.stroke();
  // Крышка — светлая полоса.
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(ctx, x + 10, y + 8, bw - 20, 12, 6);
  ctx.fill();
  // Два ящика рядом, с хромированными ручками.
  for (let k = 0; k < 2; k++) {
    const dx = x + 14 + k * ((bw - 28) / 2 + 4);
    const dw = (bw - 28) / 2 - 4;
    const dy = y + 26;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    roundRect(ctx, dx, dy, dw, 38, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 3;
    ctx.stroke();
    const hg = ctx.createLinearGradient(0, dy + 14, 0, dy + 26);
    hg.addColorStop(0, '#eef2f5');
    hg.addColorStop(1, '#8d969f');
    ctx.fillStyle = hg;
    roundRect(ctx, dx + dw / 2 - 30, dy + 13, 60, 12, 6);
    ctx.fill();
  }
  // Полоса «осторожно» снизу.
  ctx.save();
  roundRect(ctx, x + 4, y + bh - 22, bw - 8, 16, 4);
  ctx.clip();
  for (let sx = x - 20; sx < x + bw + 20; sx += 28) {
    ctx.fillStyle = '#f2c230';
    ctx.beginPath();
    ctx.moveTo(sx, y + bh - 6);
    ctx.lineTo(sx + 14, y + bh - 6);
    ctx.lineTo(sx + 28, y + bh - 22);
    ctx.lineTo(sx + 14, y + bh - 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b2b2b';
    ctx.beginPath();
    ctx.moveTo(sx + 14, y + bh - 6);
    ctx.lineTo(sx + 28, y + bh - 6);
    ctx.lineTo(sx + 42, y + bh - 22);
    ctx.lineTo(sx + 28, y + bh - 22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Заклёпки по углам.
  for (const rx of [x + 12, x + bw - 12]) rivet(ctx, rx, y + 13, 5);
}

/** Ящик на узкой полке i. */
export class NarrowView {
  readonly chest: Phaser.GameObjects.Image;
  /** Центр ящика (для плашки и стрелки обучения). */
  readonly x: number;
  readonly y: number;
  /** Центр свободной части полки. */
  readonly cx: number;
  readonly cy: number;

  constructor(private scene: Phaser.Scene, L: BoardLayout, i: number, depth = 5) {
    const box = L.shelves[i];
    // Ящик занимает места NARROW_CAPACITY…CAPACITY-1 и доходит до правого края доски.
    const first = slotPos(L, i, NARROW_CAPACITY);
    const x0 = first.x - L.pitch / 2 + L.piece * 0.06;
    const x1 = box.right - 4;
    const w = x1 - x0;
    const scale = w / CHEST_TEX.w;
    const h = CHEST_TEX.h * scale;
    this.x = (x0 + x1) / 2;
    const free = slotPos(L, i, (NARROW_CAPACITY - 1) / 2);
    this.cx = free.x;
    this.cy = free.y;
    // Низ ящика — на доске (доска наклонена: правый край выше).
    this.y = box.baseY + (box.x - this.x) * SHELF_SLOPE - h / 2 + 6 * scale;
    this.chest = scene.add.image(this.x, this.y, 'narrow-chest').setDisplaySize(w, h).setRotation(SHELF_TILT).setDepth(depth);
  }

  get parts() {
    return [this.chest];
  }

  /** Пульс — для обучения. */
  pulse(on: boolean) {
    this.scene.tweens.killTweensOf(this.chest);
    const sx = this.chest.scaleX;
    const sy = this.chest.scaleY;
    if (on) this.scene.tweens.add({ targets: this.chest, scaleX: sx * 1.08, scaleY: sy * 1.08, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', onStop: () => this.chest.setScale(sx, sy) });
  }

  /** Тряска — деталь не влезла: места на полке нет. */
  shake() {
    this.scene.tweens.add({ targets: this.chest, angle: { from: this.chest.angle - 4, to: this.chest.angle }, duration: 360, ease: 'Elastic.easeOut' });
  }

  destroy() {
    for (const o of this.parts) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
  }
}
