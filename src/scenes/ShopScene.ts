// Вкладка «Магазин» (этап 11, по образцу ShopScene Glowtrail): три витрины — «Покупки» (11.1: стартовый набор,
// «Без рекламы», подсказки и монеты, «Восстановить покупки»; в веб-версии — те же товары с пометкой «доступно в
// приложении», стор не ответил — вывеска «скоро») и «Скины» (11.2: детали, стеллаж, лампа, машина, одежда енота) и
// «Украшения» (1.1: премиум-украшения двора мастерской).

import Phaser from 'phaser';
import type { SkinSlot } from '../core/skins';
import { t } from '../i18n';
import { loadProducts, purchasesShown, storeStatus } from '../monetization/index';
import { ART, checkLoaded, queueArt } from '../ui/art';
import { addComingSoon, addHeader, addTabBackground, addTabBar, type Tab } from '../ui/meta';
import { PREMIUM_DECOR } from '../core/decor';
import { decorArtNames, releaseDecorArt } from '../ui/decorArt';
import { drawDecorShop, shopDecor } from '../ui/decorPanels';
import { drawPurchases } from '../ui/storeUi';
import { drawSkins, SLOT_ORDER } from '../ui/skinShop';
import type { Rect } from '../ui/decorLayout';
import { Button, text } from '../ui/draw';
import { C, W } from '../ui/theme';
import { showTour } from '../ui/tour';
import { TYPE } from '../ui/typo';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { goTab } from './MenuScene';
import { sfx } from '../audio';

type ShopTab = 'purchases' | 'skins' | 'decor';
const TABS = [
  ['purchases', 'shop_tab_purchases'],
  ['skins', 'shop_tab_skins'],
  ['decor', 'shop_tab_decor'],
] as const;
/** Вкладки витрин: ширина и шаг. */
const TAB_W = 306;
const TAB_STEP = 322;

export class ShopScene extends Phaser.Scene {
  private tab: ShopTab = 'purchases';
  private slot: SkinSlot = 'pieces';
  private artQueued: ReturnType<typeof queueArt> = [];

  constructor() {
    super('Shop');
  }

  /** data.tab / data.slot — открыть сразу витрину скинов на слоте (из профиля: одежда енота). */
  init(data: { tab?: ShopTab; slot?: SkinSlot } = {}) {
    if (data.tab) this.tab = data.tab;
    if (data.slot && SLOT_ORDER.includes(data.slot)) this.slot = data.slot;
  }

  preload() {
    // Образец покраски машины — седан мечты картинкой (догружается, как в мастерской).
    this.artQueued = queueArt(this, [ART.car('sedan', true), ...decorArtNames(PREMIUM_DECOR.map((d) => d.id))]);
  }

  create() {
    checkLoaded(this, this.artQueued);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => releaseDecorArt(this));
    const b = stretchLayout(this);
    const { topY, rowY } = edgeRows(b);
    this.cameras.main.fadeIn(200, 34, 21, 13);
    const go = (k: Tab) => goTab(this, k);
    addHeader(this, topY, go);
    const title = text(this, W / 2, topY + 140, t('tab_shop'), TYPE.title * 1.1, C.text, true, { w: W - 160 });
    const refresh = () => this.scene.restart({ tab: this.tab, slot: this.slot });
    const rect = (r: Phaser.Geom.Rectangle): Rect => ({ x: r.x, y: r.y, w: r.width, h: r.height });
    const avoid: Rect[] = [rect(title.getBounds())];
    // Витрины — переключатель под заголовком.
    const tabY = topY + 238;
    const tabs = TABS.filter(([k]) => k !== 'decor' || shopDecor().length > 0);
    if (!tabs.some(([k]) => k === this.tab)) this.tab = 'purchases';
    const tabX = (k: ShopTab) => W / 2 + (tabs.findIndex(([x]) => x === k) - (tabs.length - 1) / 2) * TAB_STEP;
    tabs.forEach(([k, label]) => {
      const btn = new Button(this, tabX(k), tabY, {
        w: TAB_W,
        h: 92,
        label: t(label),
        maxW: TAB_W,
        primary: this.tab === k,
        fontSize: 34,
        onClick: () => {
          if (this.tab === k) return;
          sfx.tap();
          this.tab = k;
          refresh();
        },
      });
      btn.setName(`tab:${k}`);
      avoid.push({ x: btn.x - TAB_W / 2, y: tabY - 46, w: TAB_W, h: 92 });
    });
    const area = { top: tabY + 70, bottom: rowY - 70 };
    if (this.tab === 'skins') {
      avoid.push(
        ...drawSkins(this, area, this.slot, (s) => ((this.slot = s), refresh()), refresh).map(rect),
      );
    } else if (this.tab === 'decor' && purchasesShown()) avoid.push(...drawDecorShop(this, area, refresh).map(rect));
    else if (purchasesShown()) avoid.push(...drawPurchases(this, area, refresh).map(rect));
    else {
      avoid.push(addComingSoon(this, (area.top + area.bottom) / 2, 'Shop', t('shop_soon_title'), t('shop_soon_text')));
      // Список товаров ещё грузится — витрина появится, как только стор ответит.
      if (storeStatus() === 'loading') void loadProducts().then((list) => list.length && this.scene.isActive() && refresh());
    }
    addTabBar(this, 'Shop', rowY + 40, go);
    addTabBackground(this, topY, rowY, avoid);
    // Первый вход — енот рассказывает, что здесь продаётся; первый взгляд на скины — что это и откуда берутся.
    // Рука показывает вкладку витрины; место облачка выбирает showTour (не закрывает заголовок и карточки).
    // Скины (после сборки 89: рука была на заголовке, облачко — на слотах и карточках): рука — у правого края вкладки
    // «Скины», облачко не задевает карточки и панель вкладок (свободное место под карточками).
    if (this.tab === 'skins') showTour(this, 'tour_skins', [{ x: tabX('skins') + TAB_W / 2 - 30, y: tabY, text: t('tour_skins') }], 600, [...avoid, { x: 0, y: rowY - 20, w: W, h: 400 }]);
    else if (this.tab === 'purchases') showTour(this, 'tour_shop', [{ x: tabX('purchases'), y: tabY, text: t('tour_shop') }]);
  }
}
