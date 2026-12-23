// Окна украшений (Украшения 2.0): каталог «Украсить» с вкладками и прокруткой, меню поставленного украшения, окно
// премиум-украшения и витрина «Украшения» в магазине. Расстановку на карте ведёт WorkshopScene (startPlacing).

import Phaser from 'phaser';
import { sfx } from '../audio';
import { DECOR_TABS, decorAt, decorCount, decorFits, decorFlipped, decorInStock, decorItem, decorOfTab, decorPlacedCount, decorPrice, freePlaces, PREMIUM_DECOR, type DecorItem, type DecorTab } from '../core/decor';
import { t, tk } from '../i18n';
import { loadProducts, logStoreView, premiumDecorOwned, productForSale, storeStatus, storeSupported } from '../monetization/index';
import { removeDecor, setDecor, turnDecor, workshopNow } from '../workshopStore';
import { decorDrawn, decorSprite } from './decorArt';
import { Button } from './draw';
import { toast } from './meta';
import { Modal } from './Modal';
import { showNotEnough } from './notEnough';
import { card as shopCard, priceButton, purchase, SMALL } from './storeUi';
import { C, W } from './theme';
import { SPACE, TYPE } from './typo';
import { card } from './uiArt';
import { uiText } from './UIText';
import { currentView } from './viewport';
import { track, type WorkshopHost } from './workshopPanels';

export const decorName = (id: string) => tk(`decor.${id}`);
const kindName = (it: DecorItem) => tk(`decor_kind_${it.fits[0]}`);
/** Золотая рамка премиума. */
const GOLD = 0xffd45a;

/**
 * Украшение видно игроку: оно уже есть у него или нарисовано (decorDrawn), а премиум к тому же продаёт стор (или это
 * веб-версия — витрина «В приложении»).
 */
function decorShown(it: DecorItem): boolean {
  if (it.product ? premiumDecorOwned().includes(it.id) : decorCount(workshopNow().w.decor, it.id) > 0) return true;
  return decorDrawn(it.id) && (!it.product || !storeSupported() || productForSale(it.product));
}
/** Премиум-украшения для витрины магазина; пусто — вкладки «Украшения» в магазине нет. */
export const shopDecor = () => PREMIUM_DECOR.filter(decorShown);

/** Последняя открытая вкладка каталога — каталог открывается на ней же. */
let lastTab: DecorTab = 'all';

/**
 * Каталог украшений. slot — «Заменить»: только то, что подходит к этому месту, и выбор сразу встаёт туда.
 * Выбрал — каталог закрывается, на карте подсвечиваются свободные места (host.startPlacing).
 */
export function showDecorCatalog(host: WorkshopHost, o: { tab?: DecorTab; slot?: number; instant?: boolean; scroll?: number } = {}): Modal {
  const scene = host;
  // Вкладки, где пусто (нечего показать), не рисуем.
  const tabs = DECOR_TABS.filter((k) => decorOfTab(k).some(decorShown));
  const want = o.tab ?? lastTab;
  const tab = (lastTab = tabs.includes(want) ? want : 'all');
  const v = workshopNow();
  const d = v.w.decor;
  const premium = premiumDecorOwned();
  const m = track(host, new Modal(scene, { w: 980, instant: o.instant }));
  m.title(t('decor_catalog'), TYPE.title * 1.1);
  const reopen = (next: DecorTab, scroll = 0) => {
    m.destroy();
    host.modal = undefined;
    showDecorCatalog(host, { ...o, tab: next, instant: true, scroll });
  };
  const inRow = Math.ceil((tabs.length + 1) / 2);
  for (const part of [tabs.slice(0, inRow), tabs.slice(inRow)])
    m.buttons(
      part.map((k) => new Button(scene, 0, 0, { w: 130, h: 84, label: tk(`decor_tab_${k}`), fontSize: 34, primary: k === tab, onClick: () => k !== tab && (sfx.tap(), reopen(k)) })),
      14,
    );
  const items = decorOfTab(tab).filter((it) => decorShown(it) && (o.slot === undefined || decorFits(it.id, o.slot)));

  // Список прокручивается: контейнер — в корне сцены (маска у вложенных не работает), каждый кадр стоит за окном.
  const gap = 20;
  const cw = Math.floor((m.inner - gap) / 2);
  const ch = 466;
  const rows = Math.ceil(items.length / 2);
  const content = Math.max(1, rows) * (ch + gap) - gap;
  const view = currentView(scene);
  const used = 118 + 2 * 92 + 3 * SPACE.gap + m.pad * 2 + 20;
  const listH = Math.min(content, Math.max(ch, view.safeBottom - view.safeTop - 60 - used));
  const anchor = m.add(scene.add.zone(0, 0, m.inner, listH), listH);
  const list = scene.add.container(0, 0).setDepth(101).setData('uiScroll', true);
  const maskG = scene.make.graphics({}, false);
  list.setMask(maskG.createGeometryMask());
  const minY = Math.min(0, listH - content);
  let scroll = Phaser.Math.Clamp(o.scroll ?? 0, minY, 0);
  let moved = false;
  const cells: { c: Phaser.GameObjects.Container; y: number }[] = [];
  const bar = scene.add.rectangle(m.inner / 2 + 16, 0, 8, Math.max(60, (listH * listH) / content), 0xffd45a, 0.7).setVisible(minY < 0);
  const box = () => {
    const k = m.body.scaleX;
    const top = m.body.y + (anchor.y - listH / 2) * k;
    return { k, top, bottom: top + listH * k };
  };
  const place = () => {
    const { k, top, bottom } = box();
    list.setPosition(m.body.x, top + scroll * k).setScale(k).setAlpha(m.root.alpha);
    maskG.clear().fillStyle(0xffffff).fillRect(m.body.x - (m.inner / 2 + 4) * k, top, (m.inner + 8) * k, bottom - top);
    bar.setY(anchor.y - listH / 2 + bar.height / 2 + (minY ? (scroll / minY) * (listH - bar.height) : 0));
    for (const it of cells) it.c.setVisible(it.y + ch / 2 + scroll > 0 && it.y - ch / 2 + scroll < listH);
  };
  /** Тап по карточке: не прокрутка и палец — внутри списка (под вкладками карточка обрезана маской). */
  const tap = (fn: () => void) => () => {
    const { top, bottom } = box();
    const y = scene.input.activePointer.worldY;
    if (!moved && !m.isClosed && y >= top && y <= bottom) fn();
  };

  /** Обрезанное маской не нажимается: иначе уехавшая вверх карточка закрывала бы вкладки. */
  const clip = (o: Phaser.GameObjects.Zone | Button) => {
    const hit = o.input!;
    const inner = hit.hitAreaCallback;
    hit.hitAreaCallback = (area, x, y, obj) => {
      if (!inner(area, x, y, obj)) return false;
      const wy = o.getWorldTransformMatrix().transformPoint(x - o.displayOriginX, y - o.displayOriginY).y;
      const { top, bottom } = box();
      return wy >= top && wy <= bottom;
    };
  };

  const pick = (it: DecorItem) => {
    const stock = decorInStock(d, it.id, premium);
    if (it.product && !stock) return void showPremiumDecor(host, it.id, () => reopen(tab, scroll));
    if (o.slot === undefined && !freePlaces(d, host.district, it.id).length) return void toast(scene, t('decor_no_place'));
    const price = decorPrice(it);
    if (!stock && price && v[price.currency] < price.amount) {
      m.close(true);
      return void showNotEnough(host, price.currency, price.amount - v[price.currency]);
    }
    m.close(true);
    if (o.slot === undefined) return host.startPlacing(it.id);
    if (typeof setDecor(host.district, o.slot, it.id, true) === 'string') return;
    sfx.place(2);
    host.refresh();
    host.playDecor(o.slot);
  };

  items.forEach((it, i) => {
    const c = scene.add.container((i % 2 ? 1 : -1) * ((cw + gap) / 2), Math.floor(i / 2) * (ch + gap) + ch / 2);
    const pl = card(scene, 0, 0, cw, ch, 0.45);
    const g = scene.add.graphics();
    if (pl) c.add(pl);
    else g.fillStyle(0x2a1c12, 1).fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 18);
    if (it.product) g.lineStyle(5, GOLD, 1).strokeRoundedRect(-cw / 2 + 5, -ch / 2 + 5, cw - 10, ch - 10, 20);
    const stock = decorInStock(d, it.id, premium);
    const n = it.product ? Number(stock) : decorCount(d, it.id);
    // Крупный образец, название, строка «Есть ×N · стоит M» (или вид места) и кнопка: поставить со склада или купить.
    const img = decorSprite(scene, it.id, cw - 90, 180, false).setPosition(0, -ch / 2 + 44 + 180);
    const name = uiText(scene, 0, -ch / 2 + 274, decorName(it.id), { w: cw - 60, h: 96, lines: 2, size: 36, minScale: 0.95 });
    const have = it.product ? t('decor_have_premium', { m: decorPlacedCount(d, it.id) }) : t('decor_have', { n, m: decorPlacedCount(d, it.id) });
    const info = uiText(scene, 0, -ch / 2 + 341, n ? have : kindName(it), { w: cw - 50, lines: 1, size: 34, minScale: 1, color: n ? '#9be37a' : C.textDim, bold: !!n });
    const zone = scene.add.zone(0, 0, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerup', tap(() => (sfx.tap(), it.product && !stock ? showPremiumDecor(host, it.id, () => reopen(tab, scroll)) : pick(it))));
    let btn: Button;
    const by = ch / 2 - 62;
    if (it.product && !stock) btn = priceButton(scene, it.product, { w: cw - 90, h: 84, fontSize: 36, onClick: tap(() => void purchase(scene, it.product!, () => reopen(tab, scroll), () => (m.close(true), host.startPlacing(it.id)))) });
    else {
      const p = stock ? null : decorPrice(it);
      btn = new Button(scene, 0, 0, {
        w: cw - 90,
        h: 84,
        label: p ? String(p.amount) : t('decor_put'),
        suffix: p ? (p.currency === 'coins' ? 'coin' : 'bolt') : undefined,
        fontSize: 38,
        primary: !p || v[p.currency] >= p.amount,
        onClick: tap(() => pick(it)),
      });
    }
    btn.setPosition(0, by);
    c.add([g, img, name, info, zone, btn]);
    clip(zone);
    clip(btn);
    list.add(c);
    cells.push({ c, y: c.y });
  });
  m.open();
  m.body.add(bar);
  place();

  const drag = { y: 0, from: 0, on: false };
  const down = (p: Phaser.Input.Pointer) => {
    const { top, bottom } = box();
    moved = false;
    Object.assign(drag, { y: p.worldY, from: scroll, on: host.modal === m && p.worldY >= top && p.worldY <= bottom });
  };
  const move = (p: Phaser.Input.Pointer) => {
    if (!drag.on || !p.isDown || host.modal !== m) return;
    if (Math.abs(p.worldY - drag.y) > 12) moved = true;
    if (moved) scroll = Phaser.Math.Clamp(drag.from + (p.worldY - drag.y) / m.body.scaleX, minY, 0);
  };
  const wheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => void (host.modal === m && (scroll = Phaser.Math.Clamp(scroll - dy, minY, 0)));
  scene.input.on('pointerdown', down).on('pointermove', move).on('wheel', wheel);
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, place);
  m.root.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.input?.off('pointerdown', down).off('pointermove', move).off('wheel', wheel);
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, place);
    list.destroy();
    maskG.destroy();
  });
  // Товары стора ещё не пришли — премиум появится, как только придут.
  if (storeStatus() === 'loading') void loadProducts().then((l) => l.length && host.modal === m && !m.isClosed && reopen(tab, scroll));
  return m;
}

/** Меню поставленного украшения: переставить, развернуть (видно сразу — и здесь, и на карте), заменить, убрать на склад. */
export function showDecorMenu(host: WorkshopHost, slot: number): Modal | null {
  const id = decorAt(workshopNow().w.decor, host.district, slot);
  if (!id) return null;
  const m = track(host, new Modal(host, { w: 860 }));
  m.title(decorName(id), TYPE.title * 0.8);
  const flipped = () => decorFlipped(workshopNow().w.decor, host.district, slot);
  const sample = () => decorSprite(host, id, 420, 240, true, flipped()).setPosition(0, 120);
  const pic = host.add.container(0, 0, [sample()]);
  m.add(pic, 240, 50);
  m.text(t('decor_menu_text'), TYPE.caption, C.textDim, 3);
  const btn = (label: string, primary: boolean, onClick: () => void, w = 560) => new Button(host, 0, 0, { w, h: 110, label, primary, fontSize: 42, onClick });
  const turn = () => {
    if (!turnDecor(host.district, slot)) return;
    sfx.tap();
    host.refresh();
    // Разворот: картинка сжимается в линию и раскрывается уже другой стороной.
    host.tweens.killTweensOf(pic);
    host.tweens.add({
      targets: pic,
      scaleX: 0,
      duration: 110,
      ease: 'Sine.in',
      onComplete: () => {
        pic.removeAll(true).add(sample());
        host.tweens.add({ targets: pic, scaleX: 1, duration: 150, ease: 'Back.out' });
      },
    });
  };
  m.buttons([btn(t('decor_move'), true, () => (m.close(), host.startPlacing(id, slot)), 350), btn(t('decor_turn'), false, turn, 350)], 24);
  m.buttons([btn(t('decor_replace'), false, () => (m.close(), showDecorCatalog(host, { slot, tab: 'all' })))]);
  m.buttons([
    btn(t('decor_store'), false, () => {
      removeDecor(host.district, slot);
      sfx.drop();
      m.close(true);
      host.refresh();
    }),
  ]);
  return m.open();
}

/** Окно премиум-украшения: крупно и в движении, что это и цена из стора. onDone — после покупки. */
export function showPremiumDecor(scene: Phaser.Scene, id: string, onDone?: () => void): Modal {
  const it = decorItem(id)!;
  logStoreView(`decor_${id}`);
  const m = new Modal(scene, { w: 900, depth: 120 });
  m.title(decorName(id), TYPE.title * 0.85, '#ffd36b');
  const hero = scene.add.container(0, 0);
  hero.add(scene.add.image(0, 0, 'glow').setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35).setDisplaySize(620, 420));
  hero.add(decorSprite(scene, id, 560, 300).setPosition(0, 160));
  m.add(hero, 360, 20);
  m.text(tk(`decor.${id}.text`), TYPE.body, C.text, 3, true);
  m.text(t('decor_premium_note'), TYPE.caption, C.textDim, 3);
  const owned = premiumDecorOwned().includes(id);
  if (owned) m.buttons([new Button(scene, 0, 0, { w: 520, h: 130, label: t('decor_put_now'), primary: true, fontSize: 44, onClick: () => (m.close(true), placeNow(scene, id)) })]);
  else m.buttons([priceButton(scene, it.product!, { w: 460, h: 130, fontSize: 46, onClick: () => void purchase(scene, it.product!, () => (m.close(true), onDone?.()), () => (m.close(true), placeNow(scene, id))) })]);
  if (!storeSupported()) m.text(t('store_app_only'), TYPE.caption, C.textDim, 2);
  return m.open();
}

/** «Поставить сейчас»: в мастерской — сразу подсветка мест, из магазина — переход в мастерскую с ней же. */
export function placeNow(scene: Phaser.Scene, id: string) {
  const host = scene as Partial<WorkshopHost>;
  if (host.startPlacing) {
    host.modal?.close(true);
    host.startPlacing(id);
  } else scene.scene.start('Workshop', { place: id });
}

/** Витрина «Украшения» магазина: только премиум, две карточки в ряд. Возвращает прямоугольники карточек. */
export function drawDecorShop(scene: Phaser.Scene, area: { top: number; bottom: number }, refresh: () => void): Phaser.Geom.Rectangle[] {
  const items = shopDecor();
  logStoreView('shop_decor');
  const L = 60;
  const gap = 22;
  const cw = (W - 2 * L - gap) / 2;
  const note = uiText(scene, W / 2, area.top + 28, t(storeSupported() ? 'shop_decor_text' : 'store_app_only'), { w: W - 2 * L, lines: 2, size: TYPE.caption, color: storeSupported() ? C.textDim : '#ffd36b', bold: false });
  const top = area.top + 28 + note.height / 2 + 18;
  const rows = Math.max(3, Math.ceil(items.length / 2));
  const ch = Math.min(440, (area.bottom - top - gap * (rows - 1)) / rows);
  return items.map((it, i) => {
    const x = L + cw / 2 + (i % 2) * (cw + gap);
    const y = top + ch / 2 + Math.floor(i / 2) * (ch + gap);
    shopCard(scene, x, y, cw, ch, GOLD);
    // Снизу вверх: кнопка цены, название, всё остальное — образец.
    const owned = premiumDecorOwned().includes(it.id);
    const by = y + ch / 2 - 74;
    const ny = by - 92;
    const ph = ny - 46 - (y - ch / 2 + 34);
    decorSprite(scene, it.id, cw - 100, ph).setPosition(x, ny - 46);
    uiText(scene, x, ny, decorName(it.id), { w: cw - 60, h: 92, lines: 2, size: SMALL, minScale: 1 });
    const zone = scene.add.zone(x, y, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => (sfx.tap(), showPremiumDecor(scene, it.id, refresh)));
    const o = { w: cw - 90, h: 84, fontSize: 36 };
    const btn = owned
      ? new Button(scene, 0, 0, { ...o, label: t('decor_put'), onClick: () => placeNow(scene, it.id) })
      : priceButton(scene, it.product!, { ...o, onClick: () => void purchase(scene, it.product!, refresh, () => placeNow(scene, it.id)) });
    btn.setPosition(x, by);
    return new Phaser.Geom.Rectangle(x - cw / 2, y - ch / 2, cw, ch);
  });
}
