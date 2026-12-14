// Замок на полке (этап 8.2): цепь поперёк ряда и висячий замок у правого края доски. На корпусе замка — шина
// и число колёс, которые ещё нужно собрать. Общий для уровня (GameScene) и мини-стеллажа карточки правил.

import Phaser from 'phaser';
import type { ShelfBox } from './layout';
import { roundRect, shade, tyre, type Ctx } from './paint';
import { FONT } from './theme';
import { ART, artKey, hasArt } from './art';

/** Центр круглой таблички на корпусе замка-картинки (pieces/lock_closed) — доля высоты от центра. */
const PLATE_Y = 0.137;

export const LOCK_TEX = { w: 128, h: 168 };
/** Детали на закрытой полке — тусклее обычных «закрытых»: полка целиком недоступна. */
export const LOCKED_TINT = 0x6e655c;

/** Висячий замок: стальная дужка, латунный корпус, шина-эмблема и место под число. */
export function drawPadlock(ctx: Ctx) {
  const { w } = LOCK_TEX;
  const cx = w / 2;
  // Дужка.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3d4248';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(cx, 62, 34, Math.PI, 0);
  ctx.lineTo(cx + 34, 76);
  ctx.moveTo(cx - 34, 62);
  ctx.lineTo(cx - 34, 76);
  ctx.stroke();
  ctx.strokeStyle = '#a9b2bb';
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, 62, 36, Math.PI * 1.1, Math.PI * 1.45);
  ctx.stroke();
  // Корпус.
  const x = 8, y = 70, bw = w - 16, bh = 92;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, x + 3, y + 5, bw, bh, 18);
  ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + bh);
  g.addColorStop(0, '#f2c55a');
  g.addColorStop(0.5, '#d49a2a');
  g.addColorStop(1, '#9c6a16');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, bw, bh, 18);
  ctx.fill();
  ctx.strokeStyle = shade('#9c6a16', -0.35);
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, x + 8, y + 6, bw - 16, 10, 5);
  ctx.fill();
  // Шина-эмблема слева, справа — место под число (рисует сцена текстом).
  tyre(ctx, x + 30, y + bh / 2 + 4, 22);
  // Заклёпки.
  ctx.fillStyle = '#7a5210';
  for (const [rx, ry] of [[x + 10, y + bh - 10], [x + bw - 10, y + bh - 10]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Звено цепи (вид сверху и сбоку чередуются) — рисуется прямо в Graphics. */
function drawChain(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, sag: number, link: number) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(3, Math.floor(len / (link * 0.78)));
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * sag;
    const flat = k % 2 === 0;
    const lw = flat ? link : link * 0.9;
    const lh = flat ? link * 0.56 : link * 0.2;
    g.lineStyle(Math.max(3, link * 0.2), 0x2d3136, 1);
    g.strokeEllipse(x, y + 2, lw, lh);
    g.lineStyle(Math.max(2, link * 0.12), 0xb7c0c9, 1);
    g.strokeEllipse(x, y, lw, lh);
  }
}

/** Цепь с замком на одной полке. */
export class LockView {
  readonly pad: Phaser.GameObjects.Image;
  readonly label: Phaser.GameObjects.Text;
  readonly chain: Phaser.GameObjects.Graphics;
  readonly x: number;
  readonly y: number;
  private art = false;

  constructor(private scene: Phaser.Scene, box: ShelfBox, piece: number, n: number, depth = 40) {
    const scale = (piece * 0.95) / LOCK_TEX.h;
    // Замок висит на правой стойке, почти не заходя на место крайней детали.
    this.x = box.right + (LOCK_TEX.w * scale) * 0.12;
    this.y = box.baseY - piece * 0.55;
    const cy = box.baseY - piece * 0.5;
    this.chain = scene.add.graphics().setDepth(depth);
    drawChain(this.chain, box.left - 6, cy - piece * 0.12, this.x - LOCK_TEX.w * scale * 0.2, this.y - LOCK_TEX.h * scale * 0.22, piece * 0.1, piece * 0.3);
    // Замок картинкой (этап 10Б.3): число колёс — на круглой табличке корпуса.
    this.art = hasArt(scene, ART.lock(false));
    if (this.art) {
      this.pad = scene.add.image(this.x, this.y, artKey(ART.lock(false))).setDepth(depth + 1);
      const h = piece * 1.0;
      this.pad.setScale(h / this.pad.height);
      this.label = scene.add
        .text(this.x, this.y + h * PLATE_Y, String(n), { fontFamily: FONT, fontSize: `${Math.round(h * 0.2)}px`, color: '#2a2622' })
        .setOrigin(0.5)
        .setDepth(depth + 2);
      return;
    }
    this.pad = scene.add.image(this.x, this.y, 'lock-pad').setScale(scale).setDepth(depth + 1);
    const bodyY = this.y + (116 - LOCK_TEX.h / 2) * scale;
    this.label = scene.add
      .text(this.x + 24 * scale, bodyY, String(n), { fontFamily: FONT, fontSize: `${Math.round(58 * scale)}px`, color: '#3a2508' })
      .setOrigin(0.5)
      .setDepth(depth + 2);
  }

  get parts() {
    return [this.chain, this.pad, this.label];
  }

  /** Замок стал на колесо ближе: подпрыгивает, число меняется. */
  setCount(n: number) {
    this.label.setText(String(n));
    this.scene.tweens.add({ targets: [this.pad, this.label], y: '-=14', duration: 120, yoyo: true, ease: 'Quad.easeOut' });
    this.scene.tweens.add({ targets: this.label, scale: 1.5, duration: 140, yoyo: true });
  }

  /** Пульс — для обучения. */
  pulse(on: boolean) {
    this.scene.tweens.killTweensOf(this.pad);
    const s = this.pad.scale;
    if (on) this.scene.tweens.add({ targets: this.pad, scale: s * 1.15, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', onStop: () => this.pad.setScale(s) });
  }

  /** Замок открылся: дужка отскакивает, замок и цепь падают и исчезают. */
  open(onDone?: () => void) {
    this.scene.tweens.killTweensOf(this.pad);
    this.label.setText('');
    // Картинкой — дужка открыта (lock_open той же высоты).
    if (this.art && hasArt(this.scene, ART.lock(true))) {
      const h = this.pad.displayHeight;
      this.pad.setTexture(artKey(ART.lock(true)));
      this.pad.setScale(h / this.pad.height);
    }
    this.scene.tweens.add({ targets: this.pad, angle: -25, duration: 140, ease: 'Quad.easeOut' });
    this.scene.tweens.add({ targets: this.chain, y: 40, alpha: 0, duration: 420, delay: 120, ease: 'Quad.easeIn' });
    this.scene.tweens.add({
      targets: this.pad,
      y: this.y + 160,
      angle: 40,
      alpha: 0,
      duration: 520,
      delay: 160,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.destroy();
        onDone?.();
      },
    });
  }

  destroy() {
    for (const o of this.parts) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
  }
}
