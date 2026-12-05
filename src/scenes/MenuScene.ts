// Вкладка «Трасса»: шапка (профиль, монеты и болты, «Войти»), вывеска, кнопка следующего уровня,
// сетка уровней, ретро-седан и нижняя панель вкладок. При первом показе вкладок — подсказка с рукой.

import Phaser from 'phaser';
import { sfx } from '../audio';
import { Account } from '../cloud/account';
import { LEVELS } from '../levels/index';
import { loadProgress } from '../storage';
import { addBackground, Button, drawIcon, drawStar, HAND_TIP, PIECE_TEX, pieceKey, text } from '../ui/draw';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { t } from '../i18n';
import { code } from '../core/pieces';
import { C, FONT, W } from '../ui/theme';
import { addHeader, addTabBar, TAB_BAR_HALF, tabCenter, type Tab } from '../ui/meta';
import { markTip, tipSeen } from '../tutorial';
import { uiText } from '../ui/UIText';
import { TYPE } from '../ui/typo';

/** Переход между вкладками (общий для экранов с вкладками). */
export function goTab(scene: Phaser.Scene, key: Tab) {
  scene.scene.start(key);
}

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  private syncedOnce = false;

  create() {
    // Высокий экран: шапка — к верху безопасной зоны, панель вкладок — к низу.
    const b = stretchLayout(this);
    const { topY, rowY } = edgeRows(b);
    addBackground(this);
    this.cameras.main.fadeIn(220, 34, 21, 13);
    const p = loadProgress();
    const go = (k: Tab) => goTab(this, k);

    addHeader(this, topY, go);

    // Вывеска мастерской и три детали — гайка, шестерёнка, колесо.
    const y0 = topY + 95;
    const sign = this.add.graphics();
    sign.fillStyle(0x000000, 0.35);
    sign.fillRoundedRect(W / 2 - 400 + 8, y0 + 14, 800, 210, 30);
    sign.fillStyle(0x5e3a1c, 1);
    sign.fillRoundedRect(W / 2 - 400, y0 + 6, 800, 210, 30);
    sign.fillStyle(0x9a6233, 1);
    sign.fillRoundedRect(W / 2 - 400, y0, 800, 204, 30);
    sign.lineStyle(4, 0x5e3a1c, 0.6);
    sign.strokeRoundedRect(W / 2 - 380, y0 + 18, 760, 168, 20);
    sign.fillStyle(C.brass, 1);
    for (const x of [W / 2 - 370, W / 2 + 370]) sign.fillCircle(x, y0 + 30, 10);
    text(this, W / 2, y0 + 82, 'Tinker Stack', 100);
    text(this, W / 2, y0 + 160, t('menu_subtitle'), 38, C.textDim, false, { w: 700 });
    ['r1', 'b2', 'y3'].forEach((name, i) => {
      const py = y0 + 300;
      const img = this.add.image(W / 2 + (i - 1) * 170, py, pieceKey(code(name[0] as 'r', Number(name[1]) as 1))).setScale(120 / PIECE_TEX);
      this.tweens.add({ targets: img, y: py - 18, duration: 900 + i * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 160 });
      // Шестерёнка и колесо медленно крутятся.
      if (i > 0) this.tweens.add({ targets: img, angle: i === 1 ? 360 : -360, duration: i === 1 ? 6000 : 9000, repeat: -1 });
    });

    const next = Math.min(p.unlocked, LEVELS.length);
    new Button(this, W / 2, y0 + 450, {
      w: 640,
      h: 150,
      icon: 'play',
      label: t('level_title', { n: next }),
      primary: true,
      onClick: () => this.play(next - 1),
    });

    // Сетка уровней 5 × 2.
    const cols = 5;
    const size = 168;
    const gap = 26;
    LEVELS.forEach((lv, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, LEVELS.length - row * cols);
      const x = W / 2 + (col - (inRow - 1) / 2) * (size + gap);
      const y = y0 + 650 + row * (size + 74);
      this.levelTile(x, y, size, lv.id, lv.id <= p.unlocked, p.stars[lv.id] ?? 0, !!p.skipped[lv.id] && !p.stars[lv.id]);
    });

    // Ретро-седан в гараже — над панелью вкладок.
    const carY = rowY - 330;
    const car = this.add.image(W / 2 + 10, carY, 'car').setScale(0.92);
    this.tweens.add({ targets: car, y: carY - 4, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const barY = rowY + 40;
    addTabBar(this, 'Menu', barY, go);

    // Вошли/вышли или облако подтянуло прогресс с другого устройства — обновляем экран.
    const off = Account.on((e) => {
      if (e.type === 'changed' || (e.type === 'sync' && e.status === 'synced' && !this.syncedOnce)) {
        this.syncedOnce = e.type === 'sync';
        if (this.scene.isActive()) this.scene.restart();
      }
    });
    this.events.once('shutdown', off);

    if (!tipSeen('tabs')) this.time.delayedCall(700, () => this.showTabsTip(barY));
  }

  /**
   * Обучение (один раз): облачко над панелью вкладок и рука, которая показывает вкладки по очереди.
   * Закрывается тапом в любом месте.
   */
  private showTabsTip(barY: number) {
    if (!this.scene.isActive()) return;
    markTip('tabs');
    const c = this.add.container(0, 0).setDepth(80);
    const dim = this.add.rectangle(W / 2, barY, W * 4, 4000, 0x120a05, 0.45).setInteractive();
    const bubbleY = barY - TAB_BAR_HALF - 120;
    const label = uiText(this, W / 2, bubbleY, t('tip_tabs'), { w: W - 200, lines: 2, size: TYPE.body, color: '#3a1d05' });
    const bw = Math.min(W - 80, label.width + 90);
    const bh = label.height + 60;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(W / 2 - bw / 2 + 6, bubbleY - bh / 2 + 10, bw, bh, 28);
    g.fillStyle(C.paper, 1);
    g.fillRoundedRect(W / 2 - bw / 2, bubbleY - bh / 2, bw, bh, 28);
    g.fillTriangle(W / 2 - 24, bubbleY + bh / 2 - 2, W / 2 + 24, bubbleY + bh / 2 - 2, W / 2, bubbleY + bh / 2 + 28);
    const hand = this.add.image(0, 0, 'hand').setOrigin(HAND_TIP.x, HAND_TIP.y).setScale(0.75);
    c.add([dim, g, label, hand]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 250 });
    // Рука по очереди «нажимает» на «Мастерскую», «Магазин» и «Профиль».
    const points = (['Workshop', 'Shop', 'Profile'] as Tab[]).map((k) => tabCenter(k, barY - 30));
    let i = 0;
    const step = () => {
      if (!hand.active) return;
      const pt = points[i++ % points.length];
      this.tweens.add({
        targets: hand,
        x: pt.x + 16,
        y: pt.y + 16,
        duration: i === 1 ? 0 : 420,
        ease: 'Sine.easeInOut',
        onComplete: () =>
          hand.active &&
          this.tweens.add({ targets: hand, scale: 0.64, duration: 130, yoyo: true, hold: 80, onComplete: () => this.time.delayedCall(300, step) }),
      });
    };
    step();
    dim.once('pointerup', () => {
      sfx.tap();
      this.tweens.killTweensOf(hand);
      this.tweens.add({ targets: c, alpha: 0, duration: 180, onComplete: () => c.destroy() });
    });
  }

  private levelTile(x: number, y: number, size: number, id: number, open: boolean, stars: number, skipped: boolean) {
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(-size / 2 + 4, -size / 2 + 12, size, size, 30);
    g.fillStyle(open ? C.woodDark : 0x3a2618, 1);
    g.fillRoundedRect(-size / 2, -size / 2 + 6, size, size, 30);
    g.fillStyle(open ? C.wood : 0x4a3122, 1);
    g.fillRoundedRect(-size / 2, -size / 2, size, size - 6, 30);
    g.fillStyle(0xffffff, open ? 0.12 : 0.04);
    g.fillRoundedRect(-size / 2 + 12, -size / 2 + 10, size - 24, size * 0.26, 14);
    c.add(g);
    if (open) {
      c.add(this.add.text(0, -14, String(id), { fontFamily: FONT, fontSize: '84px', color: C.text, fontStyle: 'normal' }).setOrigin(0.5).setShadow(0, 4, 'rgba(0,0,0,0.4)', 4));
      const sg = this.add.graphics();
      for (let i = 0; i < 3; i++) drawStar(sg, (i - 1) * 50, size / 2 + 26, 22, i < stars ? C.star : C.starEmpty);
      c.add(sg);
      if (skipped) {
        const k = this.add.graphics().setPosition(size / 2 - 26, -size / 2 + 26);
        k.fillStyle(C.bad, 1);
        k.fillCircle(0, 0, 24);
        drawIcon(k, 'skip', 32, 0xffffff);
        c.add(k);
      }
      c.setSize(size, size).setInteractive({ useHandCursor: true });
      let pressed = false;
      c.on('pointerdown', () => {
        pressed = true;
        this.tweens.add({ targets: c, scale: 0.92, duration: 60, yoyo: true });
      });
      c.on('pointerout', () => (pressed = false));
      c.on('pointerup', () => pressed && this.play(id - 1));
    } else {
      const lg = this.add.graphics();
      drawIcon(lg, 'lock', 80, 0x8a6a4d);
      c.add(lg);
    }
  }

  private play(levelIndex: number) {
    sfx.tap();
    this.scene.start('Game', { levelIndex });
  }
}

