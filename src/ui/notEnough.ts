// «Где заработать» и «Не хватает монет / болтов» (перенесено из Glowtrail, addEarnHints): 2 уровня, которые можно
// улучшить (с наградой до 3 звёзд), или новый уровень — с кнопкой «Играть», и напоминание про повторы.
// «Где заработать» открывается тапом по кошельку в шапке; «Не хватает» понадобится покупкам мастерской и магазина.

import Phaser from 'phaser';
import { sfx } from '../audio';
import { improveSuggestions, REPLAY_COINS } from '../core/economy';
import { t } from '../i18n';
import { LEVELS } from '../levels/index';
import { logEvent, loadProgress } from '../storage';
import { Button } from './draw';
import { buyCoinsOffered } from '../monetization/index';
import { showBuyCoins } from './storeUi';
import { richText } from './currency';
import { Modal } from './Modal';
import { C } from './theme';
import { TYPE } from './typo';
import { uiText } from './UIText';
import { card } from './uiArt';

export type EarnKind = 'coins' | 'bolts' | 'both';

/** Перейти на уровень из подсказки. */
export function goToLevel(scene: Phaser.Scene, num: number) {
  const index = LEVELS.findIndex((l) => l.id === num);
  if (index < 0) return;
  scene.cameras.main.fadeOut(180, 29, 19, 12);
  scene.cameras.main.once('camerafadeoutcomplete', () => scene.scene.start('Game', { levelIndex: index }));
}

/**
 * Строка подсказки: слева уровень и под ним награда значками («+10 [монета]  +4 [болт]» — число и значок
 * не разрываются), справа кнопка.
 */
function hintRow(scene: Phaser.Scene, m: Modal, label: string, reward: string, onClick: () => void) {
  const row = scene.add.container(0, 0);
  // Поля внутри рамки карточки panel_small: текст не ложится на рамку (после аудита сборки 65 — заголовок лип к верху,
  // награда лежала на нижней кромке). Кнопка — по центру строки по вертикали.
  const PAD_X = 46;
  const PAD_Y = 44;
  const btn = new Button(scene, 0, 0, { w: 210, h: 96, icon: 'play', label: t('map_play'), primary: true, fontSize: TYPE.caption, maxW: 300, onClick });
  btn.setX(m.inner / 2 - PAD_X + 10 - btn.buttonWidth / 2);
  const textW = m.inner - btn.buttonWidth - PAD_X * 2 - 20;
  const title = richText(scene, 0, 0, label, TYPE.caption, C.text, true, textW, 1);
  const money = richText(scene, 0, 0, reward, TYPE.caption, '#ffd45a', true, textW, 1);
  const left = -m.inner / 2 + PAD_X;
  const gap = 12;
  const total = title.height + gap + money.height;
  title.setPosition(left + title.width / 2, -total / 2 + title.height / 2);
  money.setPosition(left + money.width / 2, total / 2 - money.height / 2);
  const rt = scene.add.container(0, 0, [title, money]);
  const h = Math.max(btn.height + PAD_Y, total + PAD_Y * 2);
  const pl = card(scene, 0, 0, m.inner, h, 0.5);
  if (pl) row.add([pl, rt, btn]);
  else {
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.25);
    g.fillRoundedRect(-m.inner / 2, -h / 2, m.inner, h, 30);
    row.add([g, rt, btn]);
  }
  m.add(row, h);
}

/** Подсказки «где взять» в готовое окно. */
export function addEarnHints(scene: Phaser.Scene, m: Modal, kind: EarnKind) {
  const head = richText(scene, 0, 0, t(kind === 'coins' ? 'where_coins' : kind === 'bolts' ? 'where_bolts' : 'where_both'), TYPE.caption, C.textDim, false, m.inner);
  m.add(head, head.height);
  const p = loadProgress();
  const list = improveSuggestions(
    LEVELS.map((l) => l.id),
    p,
    2,
  );
  for (const s of list) {
    const label = s.fresh ? t('hint_next_level', { n: s.num }) : t('hint_improve', { n: s.num });
    hintRow(scene, m, label, t('hint_reward', { coins: s.coins, bolts: s.bolts }), () => {
      sfx.tap();
      logEvent({ ev: 'earn_hint_click', level: s.num });
      m.close(true);
      goToLevel(scene, s.num);
    });
  }
  if (!list.length) m.add(richText(scene, 0, 0, t('earn_all_done'), TYPE.caption, C.textDim, false, m.inner, 2), TYPE.caption * 2.6);
  // Повтор пройденного уровня даёт монеты каждый день (6 → 3 → 1 → 0).
  if (kind !== 'bolts') {
    const note = richText(scene, 0, 0, t('hint_replay', { n: REPLAY_COINS[0] }), TYPE.caption, C.textDim, false, m.inner, 2);
    m.add(note, note.height);
  }
}

/** Окно «Где заработать» (тап по кошельку). */
export function showEarnInfo(scene: Phaser.Scene) {
  sfx.tap();
  const m = new Modal(scene, { w: 920 });
  // Заголовок — в одну строку, меньше обычного.
  const title = uiText(scene, 0, 0, t('earn_title'), { w: m.titleW, lines: 1, size: TYPE.title });
  m.addTitle(title, title.height);
  addEarnHints(scene, m, 'both');
  m.open();
  return m;
}

/** Окно «Не хватает N» с подсказками «где заработать». */
export function showNotEnough(scene: Phaser.Scene, kind: 'coins' | 'bolts', need: number) {
  sfx.invalid();
  const m = new Modal(scene, { w: 920 });
  const title = richText(scene, 0, 0, t(kind === 'coins' ? 'not_enough_coins' : 'not_enough_bolts', { n: need }), 52, '#ff9a8a', true, m.titleW);
  m.addTitle(title, title.height);
  addEarnHints(scene, m, kind);
  // «Докупить монеты» (этап 11.1): в приложении — если в сторе есть наборы монет; в вебе окно скажет «в приложении».
  if (kind === 'coins' && buyCoinsOffered()) m.buttons([new Button(scene, 0, 0, { w: 520, h: 104, icon: 'cart', label: t('buy_coins'), fontSize: 34, onClick: () => (m.close(true), showBuyCoins(scene)) })]);
  m.open();
  return m;
}
