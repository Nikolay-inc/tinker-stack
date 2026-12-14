// Мини-стеллаж для карточек правил: те же доски, детали и раскладка, что в уровне (layout.ts, garage.ts), но в
// заданной полосе экрана. Ходы — настоящие (apply из src/core/game.ts): детали переезжают, четыре одинаковые
// сливаются, собранная деталь из заказа улетает в мини-бланк. Палец показывает ход — как рука-подсказка.

import Phaser from 'phaser';
import { apply, paintOf, topGroup } from '../core/game';
import { isObstacle } from '../core/pieces';
import { LOCKED_TINT, LockView } from './lockView';
import { PaintView } from './paintView';
import { NarrowView } from './narrowView';
import type { Action, State } from '../core/types';
import { HAND_TIP, pieceKey, PIECE_TEX } from './draw';
import { drawPlank, drawRack } from './garage';
import { boardLayoutIn, SHELF_TILT, slotPos, type BoardLayout } from './layout';
import { C, FONT, W } from './theme';

/** Притушенные детали за крайней группой — как в уровне. */
const BLOCKED_TINT = 0x8a7a6a;

export class MiniRack {
  private L: BoardLayout;
  private pieces: Phaser.GameObjects.Image[][] = [];
  private planks: Phaser.GameObjects.Graphics[] = [];
  private orderIcons: { img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; piece: string; form: number; count: number }[] = [];
  private hand: Phaser.GameObjects.Image;
  private locks: (LockView | null)[] = [];
  private booths: (PaintView | null)[] = [];
  private scale: number;
  state: State;

  constructor(
    private scene: Phaser.Scene,
    state: State,
    top: number,
    bottom: number,
    /** Над стеллажом — мини-бланк заказа (высота полосы). */
    orderH = 110,
  ) {
    this.state = state;
    this.L = boardLayoutIn(state.shelves.length, top + orderH, bottom);
    this.scale = this.L.piece / PIECE_TEX;
    drawRack(scene.add.graphics().setDepth(1), this.L);
    for (const box of this.L.shelves) {
      const g = scene.add.graphics().setDepth(2);
      drawPlank(g, box.right - box.left, Math.round(this.L.piece * 0.42));
      g.setPosition(box.x, box.baseY).setRotation(SHELF_TILT);
      this.planks.push(g);
    }
    this.booths = this.L.shelves.map((box, i) => (paintOf(state, i) >= 0 ? new PaintView(scene, box, this.L.piece, paintOf(state, i), 26, 1.5) : null));
    // Узкие полки (этап 10.3) — ящик с инструментом на правой половине доски.
    this.L.shelves.forEach((_, i) => state.narrow?.[i] && new NarrowView(scene, this.L, i, 5));
    // Мини-бланк: детали заказа с числом; очередь (этап 8.3) — все бланки через стрелку.
    const forms = state.forms?.length > 1 ? state.forms : [state.orderPieces.map((piece, i) => ({ piece, count: state.need[i] }))];
    const items = forms.flatMap((f, fi) => f.map((o) => ({ ...o, form: fi })));
    const oy = top + orderH / 2 - 6;
    const og = scene.add.graphics().setDepth(1);
    const ow = Math.max(220, items.length * 170 + (forms.length - 1) * 70);
    og.fillStyle(0x000000, 0.3);
    og.fillRoundedRect(W / 2 - ow / 2 + 4, oy - 44, ow, 92, 14);
    og.fillStyle(C.paper, 1);
    og.fillRoundedRect(W / 2 - ow / 2, oy - 48, ow, 92, 14);
    let x = W / 2 - ow / 2 + 85 - 20;
    items.forEach((o, i) => {
      if (i > 0 && o.form !== items[i - 1].form) {
        scene.add.text(x - 25, oy, '→', { fontFamily: FONT, fontSize: '40px', color: C.ink }).setOrigin(0.5).setDepth(3);
        x += 70;
      }
      const img = scene.add.image(x, oy, pieceKey(o.piece)).setScale(76 / PIECE_TEX).setDepth(3);
      const label = scene.add.text(x + 46, oy + 4, '', { fontFamily: FONT, fontSize: '34px', color: C.ink }).setOrigin(0, 0.5).setDepth(3);
      this.orderIcons.push({ img, label, piece: o.piece, form: o.form, count: o.count });
      x += 170;
    });
    this.hand = scene.add.image(0, 0, 'hand').setOrigin(HAND_TIP.x, HAND_TIP.y).setScale(0.62).setDepth(30).setAlpha(0);
    this.setState(state);
  }

  private slot(i: number, k: number) {
    return slotPos(this.L, i, k);
  }

  /** Расставить детали заново (без анимации). */
  setState(s: State) {
    this.state = s;
    for (const col of this.pieces) for (const img of col) img.destroy();
    this.pieces = s.shelves.map((shelf, i) =>
      shelf.split('').map((p, k) => {
        const pos = this.slot(i, k);
        return this.scene.add.image(pos.x, pos.y, pieceKey(p)).setScale(this.scale).setDepth(10 + k).setRotation(SHELF_TILT);
      }),
    );
    // Прошлые бланки — с галочкой, текущий — сколько осталось, следующие — бледные с числом.
    const form = s.form ?? 0;
    this.orderIcons.forEach((o) => {
      const k = this.orderIcons.filter((x) => x.form === o.form).indexOf(o);
      const left = o.form < form ? 0 : o.form > form ? o.count : s.need[k];
      o.label.setText(left > 0 ? `×${left}` : '✓');
      o.img.setAlpha(o.form > form ? 0.45 : 1);
      o.label.setAlpha(o.form > form ? 0.45 : 1);
    });
    // Замки (этап 8.2): по состоянию — появились (новый круг демонстрации), открылись — убрать.
    this.L.shelves.forEach((box, i) => {
      const n = s.locks[i] ?? 0;
      const v = this.locks[i];
      if (n > 0 && !v) this.locks[i] = new LockView(this.scene, box, this.L.piece, n, 26);
      else if (n === 0 && v) {
        v.destroy();
        this.locks[i] = null;
      } else v?.label.setText(String(n));
    });
    this.refreshAccess();
  }

  private refreshAccess() {
    this.pieces.forEach((col, i) => {
      const g = topGroup(this.state.shelves[i]);
      const free = g ? g.count : 0;
      if (this.state.locks[i] > 0) return col.forEach((img) => img.setTint(LOCKED_TINT));
      col.forEach((img, k) => (k < col.length - free ? img.setTint(isObstacle(this.state.shelves[i][k]) ? 0xd6c8ba : BLOCKED_TINT) : img.clearTint()));
    });
  }

  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((res) => this.scene.tweens.add({ ...cfg, onComplete: () => res() }));
  }

  /** Пауза на анимациях Phaser (не на таймерах) — шаги не расходятся с движением. */
  wait(ms: number): Promise<void> {
    return new Promise((res) => this.scene.tweens.addCounter({ from: 0, to: 1, duration: ms, onComplete: () => res() }));
  }

  /** Палец касается точки и (если задано) тянет к другой. */
  private async finger(from: { x: number; y: number }, to?: { x: number; y: number }) {
    this.hand.setPosition(from.x + 20, from.y + 40).setAlpha(0);
    await this.tween({ targets: this.hand, alpha: 1, x: from.x, y: from.y, duration: 260 });
    await this.tween({ targets: this.hand, scale: 0.54, duration: 120, yoyo: true });
    if (to) await this.tween({ targets: this.hand, x: to.x, y: to.y, duration: 520, ease: 'Sine.easeInOut' });
  }

  hideFinger() {
    this.hand.setAlpha(0);
  }

  /** Неудачный ход: палец тянет, полка-цель трясётся, группа возвращается. */
  async fail(from: number, to: number) {
    const a = this.slot(from, Math.max(0, this.state.shelves[from].length - 1));
    const b = this.slot(to, Math.max(0, this.state.shelves[to].length - 1));
    await this.finger(a, b);
    const plank = this.planks[to];
    const lock = this.locks[from];
    if (lock) this.scene.tweens.add({ targets: lock.pad, angle: { from: -14, to: 0 }, duration: 380, ease: 'Elastic.easeOut' });
    await this.tween({ targets: plank, x: plank.x + 12, duration: 45, yoyo: true, repeat: 3 });
    this.hideFinger();
  }

  /** Ход по настоящим правилам с анимацией; magnetPos — где на экране кнопка магнита (палец нажимает её). */
  async play(a: Action, magnetPos?: { x: number; y: number }): Promise<boolean> {
    const r = apply(this.state, a);
    if (!r) return false;
    if (a.kind === 'move') {
      const src = this.state.shelves[a.from].length - 1;
      await this.finger(this.slot(a.from, src), this.slot(a.to, this.state.shelves[a.to].length));
    } else if (magnetPos && a.kind === 'magnet') {
      await this.finger(magnetPos, this.slot(a.shelf, this.state.shelves[a.shelf].length - 1));
    }
    this.hideFinger();
    // Переезд деталей.
    const moving = r.fx.moved.map((m) => ({ m, img: this.pieces[m.from][m.fromIndex] }));
    await Promise.all(
      moving.map(({ m, img }, k) => {
        const p = this.slot(m.to, m.toIndex);
        img.setDepth(20 + k).clearTint();
        return this.tween({ targets: img, x: p.x, y: p.y, duration: 320, delay: k * 40, ease: 'Sine.easeInOut' });
      }),
    );
    for (const { m, img } of moving) {
      this.pieces[m.from] = this.pieces[m.from].filter((x) => x !== img);
      this.pieces[m.to][m.toIndex] = img;
    }
    // Камера: краскопульт пшикает, детали меняют цвет (этап 10.2).
    if (r.fx.painted) {
      const f = r.fx.painted;
      this.booths[f.shelf]?.spray(f.indices.map((k) => this.slot(f.shelf, k)));
      await this.wait(160);
      for (const k of f.indices) this.pieces[f.shelf][k]?.setTexture(pieceKey(f.to));
      await this.wait(260);
    }
    // Ящик открылся: крышка отлетает, внутри — деталь (этап 8.1).
    for (const o of r.fx.opened ?? []) {
      const img = this.pieces[o.shelf][o.index];
      if (!img) continue;
      const lid = this.scene.add.image(img.x, img.y, 'piece-box').setScale(this.scale).setDepth(30).setRotation(SHELF_TILT);
      img.setTexture(pieceKey(r.state.shelves[o.shelf][o.index])).setScale(this.scale * 0.5).clearTint();
      this.scene.tweens.add({ targets: lid, y: img.y - this.L.piece, x: img.x + this.L.piece * 0.4, angle: 70, alpha: 0, duration: 480, ease: 'Quad.easeOut', onComplete: () => lid.destroy() });
      await this.tween({ targets: img, scale: this.scale, duration: 320, ease: 'Back.easeOut' });
    }
    // Слияние: четыре детали съезжаются, на их месте — деталь следующего уровня.
    if (r.fx.merge) {
      const col = this.pieces[r.fx.merge.shelf];
      const four = col.slice(col.length - 4);
      const c = this.slot(r.fx.merge.shelf, col.length - 2.5);
      await Promise.all(four.map((img) => this.tween({ targets: img, x: c.x, y: c.y, scale: this.scale * 0.6, alpha: 0.4, duration: 260, ease: 'Quad.easeIn' })));
      for (const img of four) img.destroy();
      this.pieces[r.fx.merge.shelf] = col.slice(0, col.length - 4);
      const res = this.scene.add.image(c.x, c.y, pieceKey(r.fx.merge.result)).setScale(this.scale * 0.4).setDepth(25);
      await this.tween({ targets: res, scale: this.scale * 1.15, duration: 240, ease: 'Back.easeOut' });
      if (r.fx.delivered) {
        // Деталь из заказа улетает в бланк.
        const o = this.iconOf(this.state.form ?? 0, r.fx.delivered.orderIndex);
        await this.tween({ targets: res, x: o.img.x, y: o.img.y, scale: 76 / PIECE_TEX, duration: 480, ease: 'Cubic.easeInOut' });
        await this.tween({ targets: o.img, scale: (76 / PIECE_TEX) * 1.25, duration: 120, yoyo: true });
        res.destroy();
      } else {
        const p = this.slot(r.fx.merge.shelf, this.pieces[r.fx.merge.shelf].length);
        await this.tween({ targets: res, x: p.x, y: p.y, scale: this.scale, duration: 200 });
        res.destroy();
      }
    }
    // Бланк собран — следующий открылся: ждавшие на полках детали улетают в него (этап 8.3).
    if (r.fx.form) {
      const f = r.fx.form;
      await this.wait(250);
      await Promise.all(
        f.pulled.map(async (p, k) => {
          const img = this.pieces[p.shelf][p.index];
          if (!img) return;
          const o = this.iconOf(f.index, p.orderIndex);
          o.img.setAlpha(1);
          await this.tween({ targets: img, x: o.img.x, y: o.img.y, scale: 76 / PIECE_TEX, duration: 520, delay: k * 120, ease: 'Cubic.easeInOut' });
          await this.tween({ targets: o.img, scale: (76 / PIECE_TEX) * 1.25, duration: 120, yoyo: true });
          img.destroy();
        }),
      );
      for (const p of f.pulled) this.pieces[p.shelf].splice(p.index, 1);
    }
    // Собрано колесо — замок открылся: падает вместе с цепью.
    for (const i of r.fx.locks?.opened ?? []) {
      const v = this.locks[i];
      if (!v) continue;
      this.locks[i] = null;
      await new Promise<void>((res) => v.open(res));
    }
    this.setState(r.state);
    return true;
  }

  private iconOf(form: number, orderIndex: number) {
    return this.orderIcons.filter((o) => o.form === form)[orderIndex] ?? this.orderIcons[orderIndex];
  }

  /** Подсветить деталь (новинка): тёплое кольцо вокруг. */
  ringAt(shelf: number, k: number): Phaser.GameObjects.Graphics {
    const p = this.slot(shelf, k);
    const g = this.scene.add.graphics().setDepth(28);
    g.lineStyle(6, C.primary, 1);
    g.strokeCircle(p.x, p.y, this.L.piece * 0.62);
    this.scene.tweens.add({ targets: g, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
    return g;
  }
}
