// Вкладка «Магазин» — пока заглушка в гаражном стиле (вывеска «скоро»).

import Phaser from 'phaser';
import { t } from '../i18n';

import { addComingSoon, addHeader, addTabBackground, addTabBar, type Tab } from '../ui/meta';
import { W } from '../ui/theme';
import { showTour } from '../ui/tour';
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
    const sign = addComingSoon(this, (topY + rowY) / 2, 'Shop', t('shop_soon_title'), t('shop_soon_text'));
    addTabBar(this, 'Shop', rowY + 40, go);
    addTabBackground(this, topY, rowY, [sign]);
    // Первый вход — рука показывает, что здесь будет.
    showTour(this, 'tour_shop', [{ x: W / 2, y: (topY + rowY) / 2, text: t('tour_shop') }]);
  }
}
