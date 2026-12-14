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

/** Заклёпка с бликом. */
export function steelRivet(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r = 6.5) {
  g.fillStyle(0x23272a, 0.7);
  g.fillCircle(cx + 1.5, cy + 2, r + 0.5);
  g.fillStyle(0xd9dee2, 1);
  g.fillCircle(cx, cy, r);
  g.fillStyle(0xffffff, 0.7);
  g.fillCircle(cx - r * 0.3, cy - r * 0.3, r * 0.34);
}

/**
 * Стальная плашка-полоса (кошелёк, репутация, цель района) с левым верхним углом (x, y): yellow — жёлтая сталь
 * (доступное действие, как основная кнопка), inset — утопленная тёмная сталь (счётчики), иначе — выпуклая тёмная.
 */
export function drawSteelPill(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, kind: 'yellow' | 'dark' | 'inset' = 'dark') {
  const r = Math.min(h / 2, 22);
  if (kind === 'inset') {
    g.fillStyle(0x8b949c, 1);
    g.fillRoundedRect(x - 4, y - 4, w + 8, h + 8, r + 4);
    g.fillStyle(0x3c4247, 1);
    g.fillRoundedRect(x - 1, y - 1, w + 2, h + 2, r + 1);
    g.fillStyle(0x15181a, 0.94);
    g.fillRoundedRect(x, y, w, h, r);
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(x + 4, y + 3, w - 8, 6, 3);
    return;
  }
  const [face, edge, hi] = kind === 'yellow' ? [0xf2c11d, 0x9a7406, 0xfff0a0] : [0x4f585f, 0x23282c, 0xa9b2b9];
  g.fillStyle(0x000000, 0.35);
  g.fillRoundedRect(x + 3, y + 10, w, h, r);
  g.fillStyle(0x23272a, 1);
  g.fillRoundedRect(x - 4, y - 4, w + 8, h + 8, r + 3);
  g.fillStyle(edge, 1);
  g.fillRoundedRect(x, y + 5, w, h - 5, r);
  g.fillStyle(face, 1);
  g.fillRoundedRect(x, y, w, h - 8, r);
  g.fillStyle(hi, 0.35);
  g.fillRoundedRect(x + 12, y + 5, w - 24, Math.max(4, h * 0.14), 3);
  if (w > 120) for (const cx of [x + 16, x + w - 16]) steelRivet(g, cx, y + h / 2 - 3, 5);
}

/** Стальная рама вокруг картинки (двор мастерской): толстый уголок с бликом, заклёпки по периметру. */
export function drawSteelFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, t = 18) {
  g.fillStyle(0x000000, 0.4);
  g.fillRoundedRect(x - t + 6, y - t + 14, w + 2 * t, h + 2 * t, 26);
  g.lineStyle(t, 0x23272a, 1);
  g.strokeRoundedRect(x - t / 2, y - t / 2, w + t, h + t, 20);
  g.lineStyle(t - 6, 0x6f7880, 1);
  g.strokeRoundedRect(x - t / 2, y - t / 2, w + t, h + t, 20);
  g.lineStyle(3, 0xc9d0d6, 0.45);
  g.strokeRoundedRect(x - t + 4, y - t + 4, w + 2 * t - 8, h + 2 * t - 8, 22);
  g.lineStyle(3, 0x15181a, 0.9);
  g.strokeRoundedRect(x - 1, y - 1, w + 2, h + 2, 12);
  const nx = Math.max(1, Math.round(w / 180));
  const ny = Math.max(1, Math.round(h / 180));
  for (let i = 0; i <= nx; i++) {
    const cx = x + (w * i) / nx;
    steelRivet(g, cx, y - t / 2, 5);
    steelRivet(g, cx, y + h + t / 2, 5);
  }
  for (let i = 1; i < ny; i++) {
    const cy = y + (h * i) / ny;
    steelRivet(g, x - t / 2, cy, 5);
    steelRivet(g, x + w + t / 2, cy, 5);
  }
}

/** Нижняя панель вкладок сталью: от линии top до низа экрана, по верхней кромке — уголок с заклёпками. */
export function drawSteelBar(g: Phaser.GameObjects.Graphics, left: number, top: number, w: number, h: number) {
  g.fillStyle(0x000000, 0.45);
  g.fillRect(left, top - 14, w, 14);
  g.fillStyle(0x2b3034, 1);
  g.fillRect(left, top, w, h);
  // Вертикальная шлифовка листа.
  for (let i = 0, x = left; x < left + w; i++, x += 9) {
    g.fillStyle(0xffffff, ((i * 7) % 5) * 0.006);
    g.fillRect(x, top + 22, 4, h);
  }
  g.fillStyle(0x6f7880, 1);
  g.fillRect(left, top, w, 22);
  g.fillStyle(0xc9d0d6, 0.5);
  g.fillRect(left, top + 2, w, 4);
  g.fillStyle(0x15181a, 1);
  g.fillRect(left, top + 22, w, 3);
}
