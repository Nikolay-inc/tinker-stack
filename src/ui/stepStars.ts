// Звёзды ступеней (после аудита сборки 65): пройденная ступень — яркая золотая звезда с тёмной обводкой, непройденная —
// тусклая серая. На любой плашке (жёлтой и тёмной) сразу видно, сколько ступеней из трёх уже есть. Общие для бирки
// постройки на дворе, окна постройки и уровней инструментов.

import Phaser from 'phaser';
import { iconObj } from './currency';
import { drawStar } from './draw';

/** Ряд из `of` звёзд радиусом r (центр первой — x = r); w — ширина ряда. */
export function stepStars(scene: Phaser.Scene, done: number, r: number, of = 3): { c: Phaser.GameObjects.Container; w: number } {
  const c = scene.add.container(0, 0);
  const sp = r * 2.3;
  const halo = scene.add.graphics();
  c.add(halo);
  for (let k = 0; k < of; k++) {
    const x = r + k * sp;
    if (k < done) {
      // Тёмная обводка — звезда читается и на жёлтой плашке.
      drawStar(halo, x, r * 0.06, r * 1.3, 0x1a0e06, 0.9);
      c.add(iconObj(scene, 'star', x, 0, r));
    } else {
      // Тусклая серая: и на жёлтой, и на тёмной плашке видно, что ступени ещё нет.
      const s = iconObj(scene, 'starEmpty', x, 0, r * 0.92);
      if (s instanceof Phaser.GameObjects.Image) s.setTint(0x8a837c);
      s.setAlpha(0.6);
      c.add(s);
    }
  }
  return { c, w: r * 2 + sp * (of - 1) };
}
