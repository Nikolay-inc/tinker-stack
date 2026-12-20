// Значки валют (монета, болт) и текст со значками вместо слов — общие для шапки, окон и подсказок.
// Валюты в интерфейсе — только значками ({coin}, {bolt}, {star} в строках i18n).

import Phaser from 'phaser';
import { ART, artKey, hasArt } from './art';
import { drawStar } from './draw';
import { C, FONT } from './theme';

type G = Phaser.GameObjects.Graphics;

/** Монета: золотой кружок с ободком, зубчиками по краю и бликом. */
export function drawCoin(g: G, x: number, y: number, r: number) {
  g.fillStyle(0x000000, 0.25);
  g.fillCircle(x, y + r * 0.12, r);
  g.fillStyle(0xc98f16, 1);
  g.fillCircle(x, y, r);
  g.fillStyle(0xffd45a, 1);
  g.fillCircle(x, y - r * 0.04, r * 0.8);
  g.lineStyle(r * 0.12, 0xc98f16, 1);
  g.strokeCircle(x, y - r * 0.04, r * 0.52);
  g.fillStyle(0xffffff, 0.6);
  g.fillEllipse(x - r * 0.3, y - r * 0.38, r * 0.4, r * 0.22);
}

/** Болт: стальная шестигранная головка с крестовым шлицем и бликом. */
export function drawBolt(g: G, x: number, y: number, r: number) {
  const hex = (rr: number, dy = 0) =>
    Array.from({ length: 6 }, (_, i) => new Phaser.Math.Vector2(x + Math.cos((i * Math.PI) / 3) * rr, y + dy + Math.sin((i * Math.PI) / 3) * rr));
  g.fillStyle(0x000000, 0.25);
  g.fillPoints(hex(r, r * 0.12), true);
  g.fillStyle(0x6f767d, 1);
  g.fillPoints(hex(r), true);
  g.fillStyle(0xc9ced3, 1);
  g.fillPoints(hex(r * 0.8, -r * 0.04), true);
  g.fillStyle(0xe9ecef, 1);
  g.fillCircle(x, y - r * 0.04, r * 0.5);
  g.lineStyle(r * 0.16, 0x5a6066, 1);
  g.lineBetween(x - r * 0.3, y - r * 0.04, x + r * 0.3, y - r * 0.04);
  g.lineBetween(x, y - r * 0.34, x, y + r * 0.26);
  g.fillStyle(0xffffff, 0.55);
  g.fillEllipse(x - r * 0.32, y - r * 0.4, r * 0.36, r * 0.2);
}

// Значки картинками (этап 10Б.4): ui/coin, ui/bolt, ui/star, ui/star_empty; без картинок — графика в коде.
export type IconKind = 'coin' | 'bolt' | 'star' | 'starEmpty';

const ICON_ART: Record<IconKind, string> = { coin: ART.ui.coin, bolt: ART.ui.bolt, star: ART.ui.star, starEmpty: ART.ui.starEmpty };
/** Во сколько радиусов высота картинки: монета и болт в коде — круг радиуса r, звезда — чуть крупнее. */
const ICON_H: Record<IconKind, number> = { coin: 2.3, bolt: 2.3, star: 2.4, starEmpty: 2.4 };

/** Значок с центром (x, y) и «радиусом» r — картинка или графика в коде того же размера. */
export function iconObj(scene: Phaser.Scene, kind: IconKind, x: number, y: number, r: number): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
  const name = ICON_ART[kind];
  if (hasArt(scene, name)) {
    const img = scene.add.image(x, y, artKey(name));
    return img.setScale((r * ICON_H[kind]) / img.height);
  }
  const g = scene.add.graphics().setPosition(x, y);
  if (kind === 'coin') drawCoin(g, 0, 0, r);
  else if (kind === 'bolt') drawBolt(g, 0, 0, r);
  else drawStar(g, 0, 0, r * 1.05, kind === 'star' ? C.star : C.starEmpty);
  return g;
}

const TOKEN = /(\{coin\}|\{bolt\}|\{star\})/;

/**
 * Текст со значками вместо слов (перенесено из Glowtrail): {coin} — монета, {bolt} — болт, {star} — звезда.
 * Валюты в интерфейсе — только значками. Перенос по словам до maxLines строк, затем уменьшение целиком
 * под maxWidth. Контейнер с центром в (x, y).
 */
export function richText(scene: Phaser.Scene, x: number, y: number, str: string, size: number, color: string = C.text, bold = true, maxWidth = 0, maxLines = 1) {
  const c = scene.add.container(x, y);
  const r = size * 0.42;
  // glue — значок не уходит на новую строку отдельно от слова перед ним.
  const items: { obj: Phaser.GameObjects.Text | Phaser.GameObjects.Container; w: number; space: boolean; glue?: boolean }[] = [];
  for (const part of str.split(TOKEN).filter(Boolean)) {
    if (TOKEN.test(part)) {
      // Значок — в своём контейнере: его левый край там, куда встаёт слово.
      // Ширина — видимая ширина значка (болт узкий в квадратной рамке): иначе «Где взять 🔩 :» с дырой до двоеточия.
      const io = iconObj(scene, part === '{star}' ? 'star' : part === '{coin}' ? 'coin' : 'bolt', 0, 0, r);
      const vw = 'displayWidth' in io && io.displayWidth > 0 ? Math.min(io.displayWidth, r * 2.2) : r * 2;
      io.setX(vw / 2 + size * 0.06);
      const g = scene.add.container(0, 0, [io]);
      items.push({ obj: g, w: vw + size * 0.12, space: false, glue: true });
      continue;
    }
    for (const w of maxLines > 1 ? part.split(/( +)/).filter(Boolean) : [part]) {
      const tx = scene.add.text(0, 0, w, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' }).setOrigin(0, 0.5);
      items.push({ obj: tx, w: tx.width, space: /^ +$/.test(w) });
    }
  }
  const lines: (typeof items)[] = [[]];
  let lw = 0;
  for (const it of items) {
    if (maxWidth && maxLines > 1 && lw + it.w > maxWidth && lines[lines.length - 1].length && !it.space && !it.glue && lines.length < maxLines) {
      lines.push([]);
      lw = 0;
    }
    if (it.space && !lines[lines.length - 1].length) {
      it.obj.destroy();
      continue;
    }
    lines[lines.length - 1].push(it);
    lw += it.w;
  }
  const lh = size * 1.25;
  let widest = 0;
  lines.forEach((line, li) => {
    const w = line.reduce((n, it) => n + it.w, 0);
    widest = Math.max(widest, w);
    let lx = -w / 2;
    const ly = (li - (lines.length - 1) / 2) * lh;
    for (const it of line) {
      it.obj.setPosition(lx, ly);
      c.add(it.obj);
      lx += it.w;
    }
  });
  const k = maxWidth && widest > maxWidth ? maxWidth / widest : 1;
  c.setScale(k);
  c.setSize(widest * k, lines.length * lh * k);
  return c;
}
