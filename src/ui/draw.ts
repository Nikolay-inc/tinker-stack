// Вся графика рисуется в коде: детали, фон мастерской, полки, иконки, кнопки, рука-подсказка.

import Phaser from 'phaser';
import { COLORS, MAX_RANK } from '../core/types';
import { code } from '../core/pieces';
import { C, FONT, FONT_BODY, H, W } from './theme';
import { drawPiece, PIECE_TEX } from './parts';
import { BG_H, CAR_H, CAR_W, CONE_TEX, drawCar, drawCone, drawGarage, drawLamp, LAMP, LAMP_TEX } from './garage';

export { PIECE_TEX };

type G = Phaser.GameObjects.Graphics;
type Ctx = CanvasRenderingContext2D;

export const pieceKey = (p: string) => `piece-${p}`;

/** Создаёт все текстуры один раз при загрузке. */
export function createTextures(scene: Phaser.Scene) {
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
  canvasTex(scene, 'lamp', LAMP_TEX.w, LAMP_TEX.h, drawLamp);
  canvasTex(scene, 'cone', CONE_TEX.w, CONE_TEX.h, drawCone);
  canvasTex(scene, 'car', CAR_W, CAR_H, (ctx) => drawCar(ctx, 0, 0, 1));
  canvasTex(scene, 'hand', 150, 190, drawHand);
  for (const c of COLORS) for (let r = 1; r <= MAX_RANK; r++) {
    const p = code(c, r as 1 | 2 | 3);
    canvasTex(scene, pieceKey(p), PIECE_TEX, PIECE_TEX, (ctx) => drawPiece(ctx, c, r));
  }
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
  | 'user';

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
      const a = -Math.PI * 0.35;
      arrowHead(g, Math.cos(a) * r + s * 0.06, Math.sin(a) * r + s * 0.02, a + Math.PI * 0.55, s * 0.26);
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

export function text(scene: Phaser.Scene, x: number, y: number, str: string, size: number, color = C.text, bold = true) {
  return scene.add
    .text(x, y, str, {
      fontFamily: bold ? FONT : FONT_BODY,
      fontSize: `${size}px`,
      color,
      align: 'center',
    })
    .setOrigin(0.5)
    .setShadow(0, 3, 'rgba(0,0,0,0.35)', 4);
}

/**
 * Гараж на весь экран, качающаяся лампа с конусом света и пылинки в луче; камера центрируется.
 * Игра рисуется в поле 1080×1920, а в режиме EXPAND холст занимает весь экран: лишнее место
 * по краям заполняет фон (он нарисован с запасом сверху и снизу), без полос.
 */
export function addBackground(scene: Phaser.Scene) {
  const bg = scene.add.image(W / 2, H / 2, 'bg').setDepth(-100);
  const fit = () => {
    const { width, height } = scene.scale;
    scene.cameras.main.setScroll(-(width - W) / 2, -(height - H) / 2);
    bg.setScale(Math.max(width / W, height / BG_H, 1));
  };
  fit();
  scene.scale.on('resize', fit);
  scene.events.once('shutdown', () => scene.scale.off('resize', fit));

  // Лампа на шнуре чуть покачивается, конус света качается вместе с ней.
  const lamp = scene.add.container(LAMP.x, LAMP.y).setDepth(-70);
  const cone = scene.add.image(0, LAMP_TEX.bulbY - 10, 'cone').setOrigin(0.5, 0).setBlendMode(Phaser.BlendModes.ADD);
  const glow = scene.add.image(0, LAMP_TEX.bulbY, 'glow').setTint(0xffc46b).setScale(2.4).setAlpha(0.55).setBlendMode(Phaser.BlendModes.ADD);
  lamp.add([cone, scene.add.image(0, 0, 'lamp').setOrigin(0.5, 0), glow]);
  lamp.setAngle(-1.6);
  scene.tweens.add({ targets: lamp, angle: 1.6, duration: 3200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  // Лёгкое мерцание лампы накаливания.
  scene.tweens.add({ targets: [glow, cone], alpha: { from: 1, to: 0.86 }, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  // Пылинки, медленно плывущие в луче.
  const dust = scene.add.particles(0, 0, 'dot', {
    x: { min: LAMP.x - 260, max: LAMP.x + 380 },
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
  onClick: () => void;
}

/** Деревянная кнопка (основная — оранжевая латунь) с иконкой и/или подписью; нажатие «вдавливает» её. */
export class Button extends Phaser.GameObjects.Container {
  private bg: G;
  private iconG: G;
  private labelT?: Phaser.GameObjects.Text;
  private badgeC?: Phaser.GameObjects.Container;
  private enabledState = true;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private opts: ButtonOpts,
  ) {
    super(scene, x, y);
    this.bg = scene.add.graphics();
    this.iconG = scene.add.graphics();
    this.add([this.bg, this.iconG]);
    if (opts.label) {
      const iconShift = opts.icon ? opts.h * 0.32 : 0;
      this.labelT = scene.add
        .text(iconShift, -3, opts.label, {
          fontFamily: FONT,
          fontSize: `${opts.fontSize ?? Math.round(opts.h * 0.36)}px`,
          color: opts.primary ? '#3a1d05' : C.text,
          fontStyle: 'normal',
        })
        .setOrigin(0.5);
      this.add(this.labelT);
    }
    this.redraw();
    this.setSize(opts.w, opts.h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => {
      if (!this.enabledState) return;
      scene.tweens.add({ targets: this, scaleX: 0.93, scaleY: 0.9, duration: 60, yoyo: true, ease: 'Quad.easeOut' });
      this.opts.onClick();
    });
    scene.add.existing(this);
  }

  private redraw() {
    const { w, h, primary, icon, label } = this.opts;
    const g = this.bg;
    g.clear();
    const top = primary ? C.primary : C.buttonTop;
    const edge = primary ? C.primaryDark : C.buttonEdge;
    const alpha = this.enabledState ? 1 : 0.45;
    g.fillStyle(0x000000, 0.3 * alpha);
    g.fillRoundedRect(-w / 2 + 2, -h / 2 + 10, w, h, h * 0.3);
    g.fillStyle(edge, alpha);
    g.fillRoundedRect(-w / 2, -h / 2 + 6, w, h, h * 0.3);
    g.fillStyle(top, alpha);
    g.fillRoundedRect(-w / 2, -h / 2, w, h - 4, h * 0.3);
    g.fillStyle(0xffffff, 0.14 * alpha);
    g.fillRoundedRect(-w / 2 + 10, -h / 2 + 6, w - 20, h * 0.28, h * 0.14);
    this.iconG.clear();
    if (icon) {
      const s = h * 0.62;
      const ix = label ? -this.labelWidth() / 2 - s * 0.1 : 0;
      this.iconG.setPosition(ix, -3);
      drawIcon(this.iconG, icon, s, primary ? 0x3a1d05 : 0xfff4dc);
      this.iconG.setAlpha(alpha);
    }
    this.labelT?.setAlpha(this.enabledState ? 1 : 0.5);
  }

  private labelWidth() {
    return this.labelT ? this.labelT.width : 0;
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

  setIcon(icon: IconName) {
    this.opts.icon = icon;
    this.redraw();
    return this;
  }

  setLabel(label: string) {
    this.labelT?.setText(label);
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
    const g = this.scene.add.graphics();
    g.fillStyle(C.bad, 1);
    g.fillCircle(0, 0, 26);
    g.lineStyle(5, 0x3a1d05, 1);
    g.strokeCircle(0, 0, 26);
    const t = this.scene.add.text(0, -1, value, { fontFamily: FONT, fontSize: '30px', color: '#fff', fontStyle: 'normal' }).setOrigin(0.5);
    c.add([g, t]);
    this.add(c);
    this.badgeC = c;
    return this;
  }

  /** Мягкая пульсация — привлечь внимание (после поражений, подсказка). */
  pulse(on: boolean) {
    const tw = this.getData('pulse') as Phaser.Tweens.Tween | undefined;
    tw?.stop();
    this.setScale(1);
    if (on) {
      this.setData(
        'pulse',
        this.scene.tweens.add({ targets: this, scaleX: 1.08, scaleY: 1.08, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }),
      );
    } else this.setData('pulse', undefined);
    return this;
  }
}
