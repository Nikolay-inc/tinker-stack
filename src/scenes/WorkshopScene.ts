// Вкладка «Мастерская» — пока заглушка в гаражном стиле (вывеска «скоро»).

import Phaser from 'phaser';
import { t } from '../i18n';

import { addComingSoon, addHeader, addTabBackground, addTabBar, type Tab } from '../ui/meta';
import { W } from '../ui/theme';
import { showTour } from '../ui/tour';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { goTab } from './MenuScene';

export class WorkshopScene extends Phaser.Scene {
  constructor() {
    super('Workshop');
  }

  create() {
    const b = stretchLayout(this);
    const { topY, rowY } = edgeRows(b);
    this.cameras.main.fadeIn(200, 34, 21, 13);
    const go = (k: Tab) => goTab(this, k);
    addHeader(this, topY, go);
    const sign = addComingSoon(this, (topY + rowY) / 2, 'Workshop', t('workshop_soon_title'), t('workshop_soon_text'));
    addTabBar(this, 'Workshop', rowY + 40, go);
    addTabBackground(this, topY, rowY, [sign]);
    // Первый вход — рука показывает, что здесь будет.
    showTour(this, 'tour_workshop', [{ x: W / 2, y: (topY + rowY) / 2, text: t('tour_workshop') }]);
  }
}
