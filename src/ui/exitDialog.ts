// «Выйти из игры?» — «Назад» на Android на трассе (src/backNav.ts, по образцу Glowtrail). Повторное «Назад»
// закрывает окно.

import type Phaser from 'phaser';
import { App } from '@capacitor/app';
import { t } from '../i18n';
import { SaveService } from '../save/SaveService';
import { Button } from './draw';
import { Modal } from './Modal';
import { C } from './theme';
import { TYPE } from './typo';

let open: Modal | null = null;

export function showExitDialog(scene: Phaser.Scene) {
  if (open && !open.isClosed) return;
  const m = new Modal(scene, { w: 820, depth: 90, onClose: () => (open = null) });
  open = m;
  m.title(t('exit_title'), TYPE.title);
  m.text(t('exit_text'), TYPE.body, C.textDim, 3);
  const stay = new Button(scene, 0, 0, { w: 300, h: 110, label: t('exit_stay'), primary: true, onClick: () => m.close() });
  const leave = new Button(scene, 0, 0, {
    w: 280,
    h: 110,
    label: t('exit_leave'),
    onClick: () => {
      m.close(true);
      void SaveService.flush()
        .catch(() => undefined)
        .then(() => App.exitApp())
        .catch(() => undefined);
    },
  });
  m.buttons([leave, stay]);
  m.open();
  return m;
}
