// Экран уровня: полки, заказ, ходы, анимации, подсказка, магнит, экраны «Готово!» и «Почти!».

import Phaser from 'phaser';
import { sfx } from '../audio';
import { Account } from '../cloud/account';
import { markAccountAsked, shouldAskForAccount } from '../cloud/prompt';
import { SaveService } from '../save/SaveService';
import { openAuthDialog } from '../ui/AuthDialog';
import {
  apply,
  canPick,
  initialState,
  isDeadEnd,
  isWon,
  magnetCount,
  magnetTargets,
  moveCount,
  orderProgress,
  outOfMoves,
  starsFor,
  topGroup,
} from '../core/game';
import { colorOf, rankOf } from '../core/pieces';
import { hint, solvableFrom } from '../core/solver';
import type { Action, Effects, Level, State } from '../core/types';
import { LEVELS } from '../levels/index';
import { logEvent, lossStreak, recordLoss, recordSkip, recordWin, startAttempt } from '../storage';
import { addBackground, Button, drawStar, HAND_TIP, PIECE_TEX, pieceKey, text } from '../ui/draw';
import { drawPlank, drawRack } from '../ui/garage';
import { boardLayout, BUTTONS_Y, HUD_Y, ORDER_Y, SHELF_SLOPE, SHELF_TILT, slotPos, type BoardLayout } from '../ui/layout';
import { C, FONT, H, PIECE_COLORS, W } from '../ui/theme';

/** Сколько ходов добавляет «+5 ходов» на экране «Почти!». */
const EXTRA_MOVES = 5;
/** Незаметное облегчение с лимитом: +3 хода. */
const EASE_MOVES = 3;
/** После скольких поражений подряд — облегчение и «Пропустить уровень». */
const EASE_AFTER = 2;
const SKIP_AFTER = 4;
/** Притушенные детали, которые сейчас не взять (стоят за крайней группой). */
const BLOCKED_TINT = 0xb4aa9d;

type Img = Phaser.GameObjects.Image;

interface OrderSlot {
  x: number;
  y: number;
  box: Phaser.GameObjects.Container;
  count: Phaser.GameObjects.Text;
  check: Phaser.GameObjects.Graphics;
}

export class GameScene extends Phaser.Scene {
  private levelIndex = 0;
  private level!: Level;
  private state!: State;
  private history: State[] = [];
  /** Текущий лимит ходов (с облегчением и «+5»); null — без лимита. */
  private limit: number | null = null;
  /** Лимит для звёзд: с облегчением, но без «+5 ходов». */
  private starLimit: number | null = null;
  private extraUsed = false;
  private ease: 'shelf' | 'moves' | null = null;
  private undos = 0;
  private attempt = 0;
  private startTime = 0;
  private ended = false;
  private busy = false;
  private selected: number | null = null;
  private magnetArmed = false;

  private layout!: BoardLayout;
  private pieceScale = 1;
  private pieces: Img[][] = [];
  private shelfG: Phaser.GameObjects.Graphics[] = [];
  private hlG: Phaser.GameObjects.Graphics[] = [];
  private orderSlots: OrderSlot[] = [];
  private movesText!: Phaser.GameObjects.Text;
  private movesLabel!: Phaser.GameObjects.Text;
  private movesBadge!: Phaser.GameObjects.Container;
  private needle!: Phaser.GameObjects.Graphics;
  private undoBtn!: Button;
  private hintBtn!: Button;
  private magnetBtn?: Button;
  private hand!: Img;
  private handToken = 0;
  /** Объекты наглядной подсказки (стрелки, «призраки», свечение) и их анимации. */
  private guide: Phaser.GameObjects.GameObject[] = [];
  private guideTweens: Phaser.Tweens.Tween[] = [];
  private toast?: Phaser.GameObjects.Text;
  private overlay?: Phaser.GameObjects.Container;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private dust!: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor() {
    super('Game');
  }

  init(data: { levelIndex?: number }) {
    this.levelIndex = Phaser.Math.Clamp(data.levelIndex ?? 0, 0, LEVELS.length - 1);
  }

  create() {
    this.level = LEVELS[this.levelIndex];
    const streak = lossStreak(this.level.id);
    this.ease = streak >= EASE_AFTER ? (this.level.moves === null ? 'shelf' : 'moves') : null;
    this.state = initialState(this.level, { extraShelves: this.ease === 'shelf' ? 1 : 0 });
    this.limit = this.level.moves === null ? null : this.level.moves + (this.ease === 'moves' ? EASE_MOVES : 0);
    this.starLimit = this.limit;
    this.history = [];
    this.extraUsed = false;
    this.undos = 0;
    this.ended = false;
    this.busy = false;
    this.selected = null;
    this.magnetArmed = false;
    this.overlay = undefined;
    this.toast = undefined;
    this.guide = [];
    this.guideTweens = [];
    this.attempt = startAttempt(this.level.id);
    this.startTime = Date.now();
    if (this.ease) logEvent({ ev: 'auto_ease', level: this.level.id, attempt: this.attempt, ease: this.ease, added: this.ease === 'moves' ? EASE_MOVES : 1, streak });

    addBackground(this);
    this.cameras.main.fadeIn(220, 34, 21, 13);
    this.buildHud();
    this.buildOrder();
    this.buildBoard();
    this.buildButtons();

    this.sparks = this.add.particles(0, 0, 'spark', {
      speed: { min: 260, max: 720 },
      lifespan: { min: 380, max: 750 },
      scale: { start: 1.6, end: 0 },
      rotate: { min: 0, max: 360 },
      gravityY: 900,
      emitting: false,
    });
    this.sparks.setDepth(60);
    this.dust = this.add.particles(0, 0, 'dot', {
      speed: { min: 40, max: 160 },
      angle: { min: 200, max: 340 },
      lifespan: 380,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.55, end: 0 },
      tint: 0xd8b48a,
      emitting: false,
    });
    this.dust.setDepth(25);

    this.hand = this.add.image(0, 0, 'hand').setOrigin(HAND_TIP.x, HAND_TIP.y).setDepth(90).setVisible(false).setScale(0.8);

    this.events.once('shutdown', () => {
      if (!this.ended) logEvent({ ev: 'abandon', level: this.level.id, attempt: this.attempt, ms: Date.now() - this.startTime, moves: this.state.moves, undos: this.undos });
      this.tweens.killAll();
    });

    this.refreshHud();
    // Новый ход можно делать сразу, рука появляется чуть позже — после появления сцены.
    this.time.delayedCall(450, () => this.tutorialStep());
    if (streak >= EASE_AFTER) this.hintBtn.pulse(true);
  }

  // -------------------------------------------------------------------------
  // Построение экрана

  private buildHud() {
    new Button(this, 90, HUD_Y, { w: 120, h: 120, icon: 'menu', onClick: () => this.goMenu() });
    new Button(this, W - 90, HUD_Y, { w: 120, h: 120, icon: 'restart', onClick: () => this.restartLevel() });
    text(this, W / 2, HUD_Y - 22, `Уровень ${this.level.id}`, 58);
    text(this, W / 2, HUD_Y + 36, this.level.name, 34, C.textDim, false);

    // Счётчик ходов — манометр: стрелка показывает, сколько ходов осталось, цифра — точно.
    const c = this.add.container(900, ORDER_Y);
    const g = this.add.graphics();
    const R = 104;
    g.fillStyle(0x000000, 0.35);
    g.fillCircle(5, 10, R);
    g.fillStyle(0x2d2a26, 1);
    g.fillCircle(0, 0, R);
    g.fillStyle(0x8a9096, 1);
    g.fillCircle(0, 0, R - 8);
    g.fillStyle(0xf3e8cc, 1);
    g.fillCircle(0, 0, R - 16);
    // Шкала 270° и красная зона «мало ходов».
    const a0 = Phaser.Math.DegToRad(135);
    const sweep = Phaser.Math.DegToRad(270);
    g.lineStyle(12, 0xc8402e, 1);
    g.beginPath();
    g.arc(0, 0, R - 30, a0, a0 + sweep * 0.2, false);
    g.strokePath();
    for (let k = 0; k <= 10; k++) {
      const a = a0 + (sweep * k) / 10;
      g.lineStyle(k % 5 ? 3 : 5, 0x3a2a1c, 1);
      g.lineBetween(Math.cos(a) * (R - 24), Math.sin(a) * (R - 24), Math.cos(a) * (R - 38), Math.sin(a) * (R - 38));
    }
    this.needle = this.add.graphics();
    this.needle.fillStyle(0xb3261e, 1);
    this.needle.fillTriangle(-5, 0, 5, 0, 0, -(R - 30));
    this.needle.fillStyle(0x2d2a26, 1);
    this.needle.fillCircle(0, 0, 11);
    this.needle.setRotation(a0 + Math.PI / 2);
    this.movesText = this.add.text(0, 44, '', { fontFamily: FONT, fontSize: '48px', color: '#3a1d05' }).setOrigin(0.5);
    this.movesLabel = this.add.text(0, 80, '', { fontFamily: FONT, fontSize: '20px', color: '#6a4a2a' }).setOrigin(0.5);
    // Стекло с бликом.
    const glass = this.add.graphics();
    glass.fillStyle(0xffffff, 0.16);
    glass.fillEllipse(-26, -40, 90, 44);
    c.add([g, this.needle, this.movesText, this.movesLabel, glass]);
    this.movesBadge = c;
  }

  private buildOrder() {
    const items = this.level.order;
    const w = 640;
    const h = 260;
    const cx = 410;
    // Заказ-наряд на планшете с зажимом.
    const ticket = this.add.container(cx, ORDER_Y).setAngle(-1.2);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-w / 2 + 8, -h / 2 + 14, w, h, 18);
    g.fillStyle(0x6b4a2c, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    g.fillStyle(0x84603c, 1);
    g.fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 12, 15);
    g.fillStyle(C.paper, 1);
    g.fillRect(-w / 2 + 22, -h / 2 + 26, w - 44, h - 46);
    g.lineStyle(2, 0xc9ae80, 0.6);
    for (let y = -h / 2 + 84; y < h / 2 - 24; y += 42) g.lineBetween(-w / 2 + 36, y, w / 2 - 36, y);
    // Металлический зажим.
    g.fillStyle(0x6f757b, 1);
    g.fillRoundedRect(-90, -h / 2 - 16, 180, 44, 10);
    g.fillStyle(0xd6dadd, 1);
    g.fillRoundedRect(-84, -h / 2 - 12, 168, 18, 8);
    g.fillStyle(0x2d2a26, 1);
    g.fillCircle(-60, -h / 2 + 6, 6);
    g.fillCircle(60, -h / 2 + 6, 6);
    ticket.add(g);
    ticket.add(this.add.text(-w / 2 + 40, -h / 2 + 36, 'ЗАКАЗ-НАРЯД', { fontFamily: FONT, fontSize: '28px', color: C.ink }));
    this.tweens.add({ targets: ticket, angle: 0.6, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const step = Math.min(190, (w - 80) / items.length);
    this.orderSlots = items.map((o, i) => {
      const lx = (i - (items.length - 1) / 2) * step;
      const ly = 26;
      const box = this.add.container(lx, ly);
      const icon = this.add.image(0, -8, pieceKey(o.piece)).setScale(118 / PIECE_TEX);
      const count = this.add.text(54, 42, '', { fontFamily: FONT, fontSize: '38px', color: C.ink }).setOrigin(0.5);
      const check = this.add.graphics();
      check.fillStyle(C.good, 1);
      check.fillCircle(0, 0, 34);
      check.lineStyle(9, 0xffffff, 1);
      check.beginPath();
      check.moveTo(-15, 0);
      check.lineTo(-4, 12);
      check.lineTo(17, -12);
      check.strokePath();
      check.setPosition(44, 34).setVisible(false);
      box.add([icon, count, check]);
      ticket.add(box);
      // Позиция в координатах экрана (для полёта детали).
      const m = ticket.getWorldTransformMatrix();
      const p = m.transformPoint(lx, ly - 8);
      return { x: p.x, y: p.y, box, count, check };
    });
    this.refreshOrder(false);
  }

  private buildBoard() {
    const n = this.state.shelves.length;
    this.layout = boardLayout(n);
    this.pieceScale = this.layout.piece / PIECE_TEX;
    this.shelfG = [];
    this.hlG = [];
    drawRack(this.add.graphics().setDepth(0), this.layout);
    const L = this.layout;
    L.shelves.forEach((box, i) => {
      // Доска полки — своя графика, чтобы пружинить от приземления деталей.
      const g = this.add.graphics().setDepth(1);
      drawPlank(g, box.right - box.left, Math.round(L.piece * 0.42));
      g.setPosition(box.x, box.baseY).setRotation(SHELF_TILT);
      this.shelfG.push(g);
      this.hlG.push(this.add.graphics().setDepth(2));
      // Нажимать можно по всему ряду, включая место справа, куда выдвигается группа.
      const x0 = box.left - 10;
      const x1 = box.right + L.pull + 40;
      const zone = this.add.zone((x0 + x1) / 2, box.baseY - box.rowH / 2 + 12, x1 - x0, box.rowH).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.onShelfTap(i));
    });
    this.buildPieces();
  }

  /** Центр детали k на полке i. */
  private slot(i: number, k: number) {
    return slotPos(this.layout, i, k);
  }

  private buildPieces(popShelves?: Set<number>) {
    for (const col of this.pieces) for (const s of col) s.destroy();
    this.pieces = this.state.shelves.map((shelf, i) =>
      shelf.split('').map((p, k) => {
        const pos = this.slot(i, k);
        const img = this.add.image(pos.x, pos.y, pieceKey(p)).setScale(this.pieceScale).setDepth(10 + k).setRotation(SHELF_TILT);
        if (popShelves?.has(i)) {
          img.setScale(this.pieceScale * 0.6).setAlpha(0.3);
          this.tweens.add({ targets: img, scale: this.pieceScale, alpha: 1, duration: 220, delay: k * 30, ease: 'Back.easeOut' });
        }
        return img;
      }),
    );
    this.refreshAccess();
  }

  /**
   * Что можно взять: крайняя правая группа на каждой полке — яркая, детали за ней притушены.
   * Так видно без слов, что брать можно только с открытого края.
   */
  private refreshAccess() {
    this.pieces.forEach((col, i) => {
      const g = topGroup(this.state.shelves[i]);
      const free = g ? g.count : 0;
      col.forEach((img, k) => {
        if (!img.active) return;
        if (k < col.length - free) img.setTint(BLOCKED_TINT);
        else img.clearTint();
      });
    });
  }

  private buildButtons() {
    const y = BUTTONS_Y;
    const caption = (x: number, s: string) => text(this, x, y + 100, s, 32, C.textDim, false);
    this.undoBtn = new Button(this, 200, y, { w: 230, h: 150, icon: 'undo', onClick: () => this.undo() });
    caption(200, 'Отменить');
    this.hintBtn = new Button(this, 540, y, { w: 230, h: 150, icon: 'bulb', primary: true, onClick: () => this.onHint() });
    caption(540, 'Подсказка');
    if (this.level.magnet) {
      this.magnetBtn = new Button(this, 880, y, { w: 230, h: 150, icon: 'magnet', onClick: () => this.onMagnet() });
      caption(880, 'Магнит');
    }
  }

  // -------------------------------------------------------------------------
  // HUD

  private remaining(s: State = this.state): number | null {
    return this.limit === null ? null : this.limit - s.moves;
  }

  private refreshHud() {
    const rem = this.remaining();
    // Стрелка манометра: доля оставшихся ходов (без лимита — стоит на максимуме).
    const frac = rem === null || !this.limit ? 1 : Phaser.Math.Clamp(rem / this.limit, 0, 1);
    const angle = Phaser.Math.DegToRad(135 + 270 * frac) + Math.PI / 2;
    this.tweens.killTweensOf(this.needle);
    this.tweens.add({ targets: this.needle, rotation: angle, duration: 420, ease: 'Back.easeOut' });
    if (rem === null) {
      this.movesText.setText('∞').setFontSize(54);
      this.movesLabel.setText('ходов');
    } else {
      this.movesText.setText(String(Math.max(0, rem))).setFontSize(48);
      this.movesLabel.setText(plural(rem, 'ход', 'хода', 'ходов'));
      this.movesText.setColor(rem <= 3 ? '#b3200f' : '#3a1d05');
    }
    this.undoBtn.setEnabled(this.history.length > 0);
    if (this.magnetBtn) {
      const can = !this.state.magnetUsed;
      this.magnetBtn.setEnabled(can && magnetTargets(this.state).length > 0);
      this.magnetBtn.setBadge(can ? '1' : null);
    }
  }

  private bumpMoves() {
    this.tweens.add({ targets: this.movesBadge, scale: 1.12, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
  }

  private refreshOrder(animate: boolean, justDone?: number) {
    this.level.order.forEach((_, i) => {
      const slot = this.orderSlots[i];
      const left = this.state.need[i];
      slot.count.setText(left > 0 ? `×${left}` : '').setVisible(left > 0);
      const wasDone = slot.check.visible;
      slot.check.setVisible(left === 0);
      slot.box.setAlpha(left === 0 ? 0.85 : 1);
      if (animate && i === justDone) {
        this.tweens.add({ targets: slot.box, scale: 1.3, duration: 130, yoyo: true, ease: 'Back.easeOut' });
        if (left === 0 && !wasDone) {
          slot.check.setScale(0);
          this.tweens.add({ targets: slot.check, scale: 1, duration: 320, ease: 'Back.easeOut' });
        }
      }
    });
  }

  // -------------------------------------------------------------------------
  // Ввод

  private onShelfTap(i: number) {
    if (this.busy || this.ended) return;
    this.hideHand();
    this.clearToast();
    if (this.magnetArmed) {
      if (magnetCount(this.state, i) > 0) {
        this.setMagnetArmed(false);
        this.doAction({ kind: 'magnet', shelf: i });
      } else {
        sfx.invalid();
        this.shakeShelf(i);
        this.tutorialStep();
      }
      return;
    }
    if (this.selected === null) {
      if (!this.state.shelves[i]) {
        sfx.tap();
        this.tutorialStep();
        return;
      }
      if (!canPick(this.state, i)) {
        sfx.invalid();
        this.shakeShelf(i);
        this.tutorialStep();
        return;
      }
      this.select(i);
    } else if (this.selected === i) {
      this.deselect(true);
    } else if (moveCount(this.state, this.selected, i) > 0) {
      const from = this.selected;
      this.selected = null;
      this.drawHighlights();
      this.doAction({ kind: 'move', from, to: i });
      return;
    } else {
      sfx.invalid();
      this.shakeShelf(i, true);
      this.deselect(false);
    }
    this.tutorialStep();
  }

  private select(i: number) {
    this.selected = i;
    sfx.pick();
    const g = topGroup(this.state.shelves[i])!;
    const col = this.pieces[i];
    for (let k = col.length - g.count; k < col.length; k++) {
      const img = col[k];
      this.tweens.killTweensOf(img);
      // Группа выдвигается с полки вправо и чуть приподнимается — «взял в руку».
      const pos = this.slot(i, k);
      const up = pos.y - this.layout.pull * SHELF_SLOPE - this.layout.piece * 0.16;
      img.setDepth(40 + k);
      this.tweens.add({
        targets: img,
        x: pos.x + this.layout.pull,
        y: up,
        scaleX: this.pieceScale * 1.08,
        scaleY: this.pieceScale * 1.08,
        duration: 170,
        delay: (col.length - 1 - k) * 25,
        ease: 'Back.easeOut',
        onComplete: () => {
          // Лёгкое покачивание, пока группа в руке.
          this.tweens.add({ targets: img, y: up - 10, duration: 480, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        },
      });
    }
    this.drawHighlights();
  }

  private deselect(withSound: boolean) {
    const i = this.selected;
    this.selected = null;
    if (i === null) return;
    if (withSound) sfx.drop();
    const col = this.pieces[i];
    col.forEach((img, k) => {
      this.tweens.killTweensOf(img);
      const pos = this.slot(i, k);
      this.tweens.add({
        targets: img,
        x: pos.x,
        y: pos.y,
        scaleX: this.pieceScale,
        scaleY: this.pieceScale,
        duration: 160,
        ease: 'Bounce.easeOut',
        onComplete: () => img.setDepth(10 + k),
      });
    });
    this.drawHighlights();
  }

  /** Подсветка: выбранная полка, полки, куда можно положить, цели магнита. */
  private drawHighlights() {
    const targets = new Set<number>();
    if (this.selected !== null) this.state.shelves.forEach((_, j) => moveCount(this.state, this.selected!, j) > 0 && targets.add(j));
    const magnet = new Set(this.magnetArmed ? magnetTargets(this.state) : []);
    this.layout.shelves.forEach((box, i) => {
      const g = this.hlG[i];
      g.clear();
      this.tweens.killTweensOf(g);
      g.setAlpha(1);
      let color: number | null = null;
      let width = 8;
      if (i === this.selected) color = C.select;
      else if (targets.has(i)) {
        color = 0xfff0c0;
        width = 5;
      } else if (magnet.has(i)) color = 0x7fd0ff;
      if (color === null) return;
      g.lineStyle(width, color, 0.95);
      const x0 = box.left - 14;
      const x1 = box.right + (i === this.selected ? this.layout.pull : 0) + 14;
      g.strokeRoundedRect(x0, box.baseY - box.rowH + 22, x1 - x0, box.rowH - 4, 18);
      if (i !== this.selected) this.tweens.add({ targets: g, alpha: 0.35, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
  }

  private shakeShelf(i: number, red = false) {
    const targets: Phaser.GameObjects.GameObject[] = [this.shelfG[i], this.hlG[i], ...this.pieces[i]];
    const x0 = new Map(targets.map((t) => [t, (t as Img).x]));
    this.tweens.add({
      targets,
      x: { getEnd: (t: Img) => x0.get(t)! + 14 },
      duration: 45,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.easeInOut',
      onComplete: () => targets.forEach((t) => ((t as Img).x = x0.get(t)!)),
    });
    if (red) for (const p of this.pieces[i]) {
      p.setTint(0xff8a80);
      this.time.delayedCall(260, () => this.refreshAccess());
    }
  }

  // -------------------------------------------------------------------------
  // Действия и анимации

  private doAction(a: Action) {
    const r = apply(this.state, a);
    if (!r) return;
    this.history.push(this.state);
    this.state = r.state;
    this.busy = true;
    this.hintBtn.pulse(false);
    this.undoBtn.pulse(false);
    this.undoBtn.setBadge(null);
    if (a.kind === 'magnet') {
      sfx.magnet();
      logEvent({ ev: 'magnet_used', level: this.level.id, attempt: this.attempt, moves: this.state.moves });
      this.magnetBtn && this.tweens.add({ targets: this.magnetBtn, angle: { from: -18, to: 0 }, duration: 420, ease: 'Elastic.easeOut' });
    } else this.bumpMoves();
    this.refreshHud();
    this.animateMove(r.fx, a.kind === 'magnet', () => {
      if (r.fx.merge) this.animateMerge(r.fx, () => this.afterAction());
      else this.afterAction();
    });
  }

  /** Перелёт деталей по дуге с поворотом, приземление с приплющиванием и пылью. */
  private animateMove(fx: Effects, magnet: boolean, done: () => void) {
    let last = 0;
    const landed = new Set<number>();
    fx.moved.forEach((m, j) => {
      const img = this.pieces[m.from].pop()!;
      this.pieces[m.to][m.toIndex] = img;
      this.tweens.killTweensOf(img);
      const from = { x: img.x, y: img.y };
      const to = this.slot(m.to, m.toIndex);
      const dx = to.x - from.x;
      // Полки друг над другом: деталь выносится дугой вправо, из стеллажа, и заходит обратно.
      const ctrl = this.arcCtrl(from, to);
      const dist = Math.hypot(dx, to.y - from.y);
      const duration = Math.min(460, 230 + dist * 0.12) + (magnet ? 80 : 0);
      const delay = j * (magnet ? 70 : 55);
      const spin = Math.sign(dx || 1) * (magnet ? 1.2 : 0.35);
      img.setDepth(50 + j);
      last = Math.max(last, delay + duration);
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration,
        delay,
        ease: 'Sine.easeInOut',
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          const u = 1 - t;
          img.x = u * u * from.x + 2 * u * t * ctrl.x + t * t * to.x;
          img.y = u * u * from.y + 2 * u * t * ctrl.y + t * t * to.y;
          img.rotation = SHELF_TILT + Math.sin(t * Math.PI) * spin;
          const stretch = 1 + Math.sin(t * Math.PI) * 0.12;
          img.setScale(this.pieceScale / Math.sqrt(stretch), this.pieceScale * stretch);
        },
        onComplete: () => {
          img.rotation = SHELF_TILT;
          img.setDepth(10 + m.toIndex);
          img.setScale(this.pieceScale * 1.22, this.pieceScale * 0.78);
          this.tweens.add({ targets: img, scaleX: this.pieceScale, scaleY: this.pieceScale, duration: 240, ease: 'Back.easeOut' });
          sfx.place(j);
          this.dust.explode(5, to.x, to.y + this.layout.piece * 0.42);
          if (!landed.has(m.to)) {
            landed.add(m.to);
            this.wobbleShelf(m.to);
          }
          // Соседи на полке чуть отскакивают от удара.
          this.pieces[m.to].slice(0, m.toIndex).forEach((p, k) => {
            if (fx.moved.some((mm) => mm.to === m.to && mm.toIndex === k)) return;
            this.tweens.add({ targets: p, x: this.slot(m.to, k).x - 6, duration: 60, yoyo: true, ease: 'Quad.easeOut' });
          });
        },
      });
    });
    this.time.delayedCall(last + 40, done);
  }

  private wobbleShelf(i: number) {
    const g = this.shelfG[i];
    const y0 = this.layout.shelves[i].baseY;
    this.tweens.add({ targets: g, y: y0 + 5, duration: 70, yoyo: true, ease: 'Quad.easeOut', onComplete: () => g.setY(y0) });
  }

  /** Слияние: дрожь, схлопывание в центр, вспышка, искры, тряска; новая деталь выпрыгивает. */
  private animateMerge(fx: Effects, done: () => void) {
    const m = fx.merge!;
    const col = this.pieces[m.shelf];
    const four = col.splice(col.length - 4, 4);
    const { x: cx, y: cy } = this.slot(m.shelf, col.length + 1.5);
    const rank = rankOf(m.result);
    const tint = PIECE_COLORS[colorOf(m.result)].hex;

    // 1. Предвкушение: детали дрожат и светлеют.
    four.forEach((img, k) => {
      this.tweens.add({ targets: img, y: img.y + (k % 2 ? 6 : -6), duration: 35, yoyo: true, repeat: 2 });
      img.setTintFill(0xffffff);
      this.time.delayedCall(60, () => img.active && img.clearTint());
      this.time.delayedCall(120, () => img.active && img.setTintFill(0xfff4dc));
    });
    // 2. Схлопывание.
    this.time.delayedCall(170, () => {
      four.forEach((img, k) => {
        img.clearTint();
        this.tweens.add({
          targets: img,
          x: cx,
          y: cy,
          rotation: (k % 2 ? 1 : -1) * 1.4,
          scale: this.pieceScale * 0.55,
          duration: 190,
          ease: 'Back.easeIn',
        });
      });
    });
    // 3. Вспышка и новая деталь.
    this.time.delayedCall(370, () => {
      four.forEach((img) => img.destroy());
      sfx.merge(rank);
      const glow = this.add.image(cx, cy, 'glow').setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(55).setScale(0.4);
      this.tweens.add({ targets: glow, scale: rank === 3 ? 6 : 4.2, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => glow.destroy() });
      const ring = this.add.graphics().setDepth(56).setPosition(cx, cy);
      const ringR = { r: 20 };
      this.tweens.add({
        targets: ringR,
        r: this.layout.piece * (rank === 3 ? 1.8 : 1.3),
        duration: 380,
        ease: 'Cubic.easeOut',
        onUpdate: (tw) => {
          ring.clear();
          ring.lineStyle(10 * (1 - tw.progress) + 2, 0xffffff, 1 - tw.progress);
          ring.strokeCircle(0, 0, ringR.r);
        },
        onComplete: () => ring.destroy(),
      });
      this.sparks.setParticleTint(tint);
      this.sparks.explode(rank === 3 ? 26 : 16, cx, cy);
      this.sparks.setParticleTint(0xffffff);
      this.sparks.explode(rank === 3 ? 12 : 6, cx, cy);
      this.cameras.main.shake(rank === 3 ? 220 : 120, rank === 3 ? 0.008 : 0.004);
      if (rank === 3) this.cameras.main.zoomTo(1.025, 90, 'Quad.easeOut', false, (_c, p) => p === 1 && this.cameras.main.zoomTo(1, 220));

      const img = this.add.image(cx, cy, pieceKey(m.result)).setScale(0).setDepth(58);
      this.tweens.add({
        targets: img,
        scale: this.pieceScale * 1.4,
        rotation: { from: -0.6, to: SHELF_TILT },
        duration: 220,
        ease: 'Back.easeOut',
        onComplete: () => this.tweens.add({ targets: img, scale: this.pieceScale, duration: 140, ease: 'Quad.easeOut' }),
      });

      if (fx.delivered) {
        // Деталь из заказа улетает в бланк; ход можно делать, пока она летит.
        this.time.delayedCall(330, () => {
          this.flyToOrder(img, fx.delivered!.orderIndex, () => {
            if (isWon(this.state)) this.win();
          });
          if (!isWon(this.state)) done();
        });
      } else {
        const k = col.length;
        col.push(img);
        this.time.delayedCall(380, () => {
          // Новая деталь съезжает к стойке и встаёт на своё место.
          const pos = this.slot(m.shelf, k);
          this.tweens.add({
            targets: img,
            x: pos.x,
            y: pos.y,
            rotation: SHELF_TILT - (Math.PI * 2) / 3,
            duration: 300,
            ease: 'Bounce.easeOut',
            onComplete: () => {
              img.setDepth(10 + k).setRotation(SHELF_TILT);
              done();
            },
          });
        });
      }
    });
  }

  private flyToOrder(img: Img, orderIndex: number, done: () => void) {
    const slot = this.orderSlots[orderIndex];
    const from = { x: img.x, y: img.y };
    const ctrl = { x: (from.x + slot.x) / 2 + (slot.x > from.x ? -160 : 160), y: Math.min(from.y, slot.y) - 220 };
    const endScale = 118 / PIECE_TEX;
    const startScale = img.scale;
    const trail = this.add.particles(0, 0, 'spark', {
      follow: img,
      lifespan: 360,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [0xffffff, PIECE_COLORS[colorOf(this.level.order[orderIndex].piece)].hex],
      frequency: 22,
      blendMode: Phaser.BlendModes.ADD,
    });
    trail.setDepth(61);
    img.setDepth(62);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 620,
      ease: 'Cubic.easeIn',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        const u = 1 - t;
        img.x = u * u * from.x + 2 * u * t * ctrl.x + t * t * slot.x;
        img.y = u * u * from.y + 2 * u * t * ctrl.y + t * t * slot.y;
        img.rotation = t * Math.PI * 2;
        img.setScale(startScale + (endScale - startScale) * t);
      },
      onComplete: () => {
        img.destroy();
        trail.stop();
        this.time.delayedCall(400, () => trail.destroy());
        sfx.deliver();
        this.sparks.setParticleTint(C.star);
        this.sparks.explode(14, slot.x, slot.y);
        this.refreshOrder(true, orderIndex);
        done();
      },
    });
  }

  private afterAction() {
    this.busy = false;
    this.refreshAccess();
    this.refreshHud();
    if (isWon(this.state)) return; // победу покажет полёт в заказ
    if (outOfMoves(this.state, this.limit)) this.showAlmost('moves');
    else if (isDeadEnd(this.state)) this.showAlmost('stuck');
    else this.tutorialStep();
  }

  private undo() {
    if (this.busy || this.ended || !this.history.length) return;
    this.closeOverlay();
    this.hideHand();
    this.clearToast();
    const prev = this.state;
    this.state = this.history.pop()!;
    this.undos++;
    this.selected = null;
    this.setMagnetArmed(false);
    sfx.undo();
    const changed = new Set<number>();
    this.state.shelves.forEach((s, i) => s !== prev.shelves[i] && changed.add(i));
    this.buildPieces(changed);
    this.drawHighlights();
    this.refreshOrder(false);
    this.refreshHud();
    this.undoBtn.setBadge(null);
    this.undoBtn.pulse(false);
    this.bumpMoves();
    this.tutorialStep();
  }

  private restartLevel() {
    if (this.busy && !this.ended) return;
    sfx.tap();
    this.scene.restart({ levelIndex: this.levelIndex });
  }

  private goMenu() {
    sfx.tap();
    this.scene.start('Menu');
  }

  // -------------------------------------------------------------------------
  // Магнит и подсказка

  private onMagnet() {
    if (this.busy || this.ended || this.state.magnetUsed) return;
    this.hideHand();
    if (this.selected !== null) this.deselect(false);
    this.setMagnetArmed(!this.magnetArmed);
    sfx.tap();
    this.tutorialStep();
  }

  private setMagnetArmed(v: boolean) {
    this.magnetArmed = v;
    this.magnetBtn?.pulse(v);
    this.drawHighlights();
  }

  private onHint() {
    if (this.busy || this.ended) return;
    this.hintBtn.pulse(false);
    this.clearToast();
    sfx.hint();
    logEvent({ ev: 'hint_used', level: this.level.id, attempt: this.attempt, moves: this.state.moves });
    if (this.selected !== null) this.deselect(false);
    const h = hint(this.state, this.remaining());
    if (h.kind === 'action') {
      this.showGuide(h.action, 3);
      return;
    }
    // Из текущего положения не успеть — ищем ближайшее решаемое состояние в истории.
    for (let k = 1; k <= this.history.length; k++) {
      const s = this.history[this.history.length - k];
      if (solvableFrom(s, this.remaining(s))) {
        this.showToast(k === 1 ? 'Отмени последний ход' : `Отмени ${k} ${plural(k, 'ход', 'хода', 'ходов')}`);
        this.undoBtn.setBadge(String(k)).pulse(true);
        this.pointHand([{ x: this.undoBtn.x, y: this.undoBtn.y }], 3);
        return;
      }
    }
    this.showToast('Попробуй заново');
  }

  /** Обучение: на уровне 1 подсказка показывает каждый ход, на уровне 6 — магнит. */
  private tutorialStep() {
    if (this.ended || this.busy) return;
    if (this.level.tutorial === 'moves' && !this.magnetArmed) {
      const h = hint(this.state, this.remaining());
      if (h.kind === 'action' && h.action.kind === 'move' && (this.selected === null || this.selected === h.action.from)) {
        this.showGuide(h.action, -1);
      }
    } else if (this.level.tutorial === 'magnet' && !this.state.magnetUsed && this.magnetBtn) {
      const targets = magnetTargets(this.state).sort((a, b) => magnetCount(this.state, b) - magnetCount(this.state, a));
      if (!targets.length) return;
      if (this.magnetArmed) this.showGuide({ kind: 'magnet', shelf: targets[0] }, -1);
      else if (this.selected === null) this.pointHand([{ x: this.magnetBtn.x, y: this.magnetBtn.y }], -1);
    }
  }

  private shelfPoint(i: number) {
    const n = this.state.shelves[i].length;
    return this.slot(i, Math.max(0, n - 1));
  }

  /** Контрольная точка дуги перелёта: деталь выносится вправо из стеллажа и заходит обратно. */
  private arcCtrl(a: { x: number; y: number }, b: { x: number; y: number }) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return { x: Math.max(a.x, b.x) + 110 + Math.abs(dy) * 0.18, y: (a.y + b.y) / 2 - 50 - Math.abs(dx) * 0.1 };
  }

  /** Дуга подсказки — шире полёта, чтобы стрелка между соседними полками была длинной и заметной. */
  private guideCtrl(a: { x: number; y: number }, b: { x: number; y: number }) {
    return { x: Math.max(a.x, b.x) + 210 + Math.abs(b.y - a.y) * 0.12, y: (a.y + b.y) / 2 };
  }

  private bezier(a: { x: number; y: number }, c: { x: number; y: number }, b: { x: number; y: number }, t: number) {
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
  }

  /**
   * Наглядная подсказка действия (обучение и кнопка «Подсказка»):
   * подсвечена группа, которую надо взять, стрелка по дуге показывает, куда она полетит,
   * на месте назначения — полупрозрачные «призраки» деталей, а палец тянет деталь по стрелке.
   */
  private showGuide(a: Action, loops: number) {
    this.hideHand();
    const r = apply(this.state, a);
    if (!r) return;
    const moved = r.fx.moved;
    // Откуда: место детали на полке, а если группа уже выдвинута (выбрана) — её выдвинутое положение.
    const sources = moved.map((m) => {
      const p = this.slot(m.from, m.fromIndex);
      if (this.selected !== m.from) return p;
      return { x: p.x + this.layout.pull, y: p.y - this.layout.pull * SHELF_SLOPE - this.layout.piece * 0.16 };
    });
    const targets = moved.map((m) => this.slot(m.to, m.toIndex));
    const size = this.layout.piece;
    moved.forEach((m, j) => {
      // Тёплое свечение под деталями, которые нужно взять.
      const glow = this.add.image(sources[j].x, sources[j].y, 'glow').setTint(0xffd66b).setBlendMode(Phaser.BlendModes.ADD).setDepth(9);
      glow.setScale((size / 128) * 2.1).setAlpha(0.5);
      this.guideTween(this.tweens.add({ targets: glow, alpha: 0.95, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
      // «Призрак» детали на месте, куда она встанет.
      const ghost = this.add.image(targets[j].x, targets[j].y, pieceKey(m.piece)).setScale(this.pieceScale).setRotation(SHELF_TILT).setDepth(9).setAlpha(0.2);
      this.guideTween(this.tweens.add({ targets: ghost, alpha: 0.55, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
      this.guide.push(glow, ghost);
    });
    // Стрелка — по одной с каждой полки-источника (у магнита их может быть несколько).
    const seen = new Set<number>();
    moved.forEach((m, j) => {
      if (seen.has(m.from)) return;
      seen.add(m.from);
      this.guideArrow(sources[j], targets[j]);
    });
    if (a.kind === 'move') {
      if (this.selected === a.from) this.pointHand([targets[0]], loops);
      else this.dragHand(sources[0], targets[0], loops);
    } else if (this.magnetArmed) this.pointHand([this.shelfPoint(a.shelf)], loops);
    else if (this.magnetBtn) this.pointHand([{ x: this.magnetBtn.x, y: this.magnetBtn.y }, this.shelfPoint(a.shelf)], loops);
  }

  /** Стрелка по дуге перелёта с бегущим пунктиром и наконечником. */
  private guideArrow(a: { x: number; y: number }, b: { x: number; y: number }) {
    const c = this.guideCtrl(a, b);
    const gap = this.layout.piece * 0.42;
    // Обрезаем концы, чтобы стрелка начиналась и заканчивалась у края детали.
    let t0 = 0;
    while (t0 < 0.5 && Phaser.Math.Distance.BetweenPoints(this.bezier(a, c, b, t0), a) < gap) t0 += 0.01;
    let t1 = 1;
    while (t1 > 0.5 && Phaser.Math.Distance.BetweenPoints(this.bezier(a, c, b, t1), b) < gap) t1 -= 0.01;
    const N = 48;
    const pts = Array.from({ length: N + 1 }, (_, k) => this.bezier(a, c, b, t0 + ((t1 - t0) * k) / N));
    const len = [0];
    for (let k = 1; k <= N; k++) len.push(len[k - 1] + Phaser.Math.Distance.BetweenPoints(pts[k - 1], pts[k]));
    const tip = pts[N];
    const back = pts[N - 4];
    const ang = Math.atan2(tip.y - back.y, tip.x - back.x);
    const head = (size: number) => [
      tip.x + Math.cos(ang) * size * 0.35,
      tip.y + Math.sin(ang) * size * 0.35,
      tip.x + Math.cos(ang + 2.5) * size,
      tip.y + Math.sin(ang + 2.5) * size,
      tip.x + Math.cos(ang - 2.5) * size,
      tip.y + Math.sin(ang - 2.5) * size,
    ] as const;
    const g = this.add.graphics().setDepth(86);
    const DASH = 46;
    const draw = (off: number) => {
      g.clear();
      g.lineStyle(22, 0x2a1408, 0.4);
      g.strokePoints(pts);
      g.lineStyle(12, 0xffd66b, 1);
      for (let k = 1; k <= N - 2; k++) {
        const mid = (len[k - 1] + len[k]) / 2;
        if ((((mid - off) % DASH) + DASH) % DASH < 28) g.lineBetween(pts[k - 1].x, pts[k - 1].y, pts[k].x, pts[k].y);
      }
      g.fillStyle(0x2a1408, 0.55);
      g.fillTriangle(...head(52));
      g.fillStyle(0xffd66b, 1);
      g.fillTriangle(...head(40));
    };
    draw(0);
    this.guide.push(g);
    this.guideTween(this.tweens.addCounter({ from: 0, to: DASH, duration: 650, repeat: -1, onUpdate: (tw) => draw(tw.getValue() ?? 0) }));
  }

  private guideTween(tw: Phaser.Tweens.Tween) {
    this.guideTweens.push(tw);
  }

  private clearGuide() {
    for (const tw of this.guideTweens) tw.remove();
    this.guideTweens = [];
    for (const o of this.guide) o.destroy();
    this.guide = [];
  }

  /** Палец нажимает на деталь, тянет её по стрелке и отпускает на месте назначения. */
  private dragHand(a: { x: number; y: number }, b: { x: number; y: number }, loops: number) {
    const token = ++this.handToken;
    this.tweens.killTweensOf(this.hand);
    const c = this.guideCtrl(a, b);
    const off = 20;
    this.hand.setFlipY(false).setOrigin(HAND_TIP.x, HAND_TIP.y).setVisible(true);
    const cycle = (left: number) => {
      if (token !== this.handToken) return;
      if (left <= 0) {
        this.hand.setVisible(false);
        return;
      }
      this.hand.setPosition(a.x + off, a.y + off + 30).setAlpha(0).setScale(0.8);
      const alive = () => token === this.handToken;
      // Появился → нажал → тянет по дуге → отпустил → исчез.
      this.tweens.add({
        targets: this.hand,
        y: a.y + off,
        alpha: 1,
        duration: 260,
        ease: 'Sine.easeOut',
        onComplete: () =>
          alive() &&
          this.tweens.add({
            targets: this.hand,
            scale: 0.66,
            duration: 140,
            ease: 'Quad.easeOut',
            onComplete: () =>
              alive() &&
              this.tweens.addCounter({
                from: 0,
                to: 1,
                duration: 900,
                ease: 'Sine.easeInOut',
                onUpdate: (tw) => {
                  if (!alive()) return;
                  const p = this.bezier(a, c, b, tw.getValue() ?? 0);
                  this.hand.setPosition(p.x + off, p.y + off);
                },
                onComplete: () =>
                  alive() &&
                  this.tweens.add({
                    targets: this.hand,
                    scale: 0.8,
                    duration: 160,
                    ease: 'Back.easeOut',
                    hold: 260,
                    onComplete: () =>
                      alive() &&
                      this.tweens.add({
                        targets: this.hand,
                        alpha: 0,
                        duration: 220,
                        onComplete: () => alive() && this.time.delayedCall(260, () => cycle(left - 1)),
                      }),
                  }),
              }),
          }),
      });
    };
    cycle(loops < 0 ? Infinity : loops);
  }

  /** Рука по очереди «нажимает» на точки. loops = −1 — бесконечно (обучение). */
  private pointHand(points: { x: number; y: number }[], loops: number) {
    const token = ++this.handToken;
    this.tweens.killTweensOf(this.hand);
    // У нижних кнопок рука переворачивается и показывает сверху, чтобы не уходить за край экрана.
    const aim = (p: { y: number }) => {
      const flip = p.y > H - 320;
      this.hand.setFlipY(flip).setOrigin(HAND_TIP.x, flip ? 1 - HAND_TIP.y : HAND_TIP.y);
      return flip ? -20 : 20;
    };
    this.hand.setVisible(true).setAlpha(0).setScale(0.8);
    const o0 = aim(points[0]);
    this.hand.setPosition(points[0].x + 60, points[0].y + o0 * 4.5);
    let i = 0;
    let left = loops * points.length;
    const next = () => {
      if (token !== this.handToken) return;
      if (loops >= 0 && left-- <= 0) {
        this.tweens.add({ targets: this.hand, alpha: 0, duration: 200, onComplete: () => token === this.handToken && this.hand.setVisible(false) });
        return;
      }
      const p = points[i % points.length];
      i++;
      const offset = aim(p);
      this.tweens.add({
        targets: this.hand,
        x: p.x + Math.abs(offset),
        y: p.y + offset,
        alpha: 1,
        duration: 420,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          if (token !== this.handToken) return;
          this.tweens.add({
            targets: this.hand,
            scale: 0.68,
            y: p.y + offset * 0.6,
            duration: 130,
            yoyo: true,
            hold: 80,
            ease: 'Quad.easeOut',
            onComplete: () => this.time.delayedCall(points.length === 1 ? 380 : 160, next),
          });
        },
      });
    };
    next();
  }

  private hideHand() {
    this.handToken++;
    this.tweens.killTweensOf(this.hand);
    this.hand.setVisible(false);
    this.clearGuide();
  }

  private showToast(msg: string) {
    this.clearToast();
    const t = text(this, W / 2, BUTTONS_Y - 150, msg, 42).setDepth(80).setAlpha(0);
    t.setBackgroundColor('rgba(40,22,10,0.85)').setPadding(28, 14, 28, 14);
    this.tweens.add({ targets: t, alpha: 1, y: BUTTONS_Y - 165, duration: 200 });
    this.toast = t;
  }

  private clearToast() {
    this.toast?.destroy();
    this.toast = undefined;
  }

  // -------------------------------------------------------------------------
  // Конец уровня

  private win() {
    if (this.ended) return;
    this.ended = true;
    this.hideHand();
    const stars = starsFor(this.level, { moves: this.state.moves, limit: this.starLimit, undos: this.undos });
    recordWin(this.level.id, stars, LEVELS.length);
    logEvent({
      ev: 'win',
      level: this.level.id,
      attempt: this.attempt,
      ms: Date.now() - this.startTime,
      moves: this.state.moves,
      limit: this.limit ?? undefined,
      stars,
      undos: this.undos,
    });
    sfx.win();
    // Конфетти из стружки цветов уровня и прыжок оставшихся деталей.
    const tints = [...new Set(this.level.order.map((o) => PIECE_COLORS[colorOf(o.piece)].hex)), C.star, 0xffffff];
    const confetti = this.add.particles(0, -420, 'chip', {
      x: { min: 0, max: W },
      speedY: { min: 300, max: 700 },
      speedX: { min: -120, max: 120 },
      rotate: { start: 0, end: 720 },
      lifespan: 3200,
      gravityY: 300,
      scale: { min: 0.8, max: 1.6 },
      tint: tints,
      quantity: 6,
      frequency: 30,
    });
    confetti.setDepth(95);
    this.time.delayedCall(900, () => confetti.stop());
    this.pieces.forEach((col, i) =>
      col.forEach((img, k) => this.tweens.add({ targets: img, y: img.y - 40, duration: 180, delay: i * 50 + k * 20, yoyo: true, ease: 'Quad.easeOut' })),
    );
    this.time.delayedCall(750, () => this.showWin(stars));
  }

  private panel(h: number, title: string) {
    this.closeOverlay();
    const c = this.add.container(0, 0).setDepth(100);
    const dim = this.add.rectangle(W / 2, H / 2, W * 4, H * 4, 0x120a05, 0.7).setInteractive();
    const w = 880;
    const y0 = H / 2 - h / 2;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.4);
    g.fillRoundedRect(W / 2 - w / 2 + 8, y0 + 16, w, h, 40);
    g.fillStyle(C.woodDark, 1);
    g.fillRoundedRect(W / 2 - w / 2, y0 + 8, w, h, 40);
    g.fillStyle(C.wood, 1);
    g.fillRoundedRect(W / 2 - w / 2, y0, w, h - 6, 40);
    g.fillStyle(C.panel, 1);
    g.fillRoundedRect(W / 2 - w / 2 + 24, y0 + 24, w - 48, h - 54, 26);
    g.fillStyle(C.brass, 1);
    for (const [x, y] of [
      [W / 2 - w / 2 + 12, y0 + 12],
      [W / 2 + w / 2 - 12, y0 + 12],
      [W / 2 - w / 2 + 12, y0 + h - 18],
      [W / 2 + w / 2 - 12, y0 + h - 18],
    ])
      g.fillCircle(x, y, 8);
    c.add([dim, g, text(this, W / 2, y0 + 100, title, 76)]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 200 });
    g.setScale(0.9);
    g.setPosition((W / 2) * 0.1, (H / 2) * 0.1);
    this.tweens.add({ targets: g, scale: 1, x: 0, y: 0, duration: 320, ease: 'Back.easeOut' });
    this.overlay = c;
    return { c, y0 };
  }

  private closeOverlay() {
    this.overlay?.destroy();
    this.overlay = undefined;
  }

  private showWin(stars: number) {
    const { c, y0 } = this.panel(860, 'Заказ готов!');
    const sg = this.add.graphics();
    c.add(sg);
    const sy = y0 + 300;
    for (let i = 0; i < 3; i++) drawStar(sg, W / 2 + (i - 1) * 190, sy + (i === 1 ? -26 : 0), 82, C.starEmpty);
    for (let i = 0; i < stars; i++) {
      const s = this.add.graphics().setPosition(W / 2 + (i - 1) * 190, sy + (i === 1 ? -26 : 0)).setScale(0);
      drawStar(s, 0, 0, 82, C.star);
      drawStar(s, -12, -14, 26, 0xffffff, 0.45);
      c.add(s);
      this.tweens.add({
        targets: s,
        scale: 1,
        angle: { from: -40, to: 0 },
        duration: 380,
        delay: 250 + i * 260,
        ease: 'Back.easeOut',
        onStart: () => sfx.star(i),
        onComplete: () => {
          this.sparks.setParticleTint(C.star);
          this.sparks.explode(10, s.x, s.y);
        },
      });
    }
    const info =
      this.level.moves === null
        ? `Ходов: ${this.state.moves}   Отмен: ${this.undos}`
        : `Ходов: ${this.state.moves}   Осталось: ${Math.max(0, (this.limit ?? 0) - this.state.moves)}`;
    c.add(text(this, W / 2, y0 + 470, info, 40, C.textDim, false));
    const last = this.levelIndex >= LEVELS.length - 1;
    c.add(
      new Button(this, W / 2, y0 + 600, {
        w: 560,
        h: 140,
        icon: last ? 'menu' : 'play',
        label: last ? 'В меню' : 'Дальше',
        primary: true,
        onClick: () => (last ? this.goMenu() : this.scene.restart({ levelIndex: this.levelIndex + 1 })),
      }),
    );
    c.add(new Button(this, W / 2 - 150, y0 + 745, { w: 250, h: 100, icon: 'restart', onClick: () => this.restartLevel() }));
    c.add(new Button(this, W / 2 + 150, y0 + 745, { w: 250, h: 100, icon: 'menu', onClick: () => this.goMenu() }));
    // Первая победа гостя: один раз предлагаем войти или зарегистрироваться, чтобы прогресс не потерялся.
    if (shouldAskForAccount(SaveService.load(), { signedIn: Account.user !== null, configured: Account.configured })) {
      this.time.delayedCall(1400, () => {
        if (!this.scene.isActive() || Account.user) return;
        markAccountAsked();
        openAuthDialog('register', {
          intro: {
            title: 'Сохрани прогресс',
            text: 'Первый заказ готов! Зарегистрируйся или войди — прогресс сохранится в облаке, и можно будет играть на любом устройстве.',
          },
          later: true,
        });
      });
    }
  }

  /** «Почти!» — тупик или кончились ходы. Попытка ещё не проиграна: можно отменить ход или взять +5. */
  private showAlmost(reason: 'moves' | 'stuck') {
    this.hideHand();
    this.selected = null;
    this.setMagnetArmed(false);
    sfx.lose();
    const streakIfLost = lossStreak(this.level.id) + 1;
    const canExtra = reason === 'moves' && !this.extraUsed;
    const canSkip = streakIfLost >= SKIP_AFTER && this.levelIndex < LEVELS.length - 1;
    const h = 900 + (canSkip ? 140 : 0);
    const { c, y0 } = this.panel(h, 'Почти!');
    c.add(text(this, W / 2, y0 + 180, reason === 'moves' ? 'Ходы закончились' : 'Ходов больше нет', 42, C.textDim, false));

    // Прогресс заказа.
    const prog = orderProgress(this.level, this.state);
    const n = this.level.order.length;
    this.level.order.forEach((o, i) => {
      const x = W / 2 + (i - (n - 1) / 2) * 200;
      const y = y0 + 310;
      const done = this.state.need[i] === 0;
      const icon = this.add.image(x, y, pieceKey(o.piece)).setScale(120 / PIECE_TEX).setAlpha(done ? 1 : 0.55);
      c.add(icon);
      if (done) {
        const g = this.add.graphics().setPosition(x + 44, y + 36);
        g.fillStyle(C.good, 1);
        g.fillCircle(0, 0, 28);
        g.lineStyle(8, 0xffffff, 1);
        g.beginPath();
        g.moveTo(-12, 0);
        g.lineTo(-3, 10);
        g.lineTo(14, -10);
        g.strokePath();
        c.add(g);
      } else c.add(text(this, x + 48, y + 42, `×${this.state.need[i]}`, 36));
    });
    c.add(text(this, W / 2, y0 + 425, `Собрано ${prog.done} из ${prog.total}`, 40));

    let y = y0 + 545;
    if (canExtra) {
      c.add(
        new Button(this, W / 2, y, {
          w: 600,
          h: 130,
          icon: 'plus',
          label: `${EXTRA_MOVES} ходов`,
          primary: true,
          onClick: () => {
            this.extraUsed = true;
            this.limit = (this.limit ?? 0) + EXTRA_MOVES;
            logEvent({ ev: 'extra_moves', level: this.level.id, attempt: this.attempt, moves: this.state.moves, added: EXTRA_MOVES });
            sfx.merge(2);
            this.closeOverlay();
            this.refreshHud();
            this.bumpMoves();
            this.tutorialStep();
          },
        }),
      );
      y += 150;
    }
    c.add(
      new Button(this, W / 2, y, {
        w: 600,
        h: 120,
        icon: 'undo',
        label: 'Отменить ход',
        primary: !canExtra,
        onClick: () => this.undo(),
      }),
    );
    y += 145;
    c.add(new Button(this, W / 2, y, { w: 600, h: 120, icon: 'restart', label: 'Заново', onClick: () => this.endAsLoss(reason, () => this.scene.restart({ levelIndex: this.levelIndex })) }));
    y += 145;
    if (canSkip) {
      c.add(
        new Button(this, W / 2, y, {
          w: 600,
          h: 110,
          icon: 'skip',
          label: 'Пропустить',
          fontSize: 40,
          onClick: () =>
            this.endAsLoss(reason, () => {
              recordSkip(this.level.id, LEVELS.length);
              logEvent({ ev: 'level_skipped', level: this.level.id, attempt: this.attempt });
              this.scene.restart({ levelIndex: this.levelIndex + 1 });
            }),
        }),
      );
    }
  }

  /** Игрок признал поражение (заново / пропустить): пишем в лог и серию. */
  private endAsLoss(reason: 'moves' | 'stuck', next: () => void) {
    if (this.ended) return;
    this.ended = true;
    const streak = recordLoss(this.level.id);
    logEvent({
      ev: 'lose',
      level: this.level.id,
      attempt: this.attempt,
      ms: Date.now() - this.startTime,
      moves: this.state.moves,
      limit: this.limit ?? undefined,
      undos: this.undos,
      reason,
      streak,
    });
    sfx.tap();
    next();
  }
}

function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}
