// Вкладка «Мастерская» — пока заглушка в гаражном стиле (вывеска «скоро»).

import Phaser from 'phaser';
import { t } from '../i18n';
import { addBackground } from '../ui/draw';
import { addComingSoon, addHeader, addTabBar, type Tab } from '../ui/meta';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { goTab } from './MenuScene';

export class WorkshopScene extends Phaser.Scene {
  constructor() {
    super('Workshop');
  }

  create() {
    const b = stretchLayout(this);
    const { topY, rowY } = edgeRows(b);
    addBackground(this);
    this.cameras.main.fadeIn(200, 34, 21, 13);
    const go = (k: Tab) => goTab(this, k);
    addHeader(this, topY, go);
    addComingSoon(this, (topY + rowY) / 2, 'Workshop', t('workshop_soon_title'), t('workshop_soon_text'));
    addTabBar(this, 'Workshop', rowY + 40, go);
  }
}
