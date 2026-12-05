// Меню: выбор уровня, статистика, звук.

import Phaser from 'phaser';
import { isMuted, setMuted, sfx } from '../audio';
import { Account } from '../cloud/account';
import { openAuthDialog } from '../ui/AuthDialog';
import { LEVELS } from '../levels/index';
import { loadProgress } from '../storage';
import { addBackground, Button, drawIcon, drawStar, layoutRow, PIECE_TEX, pieceKey, text } from '../ui/draw';
import { stretchLayout } from '../ui/viewport';
import { t } from '../i18n';
import { code } from '../core/pieces';
import { C, FONT, W } from '../ui/theme';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  private syncedOnce = false;

  create() {
    // Высокий экран: кнопка аккаунта — к верху безопасной зоны, нижний ряд — к низу.
    const b = stretchLayout(this, 200);
    addBackground(this);
    this.cameras.main.fadeIn(220, 34, 21, 13);
    const p = loadProgress();

    // Заголовок: вывеска мастерской и три детали — круг, квадрат, звезда.
    const sign = this.add.graphics();
    sign.fillStyle(0x000000, 0.35);
    sign.fillRoundedRect(W / 2 - 400 + 8, 150 + 14, 800, 230, 30);
    sign.fillStyle(0x5e3a1c, 1);
    sign.fillRoundedRect(W / 2 - 400, 156, 800, 230, 30);
    sign.fillStyle(0x9a6233, 1);
    sign.fillRoundedRect(W / 2 - 400, 150, 800, 224, 30);
    sign.lineStyle(4, 0x5e3a1c, 0.6);
    sign.strokeRoundedRect(W / 2 - 380, 168, 760, 188, 20);
    sign.fillStyle(C.brass, 1);
    for (const x of [W / 2 - 370, W / 2 + 370]) sign.fillCircle(x, 180, 10);
    text(this, W / 2, 232, 'Tinker Stack', 104);
    text(this, W / 2, 322, t('menu_subtitle'), 38, C.textDim, false, { w: 700 });
    ['r1', 'b2', 'y3'].forEach((name, i) => {
      const img = this.add.image(W / 2 + (i - 1) * 170, 520, pieceKey(code(name[0] as 'r', Number(name[1]) as 1))).setScale(130 / PIECE_TEX);
      this.tweens.add({ targets: img, y: 500, duration: 900 + i * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 160 });
      // Шестерёнка и колесо медленно крутятся.
      if (i > 0) this.tweens.add({ targets: img, angle: i === 1 ? 360 : -360, duration: i === 1 ? 6000 : 9000, repeat: -1 });
    });

    const next = Math.min(p.unlocked, LEVELS.length);
    new Button(this, W / 2, 720, {
      w: 640,
      h: 160,
      icon: 'play',
      label: t('level_title', { n: next }),
      primary: true,
      onClick: () => this.play(next - 1),
    });

    // Сетка уровней 4 × 3.
    const cols = 5;
    const size = 168;
    const gap = 26;
    LEVELS.forEach((lv, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, LEVELS.length - row * cols);
      const x = W / 2 + (col - (inRow - 1) / 2) * (size + gap);
      const y = 905 + row * (size + 74);
      this.levelTile(x, y, size, lv.id, lv.id <= p.unlocked, p.stars[lv.id] ?? 0, !!p.skipped[lv.id] && !p.stars[lv.id]);
    });

    // Ретро-седан в гараже — под сеткой уровней.
    const car = this.add.image(W / 2 + 10, 1490, 'car').setScale(0.92);
    this.tweens.add({ targets: car, y: 1486, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Аккаунт: гость — «Войти», вошёл — email (управление аккаунтом). Без ключей Supabase окно объяснит, что вход скоро.
    const user = Account.user;
    new Button(this, W / 2, b.top + 72, {
      w: 600,
      h: 96,
      icon: user ? 'cloud' : 'user',
      label: user ? shortEmail(user.email) : t('menu_login'),
      fontSize: user ? 32 : 36,
      primary: !user,
      onClick: () => {
        sfx.tap();
        openAuthDialog(user ? 'account' : 'register', { onClose: () => this.scene.isActive() && this.scene.restart() });
      },
    });
    // Вошли/вышли или облако подтянуло прогресс с другого устройства — обновляем экран.
    const off = Account.on((e) => {
      if (e.type === 'changed' || (e.type === 'sync' && e.status === 'synced' && !this.syncedOnce)) {
        this.syncedOnce = e.type === 'sync';
        if (this.scene.isActive()) this.scene.restart();
      }
    });
    this.events.once('shutdown', off);

    const stats = new Button(this, 0, b.bottom - 160, { w: 300, h: 130, icon: 'stats', label: t('btn_stats'), fontSize: 36, onClick: () => this.scene.start('Stats') });
    const sound = new Button(this, 0, b.bottom - 160, {
      w: 150,
      h: 130,
      icon: isMuted() ? 'mute' : 'sound',
      onClick: () => {
        setMuted(!isMuted());
        sound.setIcon(isMuted() ? 'mute' : 'sound');
        sfx.tap();
      },
    });
    layoutRow([stats, sound], W / 2, 60);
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

/** Длинный email укорачиваем, чтобы влез в кнопку. */
function shortEmail(email: string | null): string {
  if (!email) return t('account');
  return email.length > 26 ? `${email.slice(0, 23)}…` : email;
}
