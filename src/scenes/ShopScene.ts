// Вкладка «Магазин» (этап 11.1, по образцу ShopScene Glowtrail): витрина «Покупки» — стартовый набор, «Без рекламы»,
// подсказки и монеты, «Восстановить покупки». Цены — из стора; в веб-версии — те же товары с пометкой «доступно
// в приложении». Товаров в сторе нет (ещё не созданы) — вывеска «скоро». Скины — этап 11.2.

import Phaser from 'phaser';
import { t } from '../i18n';
import { loadProducts, purchasesShown, storeStatus } from '../monetization/index';
import { addComingSoon, addHeader, addTabBackground, addTabBar, type Tab } from '../ui/meta';
import { drawPurchases } from '../ui/storeUi';
import type { Rect } from '../ui/decorLayout';
import { text } from '../ui/draw';
import { C, W } from '../ui/theme';
import { showTour } from '../ui/tour';
import { TYPE } from '../ui/typo';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { goTab } from './MenuScene';

export class ShopScene extends Phaser.Scene {
  constructor() {
    super('Shop');
  }

  create() {
    const b = stretchLayout(this);
    const { topY, rowY } = edgeRows(b);
    this.cameras.main.fadeIn(200, 34, 21, 13);
    const go = (k: Tab) => goTab(this, k);
    addHeader(this, topY, go);
    const title = text(this, W / 2, topY + 150, t('tab_shop'), TYPE.title * 1.2, C.text, true, { w: W - 160 });
    const refresh = () => this.scene.restart();
    const rect = (r: Phaser.Geom.Rectangle): Rect => ({ x: r.x, y: r.y, w: r.width, h: r.height });
    const avoid: Rect[] = [rect(title.getBounds())];
    if (purchasesShown()) avoid.push(...drawPurchases(this, { top: topY + 230, bottom: rowY - 70 }, refresh).map(rect));
    else {
      avoid.push(addComingSoon(this, (topY + rowY) / 2, 'Shop', t('shop_soon_title'), t('shop_soon_text')));
      // Список товаров ещё грузится — витрина появится, как только стор ответит.
      if (storeStatus() === 'loading') void loadProducts().then((list) => list.length && this.scene.isActive() && refresh());
    }
    addTabBar(this, 'Shop', rowY + 40, go);
    addTabBackground(this, topY, rowY, avoid);
    // Первый вход — енот рассказывает, что здесь продаётся.
    showTour(this, 'tour_shop', [{ x: W / 2, y: topY + 360, text: t('tour_shop') }]);
  }
}
