// Экран загрузки картинок (этап 10Б.1): гараж за экраном, вывеска и стальная полоса прогресса с полосами
// «осторожно», которая заполняется по байтам загруженного. Грузится всё из public/art/, кроме фонов уровней
// (их догружает уровень своего мира). Картинок нет или `?art=code` — сразу дальше, без экрана.
// Картинка не загрузилась — игра идёт дальше в графике в коде (fallBack в art.ts пишет в лог).

import Phaser from 'phaser';
import { t } from '../i18n';
import { addBackground, text } from '../ui/draw';
import { artKey, artName, artOn, checkLoaded, preloadNames, queueArt, totalBytes } from '../ui/art';
import { hazard, metalPanel } from '../ui/paint';
import { applyPieceArt } from '../ui/artLevel';
import { progressBar, UI_ART, uiOn } from '../ui/uiArt';
import { C, H, W } from '../ui/theme';

export interface PreloadData {
  /** Куда дальше: сцена и её данные. */
  next: string;
  data?: object;
}

const BAR_W = 760;
const BAR_H = 70;
const PAD = 12;

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  create(data: PreloadData) {
    // Картинками (10В.5) полоса — progress_frame + progress_fill: эти две (несколько КБ) грузятся первыми.
    const bar = queueArt(this, [UI_ART.progressFrame, UI_ART.progressFill]);
    if (bar.length === 0) return this.loadAll(data);
    this.load.once('complete', () => {
      checkLoaded(this, bar);
      this.loadAll(data);
    });
    this.load.start();
  }

  private loadAll(data: PreloadData) {
    const go = () => this.scene.start(data.next, data.data ?? {});
    const files = queueArt(this, preloadNames());
    if (!artOn() || files.length === 0) {
      // Картинки уже загружены (повторный вход) — детали тоже уже картинками; режим code — ничего не делает.
      applyPieceArt(this);
      go();
      return;
    }
    this.drawScreen();

    const total = Math.max(1, totalBytes(files));
    const size = new Map(files.map((f) => [artKey(artName(f.p)), f.b]));
    let done = 0;
    this.load.on('filecomplete', (key: string) => {
      done += size.get(key) ?? 0;
      this.setProgress(done / total);
    });
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      done += size.get(String(file.key)) ?? 0;
      this.setProgress(done / total);
    });
    this.load.once('complete', () => {
      // Детали — картинками (текстуры piece-*); что-то не загрузилось — уже откат, детали остаются кодом.
      if (checkLoaded(this, files)) applyPieceArt(this);
      this.setProgress(1);
      // Полоса успевает дойти до конца — и сразу дальше.
      this.time.delayedCall(120, go);
    });
    this.load.start();
  }

  private fill!: Phaser.GameObjects.TileSprite;
  private artBar?: ReturnType<typeof progressBar>;
  private pct!: Phaser.GameObjects.Text;

  private drawScreen() {
    const cy = H / 2 + 80;
    const x0 = W / 2 - BAR_W / 2;
    // Перфопанель, календарь и часы не заходят на вывеску и полосу.
    addBackground(this, { avoid: () => [{ x: W / 2 - 470, y: cy - 330, w: 940, h: 330 + BAR_H + 110 }] });

    // Вывеска мастерской над полосой.
    text(this, W / 2, cy - 260, 'TINKER STACK', 96, hexText(C.brass)).setStroke('#2a170b', 12);
    text(this, W / 2, cy - 120, t('loading'), 44, C.textDim, true, { w: BAR_W, lines: 2 });

    if (uiOn(this, 'progressFrame') && uiOn(this, 'progressFill')) {
      this.artBar = progressBar(this, W / 2, cy, BAR_W + 60, BAR_H + 40);
      this.pct = text(this, W / 2, cy + BAR_H + 50, '0%', 40, C.text);
      this.setProgress(0);
      return;
    }
    // Стальная рамка с заклёпками и полосы «осторожно» — заполнение.
    if (!this.textures.exists('load-frame')) {
      const frame = this.textures.createCanvas('load-frame', BAR_W + PAD * 2, BAR_H + PAD * 2)!;
      const ctx = frame.getContext();
      metalPanel(ctx, 0, 0, BAR_W + PAD * 2, BAR_H + PAD * 2, '#6f7880', true, 14);
      ctx.fillStyle = '#1b130d';
      ctx.fillRect(PAD, PAD, BAR_W, BAR_H);
      frame.refresh();
      const stripes = this.textures.createCanvas('load-stripes', 112, BAR_H)!;
      hazard(stripes.getContext(), 0, 0, 112, BAR_H, 28);
      stripes.refresh();
    }
    this.add.image(W / 2, cy, 'load-frame');
    this.fill = this.add.tileSprite(x0, cy, 1, BAR_H, 'load-stripes').setOrigin(0, 0.5);
    this.tweens.add({ targets: this.fill, tilePositionX: -112, duration: 900, repeat: -1 });
    this.pct = text(this, W / 2, cy + BAR_H + 50, '0%', 40, C.text);
    this.setProgress(0);
  }

  private setProgress(k: number) {
    const p = Phaser.Math.Clamp(k, 0, 1);
    if (this.artBar) {
      this.artBar.set(p);
      this.pct.setText(`${Math.round(p * 100)}%`);
      return;
    }
    if (!this.fill) return;
    this.fill.setSize(Math.max(1, Math.round(BAR_W * p)), BAR_H);
    this.pct.setText(`${Math.round(p * 100)}%`);
  }
}

const hexText = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
