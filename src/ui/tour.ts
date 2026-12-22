// Знакомство с экраном меты при первом входе (раздел «Обучение новичка» плана): рука по очереди показывает 2–3
// элемента экрана, рядом облачко с короткой фразой; тап — следующий шаг, после последнего — закрыть.
// Ведёт енот-механик (этап 9.1): его голова — в облачке, рука показывает элемент. Показывается один раз (tipSeen/markTip).

import Phaser from 'phaser';
import { sfx } from '../audio';
import { markTip, tipSeen, type TipId } from '../tutorial';
import { Button, HAND_TIP } from './draw';
import { type Box, handPose, placeTour } from './tourPlace';
import { faceImage } from './raccoon';
import { C, W } from './theme';
import { uiText } from './UIText';
import { TYPE } from './typo';
import { pushBack } from '../backNav';
import { bubble as bubbleArt } from './uiArt';
import { popupArea } from './viewport';

export interface TourStep {
  x: number;
  y: number;
  text: string;
}

export function showTour(scene: Phaser.Scene, id: TipId, steps: TourStep[], delay = 600, avoid: Box[] = [], onDone?: () => void) {
  if (tipSeen(id) || !steps.length) return;
  scene.time.delayedCall(delay, () => {
    if (!scene.scene.isActive()) return;
    markTip(id);
    // Тексты и кнопки экрана — до появления облачка (10В.1): пузырь и рука их не закрывают.
    // avoid — то, что не текст и не кнопка, но закрывать нельзя (карточки витрины скинов, панель вкладок).
    const obstacles = [...screenBoxes(scene), ...avoid];
    // Облачко — только в безопасной зоне и ниже шапки (popupArea): на iPhone с Dynamic Island оно вставало над именем
    // в профиле и уходило под вырез (сборка 67). Рука может показывать и на шапку.
    const v = scene.cameras.main.worldView;
    const area = popupArea(scene, 6);
    const view = { x: Math.max(v.x, 0), y: area.top, w: Math.min(v.right, W) - Math.max(v.x, 0), h: area.bottom - area.top };
    const c = scene.add.container(0, 0).setDepth(80);
    const dim = scene.add.rectangle(W / 2, 960, W * 4, 6000, 0x120a05, 0.45).setInteractive();
    const bubble = scene.add.container(0, 0).setName('popup');
    const hand = scene.add.image(0, 0, 'hand').setOrigin(HAND_TIP.x, HAND_TIP.y).setScale(0.75);
    c.add([dim, bubble, hand]);
    let i = -1;
    const show = () => {
      i++;
      if (i >= steps.length) {
        offBack();
        scene.tweens.killTweensOf(hand);
        scene.tweens.add({ targets: c, alpha: 0, duration: 180, onComplete: () => c.destroy() });
        onDone?.();
        return;
      }
      const s = steps[i];
      bubble.removeAll(true);
      const label = uiText(scene, 0, 0, s.text, { w: W - 340, lines: 2, size: TYPE.body, color: '#3a1d05' });
      const FACE = 104;
      const bw = Math.min(W - 80, label.width + 90 + FACE + 20);
      const bh = Math.max(label.height + 60, FACE + 24);
      const pl = placeTour(s, { w: bw, h: bh }, obstacles, view);
      const { bx, by, above } = pl;
      const g = scene.add.graphics();
      // Картинками (10В.5) — облачко bubble, хвостик — с той стороны, где элемент; иначе бумажное в коде.
      const art = bubbleArt(scene, bx, by, bw, bh, { flipX: s.x > bx, up: !above });
      let tx: number;
      let tipY: number;
      if (art) {
        bubble.add(art.plate);
        tx = art.tip.x;
        tipY = art.tip.y;
        g.fillStyle(C.paper, 1);
      } else {
        g.fillStyle(0x000000, 0.3);
        g.fillRoundedRect(bx - bw / 2 + 6, by - bh / 2 + 10, bw, bh, 28);
        g.fillStyle(C.paper, 1);
        g.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 28);
        tx = Phaser.Math.Clamp(s.x, bx - bw / 2 + 40, bx + bw / 2 - 40);
        if (above) g.fillTriangle(tx - 24, by + bh / 2 - 2, tx + 24, by + bh / 2 - 2, tx, by + bh / 2 + 28);
        else g.fillTriangle(tx - 24, by - bh / 2 + 2, tx + 24, by - bh / 2 + 2, tx, by - bh / 2 - 28);
        tipY = above ? by + bh / 2 + 28 : by - bh / 2 - 28;
      }
      // Облачко далеко от элемента (рядом всё занято) — к нему ведёт пунктир от хвостика.
      const dist = Math.hypot(s.x - tx, s.y - tipY);
      if (dist > (art ? 120 : 220)) {
        const n = Math.floor((dist - 120) / 34);
        for (let k = 1; k <= n; k++) {
          const f = (k * 34) / dist;
          g.fillCircle(tx + (s.x - tx) * f, tipY + (s.y - tipY) * f, 7);
        }
      }
      label.setPosition(bx + (FACE + 20) / 2, by);
      const face = faceImage(scene, bx - bw / 2 + 30 + FACE / 2, by + 4, FACE);
      bubble.add([g, face, label]);
      // Рука «нажимает» на элемент.
      scene.tweens.killTweensOf(hand);
      // Рука снизу от элемента (палец вверх), а если там тексты и кнопки — сбоку или сверху.
      const hp = handPose(pl.hand, pl.shift);
      hand.setPosition(s.x + hp.dx, s.y + hp.dy).setAngle(hp.angle).setScale(0.75);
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

/** Прямоугольники видимых текстов и кнопок сцены (кнопка — целиком, без её подписи) в координатах мира. */
export function screenBoxes(scene: Phaser.Scene): Box[] {
  const out: Box[] = [];
  const walk = (list: Phaser.GameObjects.GameObject[]) => {
    for (const o of list) {
      const v = o as Phaser.GameObjects.GameObject & { visible?: boolean; alpha?: number };
      if (v.visible === false || v.alpha === 0) continue;
      if (o instanceof Button || o instanceof Phaser.GameObjects.Text) {
        const r = (o as Phaser.GameObjects.Text).getBounds();
        if (r.width > 0 && r.height > 0) out.push({ x: r.x, y: r.y, w: r.width, h: r.height });
      } else if (o instanceof Phaser.GameObjects.Container) walk(o.list);
    }
  };
  walk(scene.children.list);
  return out;
}
