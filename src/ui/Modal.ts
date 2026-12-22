// Модальное окно под любой язык (перенесено из Glowtrail, оформлено в гаражном стиле): затемнение,
// деревянная рамка с латунными заклёпками по центру безопасной зоны, содержимое складывается сверху вниз,
// окно растёт по высоте под текст и не выходит за экран (если не влезает — уменьшается целиком).
// Закрытие — крестиком, тапом по фону (начатым на фоне) или кнопкой. data 'panel' = {w, h} — для проверки вёрстки.

import { drawSteelPlate, steelWindows } from './steelPlate';
import Phaser from 'phaser';
import { sfx } from '../audio';
import { drawIcon, layoutRow, type Button } from './draw';
import { C, H, W } from './theme';
import { MODAL_MAX_W, SPACE, TYPE } from './typo';
import { fitLines, uiText } from './UIText';
import { currentView } from './viewport';
import { pushBack } from '../backNav';
import { plate, uiImage, uiOn } from './uiArt';

export interface ModalOpts {
  w?: number;
  depth?: number;
  /** Крестик в углу и тап по фону закрывают окно. */
  closable?: boolean;
  onClose?: () => void;
  /** Без анимации появления (окно перерисовано: другая вкладка). */
  instant?: boolean;
  /** Внутренние поля. */
  pad?: number;
}

type Obj = Phaser.GameObjects.GameObject & { setPosition: (x: number, y: number) => unknown };
type Item = { obj: Obj; h: number; gap: number };

export class Modal {
  readonly root: Phaser.GameObjects.Container;
  readonly body: Phaser.GameObjects.Container;
  readonly w: number;
  readonly pad: number;
  private items: Item[] = [];
  private panel: Phaser.GameObjects.Graphics;
  private closed = false;
  private offBack: () => void;
  height = 0;

  constructor(
    readonly scene: Phaser.Scene,
    private opts: ModalOpts = {},
  ) {
    const view = currentView(scene);
    this.w = Math.min(opts.w ?? 880, MODAL_MAX_W);
    this.pad = Math.max(opts.pad ?? SPACE.pad, SPACE.pad);
    this.root = scene.add.container(0, 0).setDepth(opts.depth ?? 100);
    const dim = scene.add.rectangle(W / 2, H / 2, W * 4, H * 4, 0x120a05, 0.72).setInteractive();
    this.root.add(dim);
    this.body = scene.add.container(W / 2, view.cy);
    this.panel = scene.add.graphics();
    this.body.add(this.panel);
    this.root.add(this.body);
    // Закрывает только тап, начатый на фоне: палец, уехавший с кнопки за край окна, окно не закрывает.
    let downOnDim = false;
    dim.on('pointerdown', () => (downOnDim = true));
    if (opts.closable !== false) dim.on('pointerup', () => downOnDim && this.close());
    // «Назад» на Android закрывает окно, как тап по фону; окно без закрытия (нужно выбрать) — «Назад» ждёт выбора.
    this.offBack = pushBack(() => opts.closable !== false && this.close());
    this.root.once(Phaser.GameObjects.Events.DESTROY, () => this.offBack());
  }

  /** Ширина содержимого (без полей). */
  get inner() {
    return this.w - this.pad * 2;
  }

  /** Добавить объект (центр по x = 0) высотой h; gap — отступ после (не меньше 12 pt узкого экрана). */
  add<T extends Obj>(obj: T, h: number, gap: number = SPACE.gap): T {
    this.body.add(obj);
    this.items.push({ obj, h, gap: Math.max(gap, SPACE.gap) });
    return obj;
  }

  space(h: number) {
    this.items.push({ obj: this.scene.add.zone(0, 0, 1, 1), h, gap: 0 });
  }

  /** Ширина под заголовок: по бокам место под крестик (симметрично — заголовок остаётся по центру). */
  get titleW() {
    return this.inner - (this.opts.closable !== false ? 2 * Math.max(0, 124 - this.pad) : 0);
  }

  title(str: string, size: number = TYPE.title * 1.25, color: string = C.text) {
    // Картинками (10В.5) — заголовок на красной ленте ribbon: хвосты ленты по бокам, текст светлый с тенью.
    if (uiOn(this.scene, 'ribbon')) {
      const base = Math.max(size, TYPE.body);
      const one = !fitLines(str, { w: this.ribbonTextW, size: base, lines: 1 }).ellipsis;
      const t = uiText(this.scene, 0, 0, str, { w: this.ribbonTextW, lines: one ? 1 : 2, size: base, color });
      return (this.addTitle(t, t.height), t);
    }
    const t = uiText(this.scene, 0, 0, str, { w: this.titleW, lines: 2, size: Math.max(size, TYPE.body), color });
    return this.add(t, t.height), t;
  }

  /**
   * Ширина текста на ленте заголовка: лента шире окна на 40, хвосты — по 70 пикселей файла в масштабе высоты, по
   * краям средней части — заклёпки (по ~60 с каждой стороны): текст на них не заходит.
   */
  get ribbonTextW() {
    return this.w + 40 - 2 * ((70 * 118) / 161) - 60 - 120;
  }

  /**
   * Заголовок окна: картинками (10В.5) — на красной ленте ribbon (свисает за рамку), текст светлый с тенью;
   * иначе — как есть. h — высота объекта заголовка.
   */
  addTitle<T extends Obj>(obj: T, h: number): T {
    if (!uiOn(this.scene, 'ribbon')) return this.add(obj, h);
    if (obj instanceof Phaser.GameObjects.Text) obj.setColor('#fff4dc').setShadow(0, 3, '#4a0d0d', 4, true, true);
    obj.setPosition(0, -8);
    const rh = Math.max(118, h + 56);
    const c = this.scene.add.container(0, 0, [plate(this.scene, 'ribbon', 0, 0, this.w + 40, rh), obj]);
    this.add(c, rh);
    return obj;
  }

  /** Текст по центру системным шрифтом; размер не меньше подписи (13 pt узкого экрана). */
  text(str: string, size: number = TYPE.body, color: string = C.textDim, lines = 4, bold = false) {
    const t = uiText(this.scene, 0, 0, str, { w: this.inner, lines, size: Math.max(size, TYPE.caption), color, bold, lineSpacing: 4 });
    return this.add(t, t.height), t;
  }

  /**
   * Ряд по центру: элементы слева направо с отступом gap, по вертикали — по центру ряда. w — ширина каждого
   * элемента (как он нарисован вокруг своей точки 0,0). Не влезает — ряд уменьшается целиком.
   */
  row(parts: { obj: Obj; w: number }[], h: number, gap: number = SPACE.gap) {
    const c = this.scene.add.container(0, 0);
    const total = parts.reduce((s, p) => s + p.w, 0) + gap * (parts.length - 1);
    const k = Math.min(1, this.inner / Math.max(1, total));
    let x = -total / 2;
    for (const p of parts) {
      p.obj.setPosition(x + p.w / 2, 0);
      c.add(p.obj);
      x += p.w + gap;
    }
    c.setScale(k);
    return this.add(c, h * k), c;
  }

  /** Ряд кнопок по центру (по фактической ширине, не шире окна). */
  buttons(list: Button[], gap = 30) {
    if (steelWindows()) for (const b of list) b.setSteel(true);
    const c = this.scene.add.container(0, 0, list);
    layoutRow(list, 0, gap, this.inner);
    const h = Math.max(...list.map((b) => b.height * b.scaleY));
    return this.add(c, h + 8), c;
  }

  /** Разложить содержимое, нарисовать рамку по центру безопасной зоны, показать. */
  open() {
    const pad = this.pad;
    const total = this.items.reduce((s, it, i) => s + it.h + (i < this.items.length - 1 ? it.gap : 0), 0);
    const h = total + pad * 2 + 20;
    this.height = h;
    let y = -h / 2 + pad + 10;
    for (const it of this.items) {
      it.obj.setPosition(0, y + it.h / 2);
      y += it.h + it.gap;
    }
    // Деревянная рамка: тень, торец, лицевая доска, тёмная вставка, латунные заклёпки.
    const g = this.panel;
    const w = this.w;
    const r = 40;
    g.clear();
    // В рисованной графике (этап 10Б.5) — стальная плашка с заклёпками, кнопки окна — стальные (основная — жёлтая).
    if (uiOn(this.scene, 'panelLarge')) {
      // Окно картинкой (10В.5): panel_large через 9-slice, заклёпки — в углах; под ним — тень.
      g.fillStyle(0x000000, 0.4);
      g.fillRoundedRect(-w / 2 + 10, -h / 2 + 18, w, h, r);
      this.body.addAt(plate(this.scene, 'panelLarge', 0, 0, w, h), 1);
    } else if (steelWindows()) drawSteelPlate(g, -w / 2, -h / 2, w, h, r);
    else {
      g.fillStyle(0x000000, 0.4);
      g.fillRoundedRect(-w / 2 + 8, -h / 2 + 16, w, h, r);
      g.fillStyle(C.woodDark, 1);
      g.fillRoundedRect(-w / 2, -h / 2 + 8, w, h, r);
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h - 6, r);
      g.fillStyle(C.panel, 1);
      g.fillRoundedRect(-w / 2 + 24, -h / 2 + 24, w - 48, h - 54, 26);
      g.fillStyle(C.brass, 1);
      for (const [x, yy] of [
        [-w / 2 + 12, -h / 2 + 12],
        [w / 2 - 12, -h / 2 + 12],
        [-w / 2 + 12, h / 2 - 18],
        [w / 2 - 12, h / 2 - 18],
      ])
        g.fillCircle(x, yy, 8);
    }
    // Тап по рамке не закрывает окно.
    const blocker = this.scene.add.zone(0, 0, w, h).setInteractive();
    this.body.addAt(blocker, uiOn(this.scene, 'panelLarge') ? 2 : 1);
    if (this.opts.closable !== false) {
      // Картинками — круглая кнопка на углу рамки, над лентой заголовка.
      const corner = uiOn(this.scene, 'buttonClose');
      const x = corner ? w / 2 - 26 : w / 2 - 70;
      const cy = corner ? -h / 2 + 26 : -h / 2 + 70;
      let cg: Phaser.GameObjects.GameObject;
      if (uiOn(this.scene, 'buttonClose')) cg = uiImage(this.scene, 'buttonClose', x, cy, 96);
      else {
        const gg = this.scene.add.graphics().setPosition(x, cy);
        gg.fillStyle(0x000000, 0.3);
        gg.fillCircle(0, 0, 38);
        drawIcon(gg, 'close', 44, 0xfff4dc);
        cg = gg;
      }
      const z = this.scene.add.zone(x, cy, 100, 100).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => this.close());
      this.body.add([cg, z]);
    }
    // Не влезает в безопасную зону — уменьшаем окно целиком.
    const view = currentView(this.scene);
    const k = Math.min(1, (view.safeBottom - view.safeTop - 40) / h, (Math.min(view.w, W) - 30) / w);
    this.body.setY((view.safeTop + view.safeBottom) / 2);
    this.body.setData('panel', { w, h });
    if (this.opts.instant) {
      this.body.setScale(k);
      return this;
    }
    this.root.setAlpha(0);
    this.scene.tweens.add({ targets: this.root, alpha: 1, duration: 200 });
    this.body.setScale(k * 0.92);
    this.scene.tweens.add({ targets: this.body, scale: k, duration: 300, ease: 'Back.easeOut' });
    return this;
  }

  close(silent = false) {
    if (this.closed) return;
    this.closed = true;
    this.offBack();
    if (!silent) sfx.tap();
    this.scene.tweens.add({ targets: this.root, alpha: 0, duration: 140, onComplete: () => this.root.destroy() });
    this.opts.onClose?.();
  }

  /** Убрать сразу, без анимации (перезапуск сцены, отмена хода). */
  destroy() {
    this.closed = true;
    this.root.destroy();
  }

  get isClosed() {
    return this.closed;
  }
}
