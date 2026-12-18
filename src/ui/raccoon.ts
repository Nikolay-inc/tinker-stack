// Талисман — енот-механик в комбинезоне (этап 9.1), всё на canvas. Цвет комбинезона и кепки — аватар игрока
// (src/core/avatars.ts). Целиком (кадр RACCOON_W × RACCOON_H) — на трассе у текущего уровня; голова в кружке —
// значок профиля и лицо в облачках подсказок и знакомства с экранами.

import Phaser from 'phaser';
import { avatarById, AVATARS, type Avatar } from '../core/avatars';
import { SaveService } from '../save/SaveService';
import { roundRect, shade, steel, type Ctx } from './paint';
import { steelWindows } from './steelPlate';
import { ART, artKey, hasArt } from './art';

export const RACCOON_W = 200;
export const RACCOON_H = 260;
/** Текстуры рисуются вдвое крупнее. */
const RES = 2;
export const FACE_TEX = 160;
export const raccoonKey = (id: number) => `raccoon_${id}`;
export const faceKey = (id: number) => `raccoon_face_${id}`;

const FUR = '#8e8a86';
const FUR_LIGHT = '#d9d4cc';
const MASK = '#2a2624';

/** Голова: уши, мех, светлые щёки, чёрная маска, глаза, нос, улыбка и кепка. Центр (cx, cy), радиус r. */
export function drawRaccoonHead(ctx: Ctx, cx: number, cy: number, r: number, a: Avatar, cap = true) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(r / 52, r / 52);
  ctx.lineJoin = 'round';
  // Уши.
  for (const s of [-1, 1]) {
    ctx.fillStyle = FUR;
    ctx.beginPath();
    ctx.moveTo(s * 22, -38);
    ctx.lineTo(s * 46, -64);
    ctx.lineTo(s * 50, -22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = MASK;
    ctx.beginPath();
    ctx.moveTo(s * 28, -36);
    ctx.lineTo(s * 44, -54);
    ctx.lineTo(s * 45, -28);
    ctx.closePath();
    ctx.fill();
  }
  // Голова — шире книзу (щёки-бакенбарды).
  ctx.fillStyle = FUR;
  ctx.beginPath();
  ctx.moveTo(0, -46);
  ctx.bezierCurveTo(40, -46, 54, -20, 56, 6);
  ctx.lineTo(62, 18);
  ctx.lineTo(48, 22);
  ctx.bezierCurveTo(40, 42, 20, 50, 0, 50);
  ctx.bezierCurveTo(-20, 50, -40, 42, -48, 22);
  ctx.lineTo(-62, 18);
  ctx.lineTo(-56, 6);
  ctx.bezierCurveTo(-54, -20, -40, -46, 0, -46);
  ctx.closePath();
  ctx.fill();
  // Светлая морда и брови.
  ctx.fillStyle = FUR_LIGHT;
  ctx.beginPath();
  ctx.ellipse(0, 26, 30, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * 20, -16, 14, 6, s * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  // Маска — «очки» вокруг глаз.
  ctx.fillStyle = MASK;
  ctx.beginPath();
  ctx.moveTo(-54, 4);
  ctx.bezierCurveTo(-46, -12, -22, -10, -8, 4);
  ctx.quadraticCurveTo(0, 8, 8, 4);
  ctx.bezierCurveTo(22, -10, 46, -12, 54, 4);
  ctx.bezierCurveTo(44, 22, 18, 20, 6, 12);
  ctx.quadraticCurveTo(0, 10, -6, 12);
  ctx.bezierCurveTo(-18, 20, -44, 22, -54, 4);
  ctx.closePath();
  ctx.fill();
  // Глаза с бликом.
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.ellipse(s * 22, 4, 9, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1210';
    ctx.beginPath();
    ctx.arc(s * 22 + 1, 6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(s * 22 + 3, 3, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Нос и улыбка.
  ctx.fillStyle = '#1a1210';
  ctx.beginPath();
  ctx.ellipse(0, 22, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a1210';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 28);
  ctx.lineTo(0, 33);
  ctx.moveTo(-12, 32);
  ctx.quadraticCurveTo(-6, 40, 0, 33);
  ctx.quadraticCurveTo(6, 40, 12, 32);
  ctx.stroke();
  if (cap) {
    // Кепка механика козырьком вбок, над козырьком — пуговица.
    ctx.fillStyle = a.cap;
    ctx.beginPath();
    ctx.moveTo(-40, -28);
    ctx.bezierCurveTo(-38, -62, 38, -62, 40, -28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade(a.cap, -0.25);
    ctx.beginPath();
    ctx.moveTo(-42, -30);
    ctx.quadraticCurveTo(-70, -28, -74, -18);
    ctx.quadraticCurveTo(-56, -20, -36, -24);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-40, -32, 80, 6);
    ctx.fillStyle = shade(a.cap, 0.3);
    ctx.beginPath();
    ctx.arc(0, -56, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Енот целиком: хвост, ботинки, комбинезон с лямками и карманом, лапа с гаечным ключом, голова. */
export function drawRaccoon(ctx: Ctx, a: Avatar) {
  ctx.lineJoin = 'round';
  // Тень на земле.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(100, 252, 62, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Полосатый хвост — за спиной, загнут вверх справа.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(130, 220);
  ctx.bezierCurveTo(196, 214, 196, 150, 176, 120);
  ctx.bezierCurveTo(168, 110, 150, 116, 154, 130);
  ctx.bezierCurveTo(166, 160, 160, 196, 124, 196);
  ctx.closePath();
  ctx.fillStyle = FUR;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = MASK;
  for (let k = 0; k < 4; k++) {
    ctx.save();
    ctx.translate(150 + k * 8, 210 - k * 26);
    ctx.rotate(-0.5 - k * 0.25);
    ctx.fillRect(-40, -6, 80, 12);
    ctx.restore();
  }
  ctx.restore();
  // Ботинки.
  ctx.fillStyle = '#3b2a20';
  for (const x of [72, 128]) {
    roundRect(ctx, x - 22, 232, 44, 18, 8);
    ctx.fill();
  }
  // Штанины и туловище комбинезона.
  const suit = a.suit;
  const g = ctx.createLinearGradient(56, 0, 144, 0);
  g.addColorStop(0, shade(suit, 0.12));
  g.addColorStop(1, shade(suit, -0.2));
  ctx.fillStyle = g;
  roundRect(ctx, 56, 124, 88, 92, 22);
  ctx.fill();
  ctx.fillRect(56, 196, 40, 40);
  ctx.fillRect(104, 196, 40, 40);
  ctx.fillStyle = shade(suit, -0.35);
  ctx.fillRect(97, 204, 6, 32);
  if (a.chrome) chromeGlints(ctx, 56, 124, 88, 112);
  // Отвороты штанин.
  ctx.fillStyle = shade(suit, -0.15);
  ctx.fillRect(54, 228, 44, 8);
  ctx.fillRect(102, 228, 44, 8);
  // Нагрудник, лямки с латунными пуговицами, карман с отвёрткой.
  ctx.fillStyle = shade(suit, 0.18);
  roundRect(ctx, 72, 132, 56, 40, 6);
  ctx.fill();
  ctx.fillStyle = shade(suit, -0.3);
  ctx.fillRect(66, 120, 10, 22);
  ctx.fillRect(124, 120, 10, 22);
  ctx.fillStyle = '#e0b84a';
  for (const x of [76, 124]) {
    ctx.beginPath();
    ctx.arc(x, 140, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = shade(suit, -0.18);
  roundRect(ctx, 86, 148, 28, 20, 4);
  ctx.fill();
  ctx.fillStyle = '#d6542f';
  ctx.fillRect(92, 138, 5, 14);
  ctx.fillStyle = steel(ctx, 92, 97);
  ctx.fillRect(93, 132, 3, 7);
  // Пятно масла — механик же.
  ctx.fillStyle = 'rgba(20,16,12,0.35)';
  ctx.beginPath();
  ctx.ellipse(124, 196, 8, 5, 0.4, 0, Math.PI * 2);
  ctx.fill();
  // Левая рука опущена, правая поднята с гаечным ключом.
  ctx.fillStyle = shade(suit, -0.1);
  roundRect(ctx, 40, 132, 20, 58, 10);
  ctx.fill();
  ctx.fillStyle = MASK;
  ctx.beginPath();
  ctx.arc(50, 192, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(146, 136);
  ctx.rotate(-0.7);
  ctx.fillStyle = shade(suit, -0.1);
  roundRect(ctx, -6, -10, 46, 20, 10);
  ctx.fill();
  ctx.restore();
  // Ключ в поднятой лапе.
  ctx.save();
  ctx.translate(178, 104);
  ctx.rotate(0.35);
  ctx.fillStyle = steel(ctx, -6, 6);
  ctx.fillRect(-5, -6, 10, 46);
  ctx.beginPath();
  ctx.arc(0, -12, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0)';
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  ctx.fillRect(-5, -28, 10, 14);
  ctx.restore();
  ctx.fillStyle = MASK;
  ctx.beginPath();
  ctx.arc(176, 112, 11, 0, Math.PI * 2);
  ctx.fill();
  // Голова.
  drawRaccoonHead(ctx, 100, 72, 50, a);
}

/** Значок: голова и плечи в комбинезоне (по нему аватары и различаются), всё внутри круга size × size. */
export function drawFace(ctx: Ctx, size: number, a: Avatar) {
  const k = size / 160;
  ctx.save();
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.arc(80, 80, 79, 0, Math.PI * 2);
  ctx.clip();
  // Плечи: комбинезон, лямки с латунными пуговицами.
  ctx.fillStyle = a.suit;
  ctx.beginPath();
  ctx.ellipse(80, 168, 66, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade(a.suit, -0.3);
  ctx.fillRect(46, 124, 12, 40);
  ctx.fillRect(102, 124, 12, 40);
  ctx.fillStyle = '#e0b84a';
  for (const x of [52, 108]) {
    ctx.beginPath();
    ctx.arc(x, 142, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (a.chrome) chromeGlints(ctx, 14, 124, 132, 40);
  drawRaccoonHead(ctx, 80, 76, 50, a);
  ctx.restore();
}

/** Блики хромированного комбинезона: косые светлые полосы внутри прямоугольника. */
function chromeGlints(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.38, 'rgba(255,255,255,0)');
  g.addColorStop(0.6, 'rgba(255,255,255,0)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.74, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Текстуры енота и его головы во всех цветах (один раз за запуск). */
export function createRaccoonTextures(scene: Phaser.Scene) {
  for (const a of AVATARS) {
    const key = raccoonKey(a.id);
    if (!scene.textures.exists(key)) {
      const t = scene.textures.createCanvas(key, RACCOON_W * RES, RACCOON_H * RES)!;
      const ctx = t.getContext();
      ctx.scale(RES, RES);
      drawRaccoon(ctx, a);
      t.refresh();
    }
    const fk = faceKey(a.id);
    if (!scene.textures.exists(fk)) {
      const t = scene.textures.createCanvas(fk, FACE_TEX, FACE_TEX)!;
      drawFace(t.getContext(), FACE_TEX, a);
      t.refresh();
    }
  }
}

/** Картинка аватара (10В.5): еноты 0…5 — avatars/avatar_1..6, остальные (Хром, одежда магазина) — в коде. */
export const avatarArt = (id: number): string | null => (id >= 0 && id < 6 ? ART.avatar(id + 1) : null);

/**
 * Металлические еноты без своей картинки (после сборки 89: «Хром» в награде дня был енотом в коде) — портрет из
 * `avatars/avatar_1`, перекрашенный внутри рамки в металл: хром — холодная сталь, золотой — золото; красное
 * (бандана) остаётся, по диагонали — блики. Цвета металла — `METAL_TONE`.
 */
const METAL_TONE: Record<number, [number, number, number, number, number, number]> = {
  6: [215, 28, 228, 26, 240, 30],
  10: [222, 33, 186, 26, 92, 14],
};
const metalKey = (id: number) => `avatar-metal-${id}`;

/** Ключ текстуры портрета енота id в рисованной графике: картинка аватара или перекрашенный металл; иначе null. */
export function avatarTexture(scene: Phaser.Scene, id: number): string | null {
  const art = avatarArt(id);
  if (art) return hasArt(scene, art) ? artKey(art) : null;
  const tone = METAL_TONE[id];
  const base = ART.avatar(1);
  if (!tone || !hasArt(scene, base)) return null;
  const key = metalKey(id);
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get(artKey(base)).getSourceImage() as HTMLImageElement;
  const w = src.width;
  const h = src.height;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return null;
  const ctx = tex.getContext();
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const R = w * 0.4;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (Math.hypot(x - w / 2, y - h / 2) >= R) continue;
      const i = (y * w + x) * 4;
      if (d[i + 3] === 0) continue;
      const r = d[i] / 255;
      const g = d[i + 1] / 255;
      const b = d[i + 2] / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      // Насыщенный красный (бандана) не трогаем.
      if (max > 0.35 && (max - min) / max > 0.45 && r === max && (g - b) / (max - min) < 0.25) continue;
      let l = Math.min(1, Math.max(0, (0.3 * r + 0.59 * g + 0.11 * b - 0.08) * 1.5));
      l = Math.min(1, l + 0.35 * Math.max(0, Math.cos(((x + y) / w) * 7)) ** 12);
      d[i] = l * tone[0] + tone[1];
      d[i + 1] = l * tone[2] + tone[3];
      d[i + 2] = l * tone[4] + tone[5];
    }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  return key;
}

/** Голова енота id размером size (в облачках и плашках): картинка аватара или текстура в коде. */
export function faceImage(scene: Phaser.Scene, x: number, y: number, size: number, id = myAvatar().id): Phaser.GameObjects.Image {
  const tex = avatarTexture(scene, id);
  if (tex) {
    const img = scene.add.image(x, y, tex);
    return img.setScale(size / Math.max(img.width, img.height));
  }
  createRaccoonTextures(scene);
  return scene.add.image(x, y, faceKey(id)).setScale((size * 1.15) / FACE_TEX);
}

/** Аватар игрока сейчас. */
export const myAvatar = () => avatarById(SaveService.load().profile.avatar);

/**
 * Значок: голова енота в кружке (профиль, облачка). r — радиус кружка; selected — латунная рамка.
 */
export function addRaccoonBadge(scene: Phaser.Scene, x: number, y: number, r: number, id = myAvatar().id, opts: { selected?: boolean; locked?: boolean } = {}) {
  createRaccoonTextures(scene);
  const c = scene.add.container(x, y);
  // Картинками (10В.5) — первые шесть енотов — аватары avatars/avatar_1..6 в своей стальной рамке; выбранный —
  // жёлтое кольцо подсветкой, закрытый — затемнён.
  const tex = avatarTexture(scene, id);
  if (tex) {
    const img = scene.add.image(0, 0, tex);
    img.setScale((r * 2.24) / Math.max(img.width, img.height));
    if (opts.selected) {
      const ring = scene.add.graphics();
      ring.lineStyle(Math.max(6, r * 0.12), 0xf2c11d, 1);
      ring.strokeCircle(0, 0, r * 1.16);
      c.add(ring);
    }
    c.add(img);
    if (opts.locked) img.setTint(0x555555).setAlpha(0.6);
    return c;
  }
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.3);
  g.fillCircle(0, r * 0.08, r);
  g.fillStyle(0xf3e3c3, 1);
  g.fillCircle(0, 0, r);
  // Ободок: в рисованной графике (10Б) — стальное кольцо (выбранный — жёлтая сталь), иначе — латунь.
  if (steelWindows()) {
    g.lineStyle(Math.max(6, r * 0.12), 0x23272a, 1);
    g.strokeCircle(0, 0, r + 2);
    g.lineStyle(Math.max(4, r * 0.08), opts.selected ? 0xf2c11d : 0x8b949c, 1);
  } else g.lineStyle(Math.max(4, r * 0.08), opts.selected ? 0xffb347 : 0x8a6a40, 1);
  g.strokeCircle(0, 0, r);
  const img = scene.add.image(0, r * 0.02, faceKey(id)).setScale((r * 1.9) / FACE_TEX);
  c.add([g, img]);
  if (opts.locked) img.setTint(0x555555).setAlpha(0.6);
  return c;
}
