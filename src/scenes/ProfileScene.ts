// Вкладка «Профиль»: аккаунт (гость — «Войти / регистрация», вошёл — почта и управление аккаунтом),
// язык интерфейса, звук, статистика и ID игрока.

import Phaser from 'phaser';
import { isMuted, setMuted, sfx } from '../audio';
import { Account } from '../cloud/account';
import { LANGS, setLocale, systemLang, t, type Lang } from '../i18n';
import { openedRules } from '../rules';
import { SaveService } from '../save/SaveService';
import { openAuthDialog } from '../ui/AuthDialog';
import { Button, layoutRow, text } from '../ui/draw';
import { addHeader, addTabBackground, addTabBar, type Tab } from '../ui/meta';
import { C, W } from '../ui/theme';
import { showTour } from '../ui/tour';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { goTab } from './MenuScene';

export class ProfileScene extends Phaser.Scene {
  constructor() {
    super('Profile');
  }

  create() {
    const b = stretchLayout(this);
    const { topY, rowY } = edgeRows(b);
    this.cameras.main.fadeIn(200, 34, 21, 13);
    const go = (k: Tab) => goTab(this, k);
    addHeader(this, topY, go);

    const y0 = topY + 170;
    text(this, W / 2, y0, t('tab_profile'), 72, C.text, true, { w: W - 160 });

    // Аккаунт.
    const user = Account.user;
    text(this, W / 2, y0 + 130, user?.email ?? t('profile_guest'), 44, C.text, true, { w: W - 160 });
    new Button(this, W / 2, y0 + 240, {
      w: 620,
      h: 120,
      icon: user ? 'cloud' : 'user',
      label: user ? t('profile_account_btn') : t('menu_login'),
      primary: !user,
      onClick: () => {
        sfx.tap();
        openAuthDialog(user ? 'account' : 'register', { onClose: () => this.scene.isActive() && this.scene.restart() });
      },
    });

    // Язык: три кнопки, выбранная — оранжевая. Пусто в сохранении — язык системы.
    text(this, W / 2, y0 + 400, t('profile_language'), 40, C.textDim, false, { w: W - 160 });
    const current = (SaveService.load().progress.language || systemLang()) as Lang;
    const langs = LANGS.map(
      (l) =>
        new Button(this, 0, y0 + 500, {
          w: 230,
          h: 110,
          label: t(`lang_${l}`),
          fontSize: 36,
          primary: l === current,
          onClick: () => this.setLanguage(l),
        }),
    );
    layoutRow(langs, W / 2, 24);

    // Звук и статистика.
    const sound = new Button(this, 0, y0 + 680, {
      w: 300,
      h: 120,
      icon: isMuted() ? 'mute' : 'sound',
      label: isMuted() ? t('sound_off') : t('sound_on'),
      fontSize: 36,
      onClick: () => {
        setMuted(!isMuted());
        sound.setIcon(isMuted() ? 'mute' : 'sound').setLabel(isMuted() ? t('sound_off') : t('sound_on'));
        layoutRow([sound, stats], W / 2, 30);
        sfx.tap();
      },
    });
    const stats = new Button(this, 0, y0 + 680, { w: 300, h: 120, icon: 'stats', label: t('btn_stats'), fontSize: 36, onClick: () => this.scene.start('Stats') });
    layoutRow([sound, stats], W / 2, 30);

    // «Как играть»: карточки правил механик, до которых игрок уже дошёл.
    const rules = new Button(this, W / 2, y0 + 840, {
      w: 460,
      h: 120,
      icon: 'bulb',
      label: t('how_to_play'),
      fontSize: 36,
      onClick: () => {
        sfx.tap();
        this.scene.launch('Rules', { cards: openedRules(SaveService.load().progress.unlocked), from: 'Profile' });
        this.scene.pause();
      },
    });

    const id = SaveService.load().profile.playerId;
    text(this, W / 2, rowY - 110, t('profile_id', { id: id.slice(0, 8) }), 30, C.textDim, false, { w: W - 160 });

    addTabBar(this, 'Profile', rowY + 40, go);
    addTabBackground(this, topY, rowY);
    // Первый вход — рука показывает язык, статистику и «Как играть».
    showTour(this, 'tour_profile', [
      { x: W / 2, y: y0 + 500, text: t('tour_profile_lang') },
      { x: stats.x, y: stats.y, text: t('tour_profile_stats') },
      { x: rules.x, y: rules.y, text: t('tour_profile_rules') },
    ]);
    const off = Account.on((e) => e.type === 'changed' && this.scene.isActive() && this.scene.restart());
    this.events.once('shutdown', off);
  }

  private setLanguage(l: Lang) {
    sfx.tap();
    SaveService.update((d) => void (d.progress.language = l));
    setLocale(l);
    this.scene.restart();
  }
}
