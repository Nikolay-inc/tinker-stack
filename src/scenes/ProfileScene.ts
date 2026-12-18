// Вкладка «Профиль» (этап 9.1, по образцу ProfileScene Glowtrail): енот-аватар и имя (карандаш — сменить),
// сводка (звёзды, уровни, дни подряд, подсказки), аккаунт, «Звук и музыка» с ползунками, статистика,
// «Как играть», язык, «Написать в поддержку», «Конфиденциальность», версия и ID игрока.

import Phaser from 'phaser';
import { privacyOptionsAvailable, showPrivacyOptions } from '../monetization/index';
import { getMusicVolume, getSfxVolume, isMusicOn, isMuted, setMusicOn, setMusicVolume, setMuted, setSfxVolume, sfx } from '../audio';
import { Account } from '../cloud/account';
import { AVATARS, isAvatarUnlocked } from '../core/avatars';
import { skinOfAvatar } from '../core/skins';
import { openPrivacy, openTerms, sendFeedback } from '../feedback';
import { LANGS, setLocale, systemLang, t, type Lang } from '../i18n';
import { displayName, getProfile, levelsPassed, ownedSkins, setAvatar, totalStars } from '../profile';
import { openedRules } from '../rules';
import { SaveService } from '../save/SaveService';
import { openAuthDialog } from '../ui/AuthDialog';
import { isVibrationOn, setVibration } from '../haptics';
import { Button, drawIcon, drawStar, layoutRow, text, type IconName } from '../ui/draw';
import { addHeader, addTabBackground, addTabBar, type Tab } from '../ui/meta';
import { drawSteelPill, steelWindows } from '../ui/steelPlate';
import { Modal } from '../ui/Modal';
import { showNameDialog } from '../ui/NameDialog';
import { addRaccoonBadge } from '../ui/raccoon';
import { Slider } from '../ui/slider';
import { C, W } from '../ui/theme';
import { showTour } from '../ui/tour';
import { TYPE } from '../ui/typo';
import { uiText } from '../ui/UIText';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { versionLabel } from '../version';
import { goTab } from './MenuScene';
import { card, plate, toggleSwitch, uiOn } from '../ui/uiArt';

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
    const save = SaveService.load();
    const profile = getProfile();

    // Енот-аватар и имя. Тап по еноту — выбор цвета, карандаш — сменить имя.
    const y0 = topY + 210;
    // На высоком экране промежутки между блоками растут (до 1,4×), а не пустой низ.
    const span = 1050;
    const k = Math.max(1, Math.min(1.4, (rowY - 170 - y0) / span));
    const at = (dy: number) => y0 + dy * k;
    const badge = addRaccoonBadge(this, 210, y0, 100);
    badge.setSize(200, 200).setInteractive({ useHandCursor: true });
    badge.on('pointerup', () => this.showAvatars());
    const name = text(this, 0, y0 - 30, displayName(profile), 60, C.text, true, { w: 520 }).setOrigin(0, 0.5);
    name.setPosition(350, y0 - 30);
    const user = Account.user;
    text(this, 350, y0 + 50, user?.email ?? t('profile_guest'), 34, C.textDim, false, { w: 540 }).setOrigin(0, 0.5);
    const pencil = new Button(this, W - 110, y0 - 30, { w: 96, h: 96, icon: 'pencil', onClick: () => this.editName() });

    // Сводка: звёзды, пройдено, дни подряд, подсказки.
    const cards: { v: string; label: string; icon?: 'star' }[] = [
      { v: String(totalStars(save.progress)), label: t('profile_stars'), icon: 'star' },
      { v: String(levelsPassed(save.progress)), label: t('profile_levels') },
      { v: String(Math.max(1, profile.dayStreak)), label: t('profile_streak') },
      { v: String(profile.hintsUsed), label: t('profile_hints') },
    ];
    const cw = 225;
    const cy = at(236);
    cards.forEach((c, i) => this.summaryCard(W / 2 + (i - 1.5) * (cw + 20), cy, cw, c.v, c.label, c.icon === 'star'));

    // Аккаунт.
    new Button(this, W / 2, at(430), {
      w: 620,
      h: 116,
      icon: user ? 'cloud' : 'user',
      label: user ? t('profile_account_btn') : t('menu_login'),
      primary: !user,
      onClick: () => {
        sfx.tap();
        openAuthDialog(user ? 'account' : 'register', { onClose: () => this.scene.isActive() && this.scene.restart() });
      },
    });

    // Звук и музыка, статистика, «Как играть».
    const ry = at(590);
    const sound = new Button(this, 0, ry, { w: 290, h: 116, icon: isMuted() ? 'mute' : 'sound', label: t('profile_sound'), fontSize: 34, onClick: () => this.showSound(sound) });
    const stats = new Button(this, 0, ry, { w: 290, h: 116, icon: 'stats', label: t('btn_stats'), fontSize: 34, onClick: () => this.scene.start('Stats') });
    const rules = new Button(this, 0, ry, {
      w: 290,
      h: 116,
      icon: 'bulb',
      label: t('how_to_play'),
      fontSize: 34,
      onClick: () => {
        sfx.tap();
        this.scene.launch('Rules', { cards: openedRules(SaveService.load().progress.unlocked), from: 'Profile' });
        this.scene.pause();
      },
    });
    layoutRow([sound, stats, rules], W / 2, 24);

    // Язык: три кнопки, выбранная — оранжевая. Пусто в сохранении — язык системы.
    const ly = at(760);
    text(this, W / 2, ly, t('profile_language'), 38, C.textDim, false, { w: W - 160 });
    const current = (save.progress.language || systemLang()) as Lang;
    const langs = LANGS.map((l) => new Button(this, 0, ly + 90, { w: 230, h: 104, label: t(`lang_${l}`), fontSize: 34, primary: l === current, onClick: () => this.setLanguage(l) }));
    layoutRow(langs, W / 2, 24);

    // Поддержка и конфиденциальность.
    const sy = at(1010);
    // Три кнопки в ряд без значков (со значками «Конфиденциальность» не помещалась и рвалась переносом).
    // Ширины по подписям: «Написать в поддержку» и «Условия использования» — в 2 строки, «Конфиденциальность» —
    // одно слово, ей — остаток ряда (W − 60 − промежутки).
    const narrow = 280;
    const wide = W - 100 - narrow * 2;
    const support = new Button(this, 0, sy, {
      w: 300,
      h: 112,
      maxW: narrow,
      label: t('profile_support'),
      fontSize: 30,
      onClick: () => {
        sfx.tap();
        void sendFeedback();
        this.toast(t('profile_support_copied'));
      },
    });
    const privacy = new Button(this, 0, sy, { w: 300, h: 112, maxW: wide, label: t('profile_privacy'), fontSize: 30, onClick: () => this.showPrivacy() });
    // Условия использования (страница terms.html) — рядом с «Конфиденциальностью»; ряд сжимается по ширине экрана.
    const terms = new Button(this, 0, sy, {
      w: 300,
      h: 112,
      maxW: narrow,
      label: t('profile_terms'),
      fontSize: 30,
      onClick: () => {
        sfx.tap();
        openTerms();
      },
    });
    layoutRow([support, privacy, terms], W / 2, 20);

    text(this, W / 2, rowY - 110, t('profile_id_version', { version: versionLabel(), id: profile.playerId.slice(0, 8) }), 28, C.textDim, false, { w: W - 160 });

    addTabBar(this, 'Profile', rowY + 40, go);
    addTabBackground(this, topY, rowY);
    // Первый вход — енот показывает имя, звук, статистику и «Как играть».
    showTour(this, 'tour_profile', [
      { x: pencil.x, y: pencil.y, text: t('tour_profile_name') },
      { x: sound.x, y: sound.y, text: t('tour_profile_sound') },
      { x: stats.x, y: stats.y, text: t('tour_profile_stats') },
      { x: rules.x, y: rules.y, text: t('tour_profile_rules') },
    ]);
    const off = Account.on((e) => e.type === 'changed' && this.scene.isActive() && this.scene.restart());
    this.events.once('shutdown', off);
  }

  private summaryCard(x: number, y: number, w: number, value: string, label: string, star: boolean) {
    const h = 200;
    // Картинками (10В.5) — карточка panel_small; в стальной графике — утопленная табличка; иначе — панель.
    const pl = card(this, x, y, w, h, 0.4);
    const g = this.add.graphics();
    if (pl) {
      // карточка уже на сцене
    } else if (steelWindows()) drawSteelPill(g, x - w / 2, y - h / 2, w, h, 'inset');
    else {
      g.fillStyle(0x000000, 0.3);
      g.fillRoundedRect(x - w / 2, y - h / 2 + 8, w, h, 28);
      g.fillStyle(C.panel, 0.95);
      g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 28);
      g.lineStyle(4, C.panelEdge, 1);
      g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 28);
    }
    // Число и подпись — внутри рамки (рамка ~22, воздух — ещё ~20 по краям).
    const v = text(this, x, y - 26, value, 54, C.text, true, { w: w - (star ? 120 : 70) });
    if (star) {
      v.setX(x + 20);
      drawStar(g, x + 20 - v.width * v.scaleX / 2 - 30, y - 28, 24, C.star);
    }
    uiText(this, x, y + 44, label, { w: w - 56, h: 34, lines: 1, size: 26, color: C.textDim });
  }

  private editName() {
    sfx.tap();
    showNameDialog({ withAvatars: false, secondary: 'cancel', onClose: () => this.scene.isActive() && this.scene.restart() });
  }

  /** Выбор енота: цвет комбинезона; закрытые — за звёзды, из календаря или из магазина (одежда, этап 11.2). */
  private showAvatars() {
    sfx.tap();
    const m = new Modal(this, { w: 900 });
    m.title(t('avatar_title'), TYPE.title);
    m.text(t('avatar_text'));
    const stars = totalStars();
    const current = getProfile().avatar;
    const parts = AVATARS.map((a) => {
      const open = isAvatarUnlocked(a.id, stars, ownedSkins());
      const c = addRaccoonBadge(this, 0, 0, 62, a.id, { selected: a.id === current, locked: !open });
      if (!open) {
        const g = this.add.graphics();
        drawIcon(g, 'lock', 44, 0xfff4dc);
        g.setPosition(0, -6);
        const sold = a.stars < 0 && skinOfAvatar(a.id)?.source !== 'daily';
        c.add([g, text(this, 0, 86, sold ? t('avatar_shop') : a.stars < 0 ? t('avatar_calendar') : t('avatar_need', { n: a.stars }), 26, C.textDim, true, { w: 150 })]);
      }
      c.setSize(130, 130).setInteractive({ useHandCursor: true });
      c.on('pointerup', () => {
        if (!open) {
          sfx.tap();
          // Одежда из магазина — сразу к витрине скинов.
          if (a.stars < 0 && skinOfAvatar(a.id)?.source !== 'daily') {
            m.close();
            this.scene.start('Shop', { tab: 'skins', slot: 'outfit' });
          }
          return;
        }
        setAvatar(a.id);
        sfx.tap();
        m.close();
        this.scene.restart();
      });
      return { obj: c, w: 136 };
    });
    for (let i = 0; i < parts.length; i += 4) m.row(parts.slice(i, i + 4), 170, 24);
    m.open();
  }

  /** «Звук и музыка»: выключатели и ползунки громкости (по образцу showSound Glowtrail). */
  private showSound(btn: Button) {
    sfx.tap();
    const m = new Modal(this, { w: 900, onClose: () => btn.setIcon(isMuted() ? 'mute' : 'sound') });
    m.title(t('sound_title'), TYPE.title);
    const row = (label: string, icon: () => IconName, toggle: () => void, value: number, on: () => boolean, set: (v: number) => void, commit?: () => void) => {
      m.text(label, TYPE.body, C.text, 1, true);
      const slider = new Slider(this, 0, 0, { w: 460, value, onChange: set, onCommit: commit }).setEnabled(on());
      // Картинками (10В.5) — выключатель toggle_on / toggle_off вместо кнопки-значка.
      const sw = toggleSwitch(this, 150, on, () => {
        toggle();
        slider.setEnabled(on());
        sfx.tap();
      });
      if (sw) {
        m.row(
          [
            { obj: sw, w: 160 },
            { obj: slider, w: 520 },
          ],
          110,
          30,
        );
        return;
      }
      const b = new Button(this, 0, 0, {
        w: 104,
        h: 104,
        icon: icon(),
        onClick: () => {
          toggle();
          b.setIcon(icon());
          slider.setEnabled(on());
          sfx.tap();
        },
      });
      m.row(
        [
          { obj: b, w: 110 },
          { obj: slider, w: 520 },
        ],
        110,
        30,
      );
    };
    row(
      t('sound_effects'),
      () => (isMuted() ? 'mute' : 'sound'),
      () => setMuted(!isMuted()),
      getSfxVolume(),
      () => !isMuted(),
      setSfxVolume,
      () => sfx.place(1),
    );
    row(
      t('sound_music'),
      () => (isMusicOn() ? 'note' : 'mute'),
      () => setMusicOn(!isMusicOn()),
      getMusicVolume(),
      () => isMusicOn(),
      setMusicVolume,
    );
    m.text(t('sound_radio_note'), TYPE.caption, C.textDim, 2);
    // Вибрация (этап 10А.2): выключатель с подписью «Вкл» / «Выкл».
    const vib = () => isVibrationOn();
    const state = text(this, 0, 0, t(vib() ? 'vibration_on' : 'vibration_off'), TYPE.body, C.textDim, false);
    const vsw = toggleSwitch(this, 150, vib, () => {
      setVibration(!vib());
      state.setText(t(vib() ? 'vibration_on' : 'vibration_off'));
      sfx.tap();
    });
    const vb =
      vsw ??
      new Button(this, 0, 0, {
        w: 104,
        h: 104,
        icon: vib() ? 'vibrate' : 'novibrate',
        onClick: () => {
          setVibration(!vib());
          (vb as Button).setIcon(vib() ? 'vibrate' : 'novibrate');
          state.setText(t(vib() ? 'vibration_on' : 'vibration_off'));
          sfx.tap();
        },
      });
    const vl = text(this, 0, 0, t('vibration'), TYPE.body, C.text);
    m.row(
      [
        { obj: vb, w: vsw ? 160 : 110 },
        { obj: vl, w: Math.min(340, vl.width + 20) },
        { obj: state, w: Math.min(220, state.width + 10) },
      ],
      110,
      24,
    );
    m.buttons([new Button(this, 0, 0, { w: 300, h: 110, label: t('done'), primary: true, onClick: () => m.close() })]);
    m.open();
  }

  /** «Конфиденциальность»: что хранит игра и где, как удалить. */
  private showPrivacy() {
    sfx.tap();
    const m = new Modal(this, { w: 920 });
    m.title(t('privacy_title'), TYPE.title * 0.85);
    m.text(t('privacy_local'), TYPE.body, C.textDim, 4);
    m.text(t('privacy_cloud'), TYPE.body, C.textDim, 5);
    m.text(t('privacy_none'), TYPE.body, C.textDim, 3);
    m.text(t('privacy_delete'), TYPE.body, C.textDim, 4);
    // Полная политика (RU/EN) — страница privacy.html (этап 10А.3).
    // Форма согласия Google (UMP) — снова по кнопке, если она доступна (ЕЭЗ, Великобритания, Швейцария; этап 11.1).
    if (privacyOptionsAvailable()) m.buttons([new Button(this, 0, 0, { w: 520, h: 104, icon: 'shield', label: t('ads_settings'), fontSize: 32, onClick: () => (m.close(), void showPrivacyOptions()) })]);
    const full = new Button(this, 0, 0, { w: 300, h: 110, label: t('privacy_full'), onClick: () => openPrivacy() });
    m.buttons([full, new Button(this, 0, 0, { w: 300, h: 110, label: t('done'), primary: true, onClick: () => m.close() })]);
    m.open();
  }

  private toast(str: string) {
    const c = this.add.container(W / 2, 1500).setDepth(90);
    const label = uiText(this, 0, 0, str, { w: W - 220, lines: 2, size: TYPE.body, color: C.text });
    if (uiOn(this, 'pill')) c.add([plate(this, 'pill', 0, 0, label.width + 110, label.height + 60), label]);
    else {
      const g = this.add.graphics();
      g.fillStyle(0x120a05, 0.9);
      g.fillRoundedRect(-label.width / 2 - 40, -label.height / 2 - 26, label.width + 80, label.height + 52, 30);
      c.add([g, label]);
    }
    this.tweens.add({ targets: c, alpha: 0, delay: 2200, duration: 300, onComplete: () => c.destroy() });
  }

  private setLanguage(l: Lang) {
    sfx.tap();
    SaveService.update((d) => void (d.progress.language = l));
    setLocale(l);
    this.scene.restart();
  }
}
