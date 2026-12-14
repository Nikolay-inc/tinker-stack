// Стальная плашка окна (этап 10Б.5): вместо деревянной рамки окон и вывески «скоро» — в режиме картинок.
// Тень, тёмный торец, стальная лицевая пластина с бликом сверху, тёмная вставка под текст, заклёпки по краю.

import Phaser from 'phaser';
import { artOn } from './art';

/** Окна стальные, когда игра в рисованной графике (при `?art=code` и после отката — прежнее дерево). */
export const steelWindows = () => artOn();

/** Нарисовать плашку w × h с левым верхним углом (x, y) — та же геометрия, что у деревянной рамки. */
export function drawSteelPlate(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r = 40) {
  g.fillStyle(0x000000, 0.45);
  g.fillRoundedRect(x + 8, y + 16, w, h, r);
  g.fillStyle(0x1f2326, 1);
  g.fillRoundedRect(x, y + 8, w, h, r);
  g.fillStyle(0x6f7880, 1);
  g.fillRoundedRect(x, y, w, h - 6, r);
  // Блик по верхнему краю и тень по нижнему — пластина выпуклая.
  g.fillStyle(0xc9d0d6, 0.35);
  g.fillRoundedRect(x + 14, y + 6, w - 28, 10, 5);
  g.fillStyle(0x3c4247, 0.5);
  g.fillRoundedRect(x + 14, y + h - 22, w - 28, 8, 4);
  // Вставка под текст: тёмная сталь с тонкой фаской.
  g.fillStyle(0x15181a, 1);
  g.fillRoundedRect(x + 22, y + 22, w - 44, h - 50, 26);
  g.fillStyle(0x262b2f, 1);
  g.fillRoundedRect(x + 24, y + 24, w - 48, h - 54, 26);
  // Заклёпки: по углам и вдоль длинных сторон.
  const rivet = (cx: number, cy: number) => {
    g.fillStyle(0x23272a, 0.7);
    g.fillCircle(cx + 1.5, cy + 2, 7);
    g.fillStyle(0xd9dee2, 1);
    g.fillCircle(cx, cy, 6.5);
    g.fillStyle(0xffffff, 0.7);
    g.fillCircle(cx - 2, cy - 2, 2.2);
  };
  const top = y + 12;
  const bottom = y + h - 18;
  const n = Math.max(1, Math.round((w - 24) / 160));
  for (let i = 0; i <= n; i++) {
    const cx = x + 12 + ((w - 24) * i) / n;
    rivet(cx, top);
    rivet(cx, bottom);
  }
  const m = Math.max(1, Math.round((bottom - top) / 180));
  for (let i = 1; i < m; i++) {
    const cy = top + ((bottom - top) * i) / m;
    rivet(x + 12, cy);
    rivet(x + w - 12, cy);
  }
}
