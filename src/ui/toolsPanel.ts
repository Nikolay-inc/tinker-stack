// Окно «Инструменты» в мастерской (этап 7.1, по образцу экрана прокачки WorkshopScene Glowtrail): карточки бустеров —
// значок, название, что даёт сейчас и после улучшения, кружки уровней, цена в монетах и кнопка «Улучшить»; последняя
// карточка — подсказки (этап 7.2): бесплатные на сегодня, запас и покупка одной в запас.
// Покупка — buyTool (src/workshopStore.ts); показать бустер в игре — обучение на первом уровне, где он помогает
// (teachBoosters / teachSpare в GameScene).

import Phaser from 'phaser';
import { sfx } from '../audio';
import { FREE_HINTS_PER_DAY, HINT_PRICE, upgradePrice, upgradeValue } from '../core/economy';
import { UPGRADE_PRICES, UPGRADES, type UpgradeId } from '../core/workshopData';
import { t, tk } from '../i18n';
import { SaveService } from '../save/SaveService';
import { buyTool, workshopNow } from '../workshopStore';
import { buyHintNow, hintsInfo } from '../hints';
import { richText } from './currency';
import { Button, drawIcon, type IconName } from './draw';
import { Modal } from './Modal';
import { showNotEnough } from './notEnough';
import { C } from './theme';
import { TYPE } from './typo';
import { uiText } from './UIText';
import { track, type WorkshopHost } from './workshopPanels';
import { card } from './uiArt';
import { stepStars } from './stepStars';

const ICON: Record<UpgradeId, IconName> = { magnet: 'magnet', shelf: 'spare', key: 'wrench' };
const CARD_H = 324;
// Сетка карточки (после аудита сборки 65 — название налезало на описание, уровни точками липли к рамке): поля внутри
// рамки panel_small. Слева — значок и под ним уровни звёздами (как ступени построек). Справа от них три строки во
// всю ширину: название и цена; описание (до 2 строк); «сейчас → после» и кнопка.
const PAD_Y = 30;
const EDGE = 30;
const ICON_X = EDGE + 56;
const BTN_W = 230;
const BTN_H = 84;

/** Что даёт уровень прокачки — словами («2 заряда за попытку», «1 место», «нет»). */
const valueText = (id: UpgradeId, n: number) => tk(`tool_${id}_value`, { n });

interface CardText {
  name: string;
  body: string;
  value: string;
  /** Цена (монеты) или null — прокачано до конца. */
  price: number | null;
  coins: number;
  buyLabel: string;
  onBuy: () => void;
}

/** Три строки справа от значка: название и цена, описание, «сейчас → после» и кнопка (или «Максимум»). */
function rows(scene: Phaser.Scene, c: Phaser.GameObjects.Container, w: number, h: number, o: CardText) {
  const tx = -w / 2 + ICON_X + 52 + 24;
  const xr = w / 2 - EDGE;
  const yTop = -h / 2 + PAD_Y;
  const yBot = h / 2 - PAD_Y;
  const left = { originX: 0, align: 'left' as const };
  let priceW = 0;
  if (o.price !== null) {
    const price = richText(scene, 0, yTop + 26, `${o.price} {coin}`, TYPE.body, o.coins >= o.price ? '#ffe8b0' : '#ff9a8a', true);
    priceW = price.width;
    price.setX(xr - priceW / 2);
    c.add(price);
  }
  const title = uiText(scene, tx, yTop, o.name, { ...left, w: xr - tx - priceW - 20, originY: 0, lines: 1, size: TYPE.body * 1.05, color: '#ffe8b0' });
  const row3 = yBot - BTN_H / 2;
  const top = yTop + title.height * title.scaleY + 6;
  const bottom = row3 - BTN_H / 2 - 6;
  const desc = uiText(scene, tx, (top + bottom) / 2, o.body, { ...left, w: xr - tx, h: bottom - top, lines: 2, size: TYPE.caption, minScale: 0.88, color: C.textDim, bold: false, lineSpacing: 2 });
  c.add([title, desc]);
  let valW = xr - tx;
  if (o.price === null) {
    const max = uiText(scene, xr, row3, t('tools_max'), { w: BTN_W, lines: 1, size: TYPE.body, color: '#ffd45a', originX: 1, align: 'right' });
    valW -= max.width * max.scaleX + 20;
    c.add(max);
  } else {
    const b = new Button(scene, 0, row3, { w: BTN_W, h: BTN_H, label: o.buyLabel, primary: o.coins >= o.price, fontSize: 34, onClick: o.onBuy });
    b.setX(xr - b.buttonWidth / 2);
    valW -= b.buttonWidth + 20;
    c.add(b);
  }
  c.add(uiText(scene, tx, row3, o.value, { ...left, w: valW, h: BTN_H + 6, lines: 2, size: TYPE.caption, minScale: 0.88, color: '#ffd45a', lineSpacing: -2 }));
}

/** Карточка бустера; justBought — «пружинка» после покупки. */
function toolCard(scene: Phaser.Scene, w: number, id: UpgradeId, onBuy: () => void, justBought: boolean) {
  const e = SaveService.load().economy;
  const level = e.upgrades[id];
  const price = upgradePrice(e, id);
  const h = CARD_H - 14;
  const c = cardBase(scene, w, h, ICON[id], -20);
  const now = upgradeValue(e, id);
  const value = price === null ? t('tools_now_max', { v: valueText(id, now) }) : t('tools_now_next', { v: valueText(id, now), next: valueText(id, now + 1) });
  rows(scene, c, w, h, { name: tk(`tool_${id}_name`), body: tk(`tool_${id}_text`), value, price, coins: workshopNow().coins, buyLabel: t('tools_buy'), onBuy });
  // Уровни прокачки — звёздами под значком.
  const stars = stepStars(scene, level, 18, UPGRADE_PRICES[id].length);
  stars.c.setPosition(-w / 2 + ICON_X - stars.w / 2, 72);
  c.add(stars.c);
  if (justBought) {
    c.setScale(0.9);
    scene.tweens.add({ targets: c, scale: 1, duration: 420, ease: 'Back.easeOut' });
  }
  return c;
}

/** Общая подложка карточки: тёмная плашка с латунной рамкой и значок в латунном круге (iy — сдвиг значка по y). */
function cardBase(scene: Phaser.Scene, w: number, h: number, icon: IconName, iy = 0) {
  const c = scene.add.container(0, 0);
  const bg = scene.add.graphics();
  // Картинками (10В.5) — карточка panel_small; иначе тёмная плашка с латунной рамкой.
  const plateImg = card(scene, 0, 0, w, h, 0.45);
  if (plateImg) c.add(plateImg);
  else {
    bg.fillStyle(0x000000, 0.28);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 26);
    bg.lineStyle(3, C.brass, 0.6);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 26);
  }
  const ix = -w / 2 + ICON_X;
  bg.fillStyle(0x3a2516, 1);
  bg.fillCircle(ix, iy, 52);
  bg.lineStyle(5, C.brass, 1);
  bg.strokeCircle(ix, iy, 52);
  const g = scene.add.graphics().setPosition(ix, iy);
  drawIcon(g, icon, 80, 0xfff4dc);
  c.add([bg, g]);
  return c;
}

/** Карточка подсказок (этап 7.2): сколько бесплатных сегодня и в запасе, купить одну в запас. */
function hintCard(scene: Phaser.Scene, w: number, onBuy: () => void, justBought: boolean) {
  const h = CARD_H - 14;
  const c = cardBase(scene, w, h, 'bulb');
  const { free, bank } = hintsInfo();
  rows(scene, c, w, h, {
    name: t('hints_name'),
    body: t('hints_text', { n: FREE_HINTS_PER_DAY }),
    value: t('hints_value', { free, total: FREE_HINTS_PER_DAY, bank }),
    price: HINT_PRICE,
    coins: workshopNow().coins,
    buyLabel: t('hints_buy'),
    onBuy,
  });
  if (justBought) {
    c.setScale(0.9);
    scene.tweens.add({ targets: c, scale: 1, duration: 420, ease: 'Back.easeOut' });
  }
  return c;
}

/** Окно «Инструменты»: три бустера и подсказки. */
export function showTools(host: WorkshopHost, justBought?: UpgradeId | 'hint') {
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
  const buyHint = () => {
    if (!buyHintNow()) {
      m.close(true);
      showNotEnough(scene, 'coins', HINT_PRICE - workshopNow().coins);
      return;
    }
    sfx.star(1);
    m.close(true);
    host.refresh();
    showTools(host, 'hint');
  };
  m.add(hintCard(scene, m.inner, buyHint, justBought === 'hint'), CARD_H, 0);
  // Без кнопки «Понятно»: закрывают крестик и тап мимо окна — четыре карточки помещаются без уменьшения окна.
  m.open();
  return m;
}
