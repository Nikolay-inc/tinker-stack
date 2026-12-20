// Витрина скинов в магазине (этап 11.2, по образцу гардероба Glowtrail): слоты сверху (детали, стеллаж, лампа,
// машина, енот), под ними карточки скинов слота — образец, название, редкость и действие: «Надето», «Надеть»,
// цена и «Купить» (монеты или болты) или откуда берётся (награда района, календарь, стартовый набор).

import Phaser from 'phaser';
import { sfx } from '../audio';
import { skinById, skinsOf, type Rarity, type SkinItem, type SkinSlot } from '../core/skins';
import { fmt, t, tk } from '../i18n';
import { buySkin, hasSkin, isWorn, skinCurrency, skinShortage, wearSkin } from '../skinStore';
import { repaintPieces } from './artLevel';
import { repaintGarageCar } from './artWorkshop';
import { richText } from './currency';
import { Button, layoutRow } from './draw';
import { toast } from './meta';
import { Modal } from './Modal';
import { showNotEnough } from './notEnough';
import { skinIcon } from './skinPreview';
import { card, CARD_IN, SMALL } from './storeUi';
import { C, W } from './theme';
import { uiText } from './UIText';
import { TYPE } from './typo';

/** Надеть скин и сразу перерисовать то, что уже нарисовано: детали — текстуры piece-*, машина — седан «Гаража». */
export function wearAndApply(scene: Phaser.Scene, id: string): boolean {
  if (!wearSkin(id)) return false;
  const slot = skinById(id)?.slot;
  if (slot === 'pieces') repaintPieces(scene);
  if (slot === 'car') repaintGarageCar(scene);
  return true;
}

export const SLOT_ORDER: readonly SkinSlot[] = ['pieces', 'rack', 'lamp', 'car', 'outfit'];

/** Цвет подписи редкости (и рамки карточки у редких). */
export const RARITY_COLOR: Record<Rarity, string> = { common: '#c9d1d9', rare: '#6cb8ff', epic: '#d29bff', special: '#ffd36b' };
const RARITY_EDGE: Partial<Record<Rarity, number>> = { rare: 0x6cb8ff, epic: 0xd29bff, special: 0xffd36b };

/** Откуда берётся скин, которого нет и который не продаётся. */
function sourceText(it: SkinItem): string {
  if (it.source === 'district') return t('skin_src_district', { district: tk(`world.${it.district}`) });
  if (it.source === 'daily') return t('skin_src_daily');
  if (it.source === 'starter') return t('skin_src_starter');
  return '';
}

/**
 * Витрина в полосе area (мировые y). slot — выбранный слот; onSlot — выбрать другой (сцена перерисовывается);
 * refresh — после покупки или смены скина. Возвращает прямоугольники карточек (фон прячет декор).
 */
export function drawSkins(scene: Phaser.Scene, area: { top: number; bottom: number }, slot: SkinSlot, onSlot: (s: SkinSlot) => void, refresh: () => void): Phaser.Geom.Rectangle[] {
  const rects: Phaser.Geom.Rectangle[] = [];
  // Слоты — ряд кнопок.
  const gap = 12;
  const by = area.top + 46;
  // Ширина кнопок — по подписям (после аудита сборки 65: при равных ширинах «Стеллаж» не влезал и рвался переносом).
  const slotBtns = SLOT_ORDER.map((s) => {
    const b = new Button(scene, 0, by, { w: 120, h: 92, label: t(`skin_slot_${s}`), primary: s === slot, fontSize: 34, onClick: () => s !== slot && (sfx.tap(), onSlot(s)) });
    b.setName(`slot:${s}`);
    return b;
  });
  layoutRow(slotBtns, W / 2, gap);
  for (const b of slotBtns) rects.push(new Phaser.Geom.Rectangle(b.x - b.buttonWidth / 2, by - 46, b.buttonWidth, 92));
  // Карточки — две колонки.
  const items = skinsOf(slot);
  const rows = Math.ceil(items.length / 2);
  const top = by + 46 + 24;
  const cg = 22;
  const cw = Math.floor((W - 80 - cg) / 2);
  const ch = Math.min(460, Math.floor((area.bottom - top - cg * (rows - 1)) / rows));
  items.forEach((it, i) => {
    const x = 40 + cw / 2 + (i % 2) * (cw + cg);
    const y = top + ch / 2 + Math.floor(i / 2) * (ch + cg);
    rects.push(drawCard(scene, it, x, y, cw, ch, refresh));
  });
  return rects;
}

function drawCard(scene: Phaser.Scene, it: SkinItem, x: number, y: number, w: number, h: number, refresh: () => void): Phaser.Geom.Rectangle {
  const worn = isWorn(it);
  const owned = hasSkin(it.id);
  card(scene, x, y, w, h, worn ? C.good : RARITY_EDGE[it.rarity]);
  // Всё — внутри рамки (CARD_IN от края): сверху образец, под ним с воздухом название и редкость, внизу действие.
  const P = CARD_IN;
  const top = y - h / 2;
  const inner = w - 2 * P;
  const bh = Math.round(Math.min(84, h * 0.2));
  // Мелкий текст карточки — не меньше ~11 pt на 375 (после сборки 89: редкость и «откуда» были 8–9 pt); условие
  // получения — до 3 строк, под него полоса выше кнопки.
  const cur = skinCurrency(it);
  const source = !worn && !owned && !cur;
  const perLine = (inner + 12) / (SMALL * 0.55);
  const len = source ? sourceText(it).length : 0;
  const srcLines = len > perLine * 2.6 ? 4 : len > perLine * 1.6 ? 3 : 2;
  const srcH = Math.round(SMALL * 1.26 * srcLines);
  const actH = source ? srcH : bh;
  const ay = top + h - P - actH / 2;
  const nameH = 50;
  const rarH = 46;
  const iconH = Math.max(70, ay - actH / 2 - 12 - rarH - nameH - 12 - (top + P));
  // Образец рисуется по ширине size, высотой ~0,4 (детали) или ~0,7 (остальное) от неё — вписываем в полосу iconH.
  const tall = it.slot === 'pieces' ? 0.42 : 0.72;
  const icon = skinIcon(scene, it.id, Math.min(inner, iconH / tall));
  icon.setPosition(x, top + P + iconH / 2);
  const ny = top + P + iconH + 12 + nameH / 2;
  uiText(scene, x, ny, tk(`skin.${it.id}`), { w: inner, h: nameH, lines: 1, size: 38, color: C.text, bold: true });
  uiText(scene, x, ny + nameH / 2 + rarH / 2, t(`skin_rarity_${it.rarity}`), { w: inner, h: rarH, lines: 1, size: SMALL, minScale: 1, color: RARITY_COLOR[it.rarity], bold: true });
  // Действие.
  if (worn) {
    const b = new Button(scene, x, ay, { w: inner, h: bh, maxW: inner, label: t('skin_worn'), fontSize: 34, onClick: () => sfx.tap() });
    b.setEnabled(false).setName(`skin:${it.id}`);
  } else if (owned) {
    new Button(scene, x, ay, {
      w: inner,
      h: bh,
      maxW: inner,
      label: t('skin_wear'),
      primary: true,
      fontSize: 34,
      onClick: () => {
        if (wearAndApply(scene, it.id)) {
          sfx.tap();
          refresh();
        }
      },
    }).setName(`skin:${it.id}`);
  } else if (cur) {
    // Цена слева, «Купить» справа — оба внутри рамки.
    const enough = skinShortage(it) === 0;
    const price = richText(scene, 0, 0, `${fmt(it.price)} {${cur === 'coins' ? 'coin' : 'bolt'}}`, 36, enough ? '#ffe8b0' : '#ff9a8a', true, inner * 0.45, 1);
    price.setPosition(x - inner / 2 + price.width / 2, ay);
    const bw = inner - price.width - 16;
    const b = new Button(scene, 0, ay, { w: bw, h: bh, maxW: bw, label: t('skin_buy'), primary: enough, fontSize: 34, onClick: () => confirmBuy(scene, it, refresh) }).setName(`skin:${it.id}`);
    b.setX(x + inner / 2 - b.buttonWidth / 2);
  } else uiText(scene, x, ay, sourceText(it), { w: inner + 12, h: srcH, lines: srcLines, size: SMALL, minScale: 1, color: C.textDim, bold: false });
  return new Phaser.Geom.Rectangle(x - w / 2, top, w, h);
}

/** «Купить …за N?» — не хватает валюты — окно «Где заработать»; купил — сразу надеть. */
function confirmBuy(scene: Phaser.Scene, it: SkinItem, refresh: () => void) {
  sfx.tap();
  const cur = skinCurrency(it);
  if (!cur) return;
  const short = skinShortage(it);
  if (short > 0) return showNotEnough(scene, cur, short);
  const m = new Modal(scene, { w: 860 });
  m.add(skinIcon(scene, it.id, 300), 220);
  m.title(tk(`skin.${it.id}`), TYPE.title);
  m.add(richText(scene, 0, 0, t('skin_buy_ask', { price: `${fmt(it.price)} {${cur === 'coins' ? 'coin' : 'bolt'}}` }), TYPE.body, C.text, true, m.inner, 2), TYPE.body * 2 + 10);
  m.buttons([
    new Button(scene, 0, 0, { w: 280, h: 110, label: t('cancel'), onClick: () => m.close() }),
    new Button(scene, 0, 0, {
      w: 340,
      h: 120,
      label: t('skin_buy'),
      primary: true,
      onClick: () => {
        const r = buySkin(it.id);
        m.close();
        if (r === 'not_enough') return showNotEnough(scene, cur, skinShortage(it));
        if (r !== 'ok') return;
        wearAndApply(scene, it.id);
        sfx.win();
        // Витрина перерисовывается перезапуском сцены — уведомление показываем уже на новой.
        scene.events.once('create', () => toast(scene, t('skin_bought', { name: tk(`skin.${it.id}`) })));
        refresh();
      },
    }),
  ]);
  m.open();
}
