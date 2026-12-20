// Покупки в интерфейсе (этап 11.1, перенесено из Glowtrail): витрина «Покупки» в магазине, окно стартового набора,
// «Докупить» монеты, «Восстановить покупки». Цены — только из стора (RevenueCat), уже в валюте игрока; пока стор
// не ответил — «…». Товаров в сторе нет (ещё не созданы в Play Console) или список ещё грузится — покупок в интерфейсе
// нет вовсе (monetization/index: purchasesShown, restoreShown, productForSale, buyCoinsOffered). Элементы с реальной
// ценой — с именем `money:<товар>`, кнопка восстановления — `restore`. В веб-версии покупок нет: витрина показывает
// товары с пометкой «доступно в приложении».

import Phaser from 'phaser';
import { sfx } from '../audio';
import { PRODUCT_GRANTS, type ProductKey } from '../core/shop';
import { fmt, t, tk } from '../i18n';
import { skinIcon } from './skinPreview';
import {
  buy,
  cachedProducts,
  loadProducts,
  logStoreView,
  noAdsOwned,
  productForSale,
  purchasesShown,
  restorePurchases,
  restoreShown,
  starterAvailable,
  storeSupported,
  type BuyResult,
} from '../monetization/index';
import { iconObj, drawCoin, richText } from './currency';
import { Button, drawIcon, type IconName } from './draw';
import { toast } from './meta';
import { Modal } from './Modal';
import { drawSteelPlate, steelWindows } from './steelPlate';
import { C, W } from './theme';
import { uiText } from './UIText';
import { TYPE } from './typo';
import { card as cardPlate } from './uiArt';

/** Цена товара из стора (кэш) или «…», пока не загрузилась. */
export const priceOf = (key: ProductKey) => cachedProducts().find((p) => p.key === key)?.price ?? '…';

/** Подпись товара: что даёт покупка (значки валют — {coin}). */
export function productLabel(key: ProductKey): string {
  const g = PRODUCT_GRANTS[key];
  if (key === 'noads') return t('store_noads');
  if (key === 'starter') return t('starter_title');
  if (g.hints) return t('store_hints', { n: g.hints });
  return t('store_coins', { n: fmt(g.coins ?? 0) });
}

const ICON: Record<ProductKey, IconName | 'coin'> = { noads: 'shield', starter: 'gift', hints_10: 'bulb', hints_30: 'bulb', coins_s: 'coin', coins_l: 'coin' };

/** Купить с сообщением о результате; onDone — после успешной покупки (обновить экран). */
export async function purchase(scene: Phaser.Scene, key: ProductKey, onDone?: () => void): Promise<BuyResult> {
  sfx.tap();
  const r = await buy(key);
  if (!scene.scene.isActive()) return r;
  if (r === 'ok') {
    sfx.win();
    toastThen(scene, t('purchase_done', { name: productLabel(key) }), onDone);
  } else if (r === 'failed' || r === 'unavailable') {
    sfx.invalid();
    toast(scene, t('purchase_failed'));
  } else if (r === 'unsupported') toast(scene, t('store_app_only'));
  return r;
}

/** Кнопка «Восстановить покупки» (магазин, профиль) — только если restoreShown(); имя `restore` — для проверок. */
export function restoreButton(scene: Phaser.Scene, x: number, y: number, o: { w: number; h: number; fontSize: number; onDone?: () => void }) {
  return new Button(scene, x, y, { w: o.w, h: o.h, icon: 'restart', label: t('restore_purchases'), fontSize: o.fontSize, onClick: () => void restoreWithToast(scene, o.onDone) }).setName('restore');
}

/** «Восстановить покупки» с сообщением. */
export async function restoreWithToast(scene: Phaser.Scene, onDone?: () => void) {
  sfx.tap();
  const r = await restorePurchases();
  if (!scene.scene.isActive()) return;
  if (!r) return void toast(scene, t('restore_failed'));
  if (r.noAds || r.restored > 0) toastThen(scene, t('restore_done'), onDone);
  else toast(scene, t('restore_none'));
}

/** Сообщение и перерисовка экрана (onDone перезапускает сцену — тогда сообщение показываем уже на новой). */
function toastThen(scene: Phaser.Scene, msg: string, onDone?: () => void) {
  if (!onDone) return void toast(scene, msg);
  const onCreate = () => toast(scene, msg);
  scene.events.once(Phaser.Scenes.Events.CREATE, onCreate);
  onDone();
  scene.time.delayedCall(0, () => {
    scene.events.off(Phaser.Scenes.Events.CREATE, onCreate);
    toast(scene, msg);
  });
}

/** Кнопка «Купить за <цена>»; цена догружается из стора, если её ещё нет. В вебе — неактивная «В приложении». */
function priceButton(scene: Phaser.Scene, key: ProductKey, o: { w: number; h: number; fontSize: number; primary?: boolean; onClick: () => void }) {
  const btn = new Button(scene, 0, 0, { w: o.w, h: o.h, label: storeSupported() ? priceOf(key) : t('store_in_app'), fontSize: o.fontSize, primary: o.primary ?? true, onClick: o.onClick }).setName(`money:${key}`);
  if (!storeSupported()) btn.setEnabled(false);
  else if (priceOf(key) === '…') void loadProducts().then(() => btn.scene && btn.setLabel(priceOf(key)));
  return btn;
}

/** Значок товара (монета — своим рисунком). */
function iconAt(scene: Phaser.Scene, key: ProductKey, x: number, y: number, size: number) {
  const ic = ICON[key];
  const g = scene.add.graphics();
  if (ic === 'coin') drawCoin(g, x, y, size * 0.4);
  else {
    g.setPosition(x, y);
    drawIcon(g, ic, size, 0xffd36b);
  }
  return g;
}

/**
 * Окно стартового набора: «Без рекламы», 20 подсказок, 500 монет. source — откуда предложили (лог store_view):
 * после победы, после «Почти!» или из магазина.
 */
export function showStarterOffer(scene: Phaser.Scene, source: 'win' | 'almost' | 'shop', onClose?: () => void, onBought?: () => void) {
  logStoreView(`starter_${source}`);
  const m = new Modal(scene, { w: 940, onClose, closable: true });
  m.title(t('starter_title'), TYPE.title * 1.25, '#ffd36b');
  m.text(t('starter_sub'), TYPE.body, C.textDim, 2);
  const g = PRODUCT_GRANTS.starter;
  const rows: { icon: IconName | 'coin' | 'skin'; text: string }[] = [
    { icon: 'shield', text: t('starter_noads') },
    { icon: 'bulb', text: t('starter_hints', { n: g.hints ?? 0 }) },
    { icon: 'coin', text: t('starter_coins', { n: fmt(g.coins ?? 0) }) },
    ...(g.item ? [{ icon: 'skin' as const, text: t('starter_skin', { name: tk(`skin.${g.item}`) }) }] : []),
  ];
  for (const r of rows) {
    const c = scene.add.container(0, 0);
    const pl = cardPlate(scene, 0, 0, m.inner, 96, 0.4);
    if (pl) c.add(pl);
    else {
      const bg = scene.add.graphics();
      bg.fillStyle(0x000000, 0.28);
      bg.fillRoundedRect(-m.inner / 2, -48, m.inner, 96, 24);
      c.add(bg);
    }
    const ix = -m.inner / 2 + 64;
    const ig = scene.add.graphics();
    if (r.icon === 'coin') c.add(iconObj(scene, 'coin', ix, 0, 28));
    else if (r.icon === 'skin') c.add(skinIcon(scene, g.item!, 110).setPosition(ix, 0));
    else {
      ig.setPosition(ix, 0);
      drawIcon(ig, r.icon, 70, 0xffd36b);
    }
    c.add(ig);
    const tw = m.inner - 150;
    const rt = richText(scene, 0, 0, r.text, TYPE.caption + 2, C.text, true, tw, 2);
    rt.setX(-m.inner / 2 + 120 + rt.width / 2);
    c.add(rt);
    m.add(c, 96, 12);
  }
  m.space(10);
  const buyBtn = priceButton(scene, 'starter', {
    w: 520,
    h: 130,
    fontSize: 46,
    onClick: () =>
      void purchase(scene, 'starter', () => {
        m.close(true);
        onBought?.();
      }),
  });
  m.buttons([buyBtn]);
  if (!storeSupported()) m.text(t('store_app_only'), TYPE.caption, C.textDim, 2);
  m.buttons([new Button(scene, 0, 0, { w: 300, h: 96, label: t('later'), fontSize: TYPE.caption, onClick: () => m.close() })]);
  m.open();
  return m;
}

/** «Докупить» монеты (из окна «Не хватает»): два набора с ценами из стора. */
export function showBuyCoins(scene: Phaser.Scene, onClose?: () => void) {
  logStoreView('not_enough');
  const m = new Modal(scene, { w: 900, onClose, closable: true });
  m.title(t('buy_coins_title'));
  for (const key of ['coins_s', 'coins_l'] as const) {
    const c = scene.add.container(0, 0);
    const pl = cardPlate(scene, 0, 0, m.inner, 120, 0.45);
    if (pl) c.add(pl);
    else {
      const bg = scene.add.graphics();
      bg.fillStyle(0x000000, 0.28);
      bg.fillRoundedRect(-m.inner / 2, -60, m.inner, 120, 26);
      c.add(bg);
    }
    c.add(iconObj(scene, 'coin', -m.inner / 2 + 70, 0, 32));
    const btn = priceButton(scene, key, { w: 240, h: 96, fontSize: TYPE.caption, onClick: () => void purchase(scene, key, () => m.close(true)) });
    btn.setX(m.inner / 2 - 24 - btn.buttonWidth / 2);
    const tw = m.inner - btn.buttonWidth - 170;
    const rt = richText(scene, 0, 0, productLabel(key), TYPE.caption + 4, C.text, true, tw, 2);
    rt.setX(-m.inner / 2 + 125 + rt.width / 2);
    c.add([rt, btn]);
    m.add(c, 120, 18);
  }
  if (!storeSupported()) m.text(t('store_app_only'), TYPE.caption, C.textDim, 2);
  m.open();
  return m;
}

// ---------------------------------------------------------------------------
// Витрина «Покупки» в магазине

/**
 * Отступ содержимого карточки витрины от её края: рамка panel_small в масштабе 0,45 (~25) и воздух. Всё, что внутри
 * карточки (значки, тексты, кнопки), — не ближе к краю.
 */
export const CARD_IN = 40;
/** Мелкий текст карточек магазина и скинов: ~11,3 pt на экране 375 pt (после сборки 89 было 8–9 pt). */
export const SMALL = 34;

/** Карточка витрины: картинками (10В.5) — panel_small, в стальной графике — стальная плашка, иначе — тёмная доска. */
export function card(scene: Phaser.Scene, x: number, y: number, w: number, h: number, accent?: number) {
  const pl = cardPlate(scene, x, y, w, h, 0.45);
  const g = scene.add.graphics();
  // Картинка создана раньше рамки подсветки — лежит под ней.
  if (!pl && steelWindows()) drawSteelPlate(g, x - w / 2, y - h / 2, w, h, 30);
  else if (!pl) {
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(x - w / 2, y - h / 2 + 8, w, h, 30);
    g.fillStyle(C.panel, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 30);
  }
  if (accent !== undefined) {
    g.lineStyle(5, accent, 1);
    if (pl) g.strokeRoundedRect(x - w / 2 + 6, y - h / 2 + 6, w - 12, h - 12, 22);
    else g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 30);
  }
  return g;
}

/**
 * Витрина: стартовый набор (если доступен), «Без рекламы», подсказки и монеты, «Восстановить покупки». В вебе — сверху
 * пометка «доступно в приложении», кнопки цен неактивны. Возвращает прямоугольники карточек (фон прячет декор).
 */
export function drawPurchases(scene: Phaser.Scene, area: { top: number; bottom: number }, refresh: () => void): Phaser.Geom.Rectangle[] {
  const rects: Phaser.Geom.Rectangle[] = [];
  if (!purchasesShown()) return rects;
  const L = 60;
  const R = W - 60;
  const cw = R - L;
  const P = CARD_IN;
  const app = storeSupported();
  const has = (key: ProductKey) => !app || productForSale(key);
  logStoreView('shop');
  // Высоты карточек по содержимому; не влезают — сжимаются промежутки, потом карточки (не меньше 0,85).
  const noteH = app ? 0 : 96;
  const starterH = starterAvailable() ? 270 : 0;
  const noadsH = has('noads') || noAdsOwned() ? 310 : 0;
  const pairs = ([['hints_10', 'hints_30'], ['coins_s', 'coins_l']] as const).filter((pair) => pair.some(has));
  const pairH = 290;
  const restoreH = restoreShown() ? 120 : 0;
  const blocks = [starterH, noadsH, ...pairs.map(() => pairH)].filter(Boolean);
  const need = noteH + blocks.reduce((a, b) => a + b, 0) + restoreH;
  const free = area.bottom - area.top;
  // Сжимаются только карточки подсказок и монет: у набора и «Без рекламы» описание — не мельче SMALL, им нужна вся высота.
  const fixed = noteH + starterH + noadsH + restoreH + 24 * blocks.length;
  const k = Math.max(0.8, Math.min(1, (free - fixed) / Math.max(1, pairs.length * pairH)));
  const gap = Math.max(14, Math.min(30, (free - need * k) / Math.max(1, blocks.length)));
  let y = area.top + 4;
  if (!app) {
    uiText(scene, W / 2, y + (noteH * k) / 2 - 8, t('store_app_only'), { w: cw, lines: 2, size: TYPE.caption, color: '#ffd36b' });
    y += noteH * k;
  }
  if (starterH) {
    const h = starterH;
    card(scene, W / 2, y + h / 2, cw, h, 0xffd36b);
    rects.push(new Phaser.Geom.Rectangle(L, y, cw, h));
    iconAt(scene, 'starter', L + P + 50, y + h / 2, 96);
    // Сверху — название и кнопка цены, под ними во всю ширину — описание (после аудита сборки 65: рядом с кнопкой
    // ему не хватало места, и шрифт ужимался до 30).
    const tx = L + P + 116;
    const btn = priceButton(scene, 'starter', { w: 220, h: 88, fontSize: 34, onClick: () => showStarterOffer(scene, 'shop', undefined, refresh) });
    btn.setPosition(R - P - btn.buttonWidth / 2, y + P + 44);
    const tw = R - P - 20 - btn.buttonWidth - tx;
    uiText(scene, tx, y + P + 44, t('starter_title'), { w: tw, h: 52, lines: 1, size: 40, color: '#ffd36b', originX: 0, align: 'left' });
    uiText(scene, tx, y + P + 100, t('starter_short', { n: PRODUCT_GRANTS.starter.hints ?? 0, coins: fmt(PRODUCT_GRANTS.starter.coins ?? 0) }), { w: R - P - tx, h: h - 2 * P - 100, lines: 2, size: SMALL, minScale: 1, color: C.textDim, bold: false, originX: 0, originY: 0, align: 'left' });
    y += h + gap;
  }
  if (noadsH) {
    const h = noadsH;
    card(scene, W / 2, y + h / 2, cw, h);
    rects.push(new Phaser.Geom.Rectangle(L, y, cw, h));
    iconAt(scene, 'noads', L + P + 50, y + h / 2, 80);
    const tx = L + P + 116;
    let bw = 220;
    if (noAdsOwned()) uiText(scene, R - P - 110, y + P + 44, t('store_owned'), { w: 220, size: 34, color: '#8ef0c8' });
    else {
      const btn = priceButton(scene, 'noads', { w: 220, h: 88, fontSize: 34, onClick: () => void purchase(scene, 'noads', refresh) });
      btn.setPosition(R - P - btn.buttonWidth / 2, y + P + 44);
      bw = btn.buttonWidth;
    }
    const tw = R - P - 20 - bw - tx;
    uiText(scene, tx, y + P + 44, t('store_noads'), { w: tw, h: 48, lines: 1, size: 36, originX: 0, align: 'left' });
    uiText(scene, tx, y + P + 100, t('store_noads_descr'), { w: R - P - tx, h: h - 2 * P - 90, lines: 3, size: SMALL, minScale: 1, color: C.textDim, bold: false, originX: 0, originY: 0, align: 'left' });
    y += h + gap;
  }
  const half = (cw - 24) / 2;
  for (const pair of pairs) {
    const h = pairH * k;
    pair.forEach((key, i) => {
      if (!has(key)) return;
      const cx = L + half / 2 + i * (half + 24);
      card(scene, cx, y + h / 2, half, h);
      rects.push(new Phaser.Geom.Rectangle(cx - half / 2, y, half, h));
      // Сверху вниз внутри рамки: значок, подпись, кнопка цены — каждому своя полоса.
      iconAt(scene, key, cx, y + P + 36, 60);
      richText(scene, cx, y + P + 104, productLabel(key), TYPE.caption + 2, C.text, true, half - 2 * P, 1);
      const btn = priceButton(scene, key, { w: half - 2 * P - 10, h: 80, fontSize: 34, onClick: () => void purchase(scene, key, refresh) });
      btn.setPosition(cx, y + h - P - 44);
    });
    y += h + gap;
  }
  if (restoreH) {
    const b = restoreButton(scene, W / 2, Math.min(y + 50, area.bottom - 50), { w: 520, h: 92, fontSize: 34, onDone: refresh });
    rects.push(b.getBounds());
  }
  return rects;
}
