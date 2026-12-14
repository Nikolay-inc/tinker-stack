// Знакомство с экраном меты при первом входе (раздел «Обучение новичка» плана): рука по очереди показывает 2–3
// элемента экрана, рядом облачко с короткой фразой; тап — следующий шаг, после последнего — закрыть.
// Ведёт енот-механик (этап 9.1): его голова — в облачке, рука показывает элемент. Показывается один раз (tipSeen/markTip).

import Phaser from 'phaser';
import { sfx } from '../audio';
import { markTip, tipSeen, type TipId } from '../tutorial';
import { HAND_TIP } from './draw';
import { FACE_TEX, faceKey, myAvatar } from './raccoon';
import { C, W } from './theme';
import { uiText } from './UIText';
import { TYPE } from './typo';
import { pushBack } from '../backNav';

export interface TourStep {
  x: number;
  y: number;
  text: string;
}

export function showTour(scene: Phaser.Scene, id: TipId, steps: TourStep[], delay = 600) {
  if (tipSeen(id) || !steps.length) return;
  scene.time.delayedCall(delay, () => {
    if (!scene.scene.isActive()) return;
    markTip(id);
    const c = scene.add.container(0, 0).setDepth(80);
    const dim = scene.add.rectangle(W / 2, 960, W * 4, 6000, 0x120a05, 0.45).setInteractive();
    const bubble = scene.add.container(0, 0);
    const hand = scene.add.image(0, 0, 'hand').setOrigin(HAND_TIP.x, HAND_TIP.y).setScale(0.75);
    c.add([dim, bubble, hand]);
    let i = -1;
    const show = () => {
      i++;
      if (i >= steps.length) {
        offBack();
        scene.tweens.killTweensOf(hand);
        scene.tweens.add({ targets: c, alpha: 0, duration: 180, onComplete: () => c.destroy() });
        return;
      }
      const s = steps[i];
      bubble.removeAll(true);
      const label = uiText(scene, 0, 0, s.text, { w: W - 340, lines: 2, size: TYPE.body, color: '#3a1d05' });
      const FACE = 104;
      const bw = Math.min(W - 80, label.width + 90 + FACE + 20);
      const bh = Math.max(label.height + 60, FACE + 24);
      // Облачко над элементом (если сверху мало места — под ним).
      const above = s.y - bh - 150 > 120;
      const by = above ? s.y - 110 - bh / 2 : s.y + 170 + bh / 2;
      const bx = Phaser.Math.Clamp(s.x, bw / 2 + 40, W - bw / 2 - 40);
      const g = scene.add.graphics();
      g.fillStyle(0x000000, 0.3);
      g.fillRoundedRect(bx - bw / 2 + 6, by - bh / 2 + 10, bw, bh, 28);
      g.fillStyle(C.paper, 1);
      g.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 28);
      const tx = Phaser.Math.Clamp(s.x, bx - bw / 2 + 40, bx + bw / 2 - 40);
      if (above) g.fillTriangle(tx - 24, by + bh / 2 - 2, tx + 24, by + bh / 2 - 2, tx, by + bh / 2 + 28);
      else g.fillTriangle(tx - 24, by - bh / 2 + 2, tx + 24, by - bh / 2 + 2, tx, by - bh / 2 - 28);
      label.setPosition(bx + (FACE + 20) / 2, by);
      const face = scene.add.image(bx - bw / 2 + 30 + FACE / 2, by + 4, faceKey(myAvatar().id)).setScale((FACE * 1.15) / FACE_TEX);
      bubble.add([g, face, label]);
      // Рука «нажимает» на элемент.
      scene.tweens.killTweensOf(hand);
      hand.setPosition(s.x + 16, s.y + 16).setScale(0.75);
      scene.tweens.add({ targets: hand, scale: 0.64, duration: 160, yoyo: true, hold: 120, repeat: -1, repeatDelay: 500 });
    };
    c.setAlpha(0);
    scene.tweens.add({ targets: c, alpha: 1, duration: 250 });
    dim.on('pointerup', () => {
      sfx.tap();
      show();
    });
    // «Назад» на Android — как тап: следующий шаг, после последнего облачко уходит.
    const offBack = pushBack(() => dim.emit('pointerup'));
    c.once(Phaser.GameObjects.Events.DESTROY, offBack);
    show();
  });
}
