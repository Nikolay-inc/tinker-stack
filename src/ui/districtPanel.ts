// Окно «Открыт новый район» (часть Г3 обновления 1.1.0): картинка двора района, что там ждёт и «Поехали» — сразу в его
// мастерскую. Показывается один раз (takeNewDistrict в src/district.ts): после победы, которая открыла район, или при
// следующем входе на трассу; дальше напоминают значок «новое» на вкладке и цель в шапке мастерской.

import Phaser from 'phaser';
import { sfx } from '../audio';
import { CAR_OF, type DistrictId } from '../core/workshopData';
import { t, tk } from '../i18n';
import { ART, artKey, hasArt, loadArt } from './art';
import { CAR_FRAMES, carStageArt } from './carFrames';
import { Button } from './draw';
import { Modal } from './Modal';
import { C } from './theme';
import { TYPE } from './typo';
import { uiText } from './UIText';
import { createCarTextures, dreamCarKey } from './workshopArt';

const PIC_H = 440;

/** Двор района в рамке и готовая машина мечты перед ним; картинки догружаются и после окна удаляются (память iPhone). */
function districtPicture(scene: Phaser.Scene, d: DistrictId, w: number, m: Modal) {
  const c = scene.add.container(0, 0);
  c.add(scene.add.graphics().fillStyle(0x3a2c20, 1).fillRoundedRect(-w / 2, -PIC_H / 2, w, PIC_H, 20));
  const frame = scene.add.graphics();
  frame.lineStyle(8, C.brass, 1).strokeRoundedRect(-w / 2, -PIC_H / 2, w, PIC_H, 20);
  const yard = ART.districtYard(d);
  const car = carStageArt(CAR_OF[d], CAR_FRAMES);
  const names = [yard, car];
  const mine = names.filter((n) => !hasArt(scene, n));
  const release = () => mine.forEach((n) => scene.textures.exists(artKey(n)) && scene.textures.remove(artKey(n)));
  const put = (o: Phaser.GameObjects.GameObject) => {
    c.addAt(o, c.getIndex(frame));
    scene.tweens.add({ targets: o, alpha: { from: 0, to: 1 }, duration: 250 });
  };
  const show = () => {
    if (!c.active) return release();
    if (hasArt(scene, yard)) {
      const im = scene.add.image(0, 0, artKey(yard));
      const k = (w - 8) / im.width;
      const h = (PIC_H - 8) / k;
      const y0 = Math.min(im.height * 0.12, im.height - h);
      put(im.setScale(k).setCrop(0, y0, im.width, h).setY((im.height / 2 - y0 - h / 2) * k));
    }
    // Нет картинок — машина в коде.
    const art = hasArt(scene, car);
    if (!art) createCarTextures(scene, d);
    const im = scene.add.image(0, 0, art ? artKey(car) : dreamCarKey(d, CAR_FRAMES));
    im.setScale(Math.min((w * 0.74) / im.width, (PIC_H - 90) / im.height)).setY(PIC_H / 2 - 36 - im.displayHeight / 2);
    put(scene.add.ellipse(0, PIC_H / 2 - 46, im.displayWidth * 0.9, 44, 0x000000, 0.4));
    put(im);
  };
  c.add(frame);
  void loadArt(scene, names).then(show);
  m.root.once('destroy', release);
  return c;
}

export function showNewDistrict(scene: Phaser.Scene, d: Exclude<DistrictId, 'garage'>, o: { onGo: () => void; onClose?: () => void }) {
  // «Поехали» тоже закрывает окно — тогда onClose (идти дальше) не нужен.
  let go = false;
  const m = new Modal(scene, { w: 920, onClose: () => !go && o.onClose?.() });
  const title = uiText(scene, 0, 0, t('district_open_title', { name: tk(`world.${d}`) }), { w: m.titleW, lines: 2, size: TYPE.title, color: '#ffd45a' });
  m.addTitle(title, title.height);
  m.add(districtPicture(scene, d, m.inner, m), PIC_H);
  const text = uiText(scene, 0, 0, tk(`district_open_${d}`), { w: m.inner, lines: 3, size: TYPE.body, color: C.text });
  m.add(text, text.height);
  m.buttons([new Button(scene, 0, 0, { w: 460, h: 136, label: t('district_go'), primary: true, onClick: () => ((go = true), m.close(true), o.onGo()) })]);
  m.open();
  sfx.win();
  return m;
}
