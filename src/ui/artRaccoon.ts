// Енот картинками (этап 10Б.4): поза на трассе и в окнах, голова в облачках. Где картинки нет — енот в коде.

import Phaser from 'phaser';
import { ART, artKey, hasArt, type RaccoonPose } from './art';
import { myAvatar } from './raccoon';

/**
 * Рисованный енот в позе — только у енота по умолчанию (синий комбинезон, как на картинках): у остальных аватаров
 * свой цвет комбинезона, они остаются в графике в коде. null — рисовать прежнего енота.
 */
export function raccoonArt(scene: Phaser.Scene, pose: RaccoonPose, mascot = false): string | null {
  const name = ART.raccoon(pose);
  // mascot — енот-механик мастерской (окно победы, «Почти!», праздник постройки): рисованный у любого аватара.
  // Без этого у игрока с другим аватаром (сборка 65 на iPhone) в окне победы енота не было вовсе.
  return (mascot || myAvatar().id === 0) && hasArt(scene, name) ? artKey(name) : null;
}

/** Размер текстуры «голова и плечи» в круге (как `raccoon_face_<id>`). */
export const BUST_TEX = 256;

/**
 * Голова и плечи енота из картинки позы в круге — для облачков и плашек, где раньше была голова в коде.
 * Голову ищем по непрозрачным пикселям: верх фигуры и середина верхней трети.
 */
export function raccoonBust(scene: Phaser.Scene, pose: RaccoonPose): string | null {
  const src = raccoonArt(scene, pose);
  if (!src) return null;
  const key = `raccoon-bust-${pose}`;
  if (scene.textures.exists(key)) return key;
  const img = scene.textures.get(src).getSourceImage() as HTMLImageElement;
  const w = img.width;
  const h = img.height;
  const probe = document.createElement('canvas');
  probe.width = w;
  probe.height = h;
  const pc = probe.getContext('2d', { willReadFrequently: true })!;
  pc.drawImage(img, 0, 0);
  const data = pc.getImageData(0, 0, w, h).data;
  const solid = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 200;
  let top = 0;
  while (top < h && !Array.from({ length: w }, (_, x) => x).some((x) => solid(x, top))) top++;
  // Квадрат головы — около 45 % высоты фигуры; середина — по непрозрачным пикселям верхней части.
  const side = Math.round((h - top) * 0.45);
  let sx = 0;
  let n = 0;
  for (let y = top; y < top + side * 0.55; y += 2)
    for (let x = 0; x < w; x += 2)
      if (solid(x, y)) {
        sx += x;
        n++;
      }
  const cx = n ? sx / n : w / 2;
  const tex = scene.textures.createCanvas(key, BUST_TEX, BUST_TEX)!;
  const ctx = tex.getContext();
  const R = BUST_TEX / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(R, R, R - 4, 0, Math.PI * 2);
  ctx.fillStyle = '#f3e3c3';
  ctx.fill();
  ctx.clip();
  const k = (BUST_TEX * 0.96) / side;
  ctx.drawImage(img, R - cx * k, 10 - top * k, w * k, h * k);
  ctx.restore();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#8a5a2b';
  ctx.beginPath();
  ctx.arc(R, R, R - 4, 0, Math.PI * 2);
  ctx.stroke();
  tex.refresh();
  return key;
}
