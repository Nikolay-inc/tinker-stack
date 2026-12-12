// Окно «Инструменты» в мастерской (этап 7.1, по образцу экрана прокачки WorkshopScene Glowtrail): карточки бустеров —
// значок, название, что даёт сейчас и после улучшения, кружки уровней, цена в монетах и кнопка «Улучшить».
// Покупка — buyTool (src/workshopStore.ts); показать бустер в игре — обучение на первом уровне, где он помогает
// (teachBoosters / teachSpare в GameScene).

import Phaser from 'phaser';
import { sfx } from '../audio';
import { upgradePrice, upgradeValue } from '../core/economy';
import { UPGRADE_PRICES, UPGRADES, type UpgradeId } from '../core/workshopData';
import { t, tk } from '../i18n';
import { SaveService } from '../save/SaveService';
import { buyTool, workshopNow } from '../workshopStore';
import { richText } from './currency';
import { Button, drawIcon, type IconName } from './draw';
import { Modal } from './Modal';
import { showNotEnough } from './notEnough';
import { C } from './theme';
import { TYPE } from './typo';
import { uiText } from './UIText';
import { track, type WorkshopHost } from './workshopPanels';

const ICON: Record<UpgradeId, IconName> = { magnet: 'magnet', shelf: 'spare', key: 'wrench' };
const CARD_H = 262;

/** Что даёт уровень прокачки — словами («2 заряда за попытку», «1 место», «нет»). */
const valueText = (id: UpgradeId, n: number) => tk(`tool_${id}_value`, { n });

/** Карточка бустера; justBought — «пружинка» после покупки. */
function toolCard(scene: Phaser.Scene, w: number, id: UpgradeId, onBuy: () => void, justBought: boolean) {
  const e = SaveService.load().economy;
  const level = e.upgrades[id];
  const price = upgradePrice(e, id);
  const coins = workshopNow().coins;
  const c = scene.add.container(0, 0);
  const h = CARD_H - 14;
  const bg = scene.add.graphics();
  bg.fillStyle(0x000000, 0.28);
  bg.fillRoundedRect(-w / 2, -h / 2, w, h, 26);
  bg.lineStyle(3, C.brass, 0.6);
  bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 26);
  // Значок в латунном круге.
  const ix = -w / 2 + 82;
  bg.fillStyle(0x3a2516, 1);
  bg.fillCircle(ix, 0, 62);
  bg.lineStyle(5, C.brass, 1);
  bg.strokeCircle(ix, 0, 62);
  const icon = scene.add.graphics().setPosition(ix, 0);
  drawIcon(icon, ICON[id], 96, 0xfff4dc);
  c.add([bg, icon]);
  // Название, описание, сейчас → после улучшения.
  const tx = -w / 2 + 168;
  const right = 220;
  const tw = w - 168 - right - 26;
  const left = { w: tw, originX: 0, align: 'left' as const };
  const now = upgradeValue(e, id);
  const value = price === null ? t('tools_now_max', { v: valueText(id, now) }) : t('tools_now_next', { v: valueText(id, now), next: valueText(id, now + 1) });
  c.add([
    uiText(scene, tx, -h / 2 + 38, tk(`tool_${id}_name`), { ...left, lines: 1, size: TYPE.body * 1.1, color: '#ffe8b0' }),
    uiText(scene, tx, -2, tk(`tool_${id}_text`), { ...left, lines: 3, size: TYPE.caption, color: C.textDim, bold: false, lineSpacing: 2 }),
    uiText(scene, tx, h / 2 - 32, value, { ...left, lines: 1, size: TYPE.caption, color: '#ffd45a' }),
  ]);
  // Справа: уровни кружками, цена и кнопка (или «Максимум»).
  const rx = w / 2 - right / 2 - 8;
  const pips = scene.add.graphics();
  const n = UPGRADE_PRICES[id].length;
  for (let i = 0; i < n; i++) {
    const x = rx + (i - (n - 1) / 2) * 40;
    pips.fillStyle(0x000000, 0.4);
    pips.fillCircle(x, -h / 2 + 34, 15);
    pips.fillStyle(i < level ? 0xffc23d : 0x5a4636, 1);
    pips.fillCircle(x, -h / 2 + 32, 12);
  }
  c.add(pips);
  if (price === null) {
    c.add(uiText(scene, rx, 20, t('tools_max'), { w: right, lines: 1, size: TYPE.body, color: '#ffd45a' }));
  } else {
    c.add(richText(scene, rx, -12, `${price} {coin}`, TYPE.body, coins >= price ? '#ffe8b0' : '#ff9a8a', true));
    c.add(new Button(scene, rx, h / 2 - 50, { w: 210, h: 84, label: t('tools_buy'), primary: coins >= price, fontSize: 34, onClick: onBuy }));
  }
  if (justBought) {
    c.setScale(0.9);
    scene.tweens.add({ targets: c, scale: 1, duration: 420, ease: 'Back.easeOut' });
  }
  return c;
}

/** Окно «Инструменты»: три бустера и (этап 7.2) подсказки. */
export function showTools(host: WorkshopHost, justBought?: UpgradeId) {
  const scene = host;
  const m = track(host, new Modal(scene, { w: 980 }));
  m.title(t('tools_title'));
  m.text(t('tools_intro'), TYPE.caption, C.textDim, 2);
  const buy = (id: UpgradeId) => {
    const price = upgradePrice(SaveService.load().economy, id) ?? 0;
    const r = buyTool(id);
    if (r === 'notEnoughCoins') {
      m.close(true);
      showNotEnough(scene, 'coins', price - workshopNow().coins);
      return;
    }
    if (typeof r === 'string') return;
    sfx.merge(2);
    m.close(true);
    host.refresh();
    showTools(host, id);
  };
  for (const id of UPGRADES) m.add(toolCard(scene, m.inner, id, () => buy(id), id === justBought), CARD_H, 0);
  m.buttons([new Button(scene, 0, 0, { w: 300, h: 120, label: t('ok'), onClick: () => m.close() })]);
  m.open();
  return m;
}
