// Клиенты мастерской (этап 9.4): портреты в круге, всё на canvas. Дед с седаном (кепка-восьмиклинка, очки, седые усы),
// курьер (кепка козырьком назад, сумка через плечо), гонщица (шлем с поднятым визором, хвост), фермер (соломенная шляпа,
// комбинезон, румянец), сторож свалки (ушанка, ватник, фонарик). Текстуры client_<id> (CLIENT_TEX) — createClientTextures.
// С 10В.0 — портреты картинками customers/<id> (в круглой рамке, шляпа выходит за круг), где они загружены.

import Phaser from 'phaser';
import type { ClientId } from '../core/orders';
import { CLIENTS } from '../core/orders';
import { shade, type Ctx } from './paint';
import { ART, artKey, hasArt } from './art';

export const CLIENT_TEX = 160;
export const clientKey = (id: ClientId) => `client_${id}`;

interface Look {
  bg: string;
  skin: string;
  hair: string;
  shirt: string;
}
const LOOK: Record<ClientId, Look> = {
  grandpa: { bg: '#d9c7a3', skin: '#f0c9a4', hair: '#e8e8e8', shirt: '#6b5444' },
  courier: { bg: '#a9d0c8', skin: '#a8714a', hair: '#2b1d14', shirt: '#f08a24' },
  racer: { bg: '#e8b9b0', skin: '#f3cfb3', hair: '#7a3b1e', shirt: '#f2f2f2' },
  farmer: { bg: '#cfe0a6', skin: '#e9b48e', hair: '#9a6a35', shirt: '#4f7a3a' },
  watchman: { bg: '#b9bfd0', skin: '#e0b08c', hair: '#8a8a8a', shirt: '#3d4a3a' },
};

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Лицо: глаза, брови, нос, рот (общие для всех, по-разному одетых). */
function face(ctx: Ctx, l: Look, smile = 1) {
  ellipse(ctx, 80, 84, 34, 40, l.skin);
  ellipse(ctx, 47, 88, 7, 10, shade(l.skin, -0.08));
  ellipse(ctx, 113, 88, 7, 10, shade(l.skin, -0.08));
  ellipse(ctx, 67, 82, 4.5, 5.5, '#2a1a10');
  ellipse(ctx, 93, 82, 4.5, 5.5, '#2a1a10');
  ellipse(ctx, 68.5, 80.5, 1.5, 1.5, '#ffffff');
  ellipse(ctx, 94.5, 80.5, 1.5, 1.5, '#ffffff');
  ellipse(ctx, 80, 94, 6, 5, shade(l.skin, -0.15));
  ctx.strokeStyle = '#6b2f22';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(80, 102, 9, 0.2 * Math.PI, 0.8 * Math.PI * smile);
  ctx.stroke();
}

function brows(ctx: Ctx, color: string, y = 72) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(60, y);
  ctx.lineTo(73, y - 2);
  ctx.moveTo(87, y - 2);
  ctx.lineTo(100, y);
  ctx.stroke();
}

function shoulders(ctx: Ctx, color: string) {
  ellipse(ctx, 80, 170, 64, 46, color);
  ellipse(ctx, 80, 128, 16, 10, color);
}

export function drawClient(ctx: Ctx, size: number, id: ClientId) {
  const l = LOOK[id];
  const k = size / CLIENT_TEX;
  ctx.save();
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.arc(80, 80, 79, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = l.bg;
  ctx.fillRect(0, 0, 160, 160);
  ctx.fillStyle = shade(l.bg, 0.15);
  ctx.beginPath();
  ctx.arc(80, 70, 60, 0, Math.PI * 2);
  ctx.fill();
  shoulders(ctx, l.shirt);
  if (id === 'grandpa') {
    // Седые виски, кепка-восьмиклинка, очки, усы; воротник рубашки.
    ellipse(ctx, 48, 80, 9, 16, l.hair);
    ellipse(ctx, 112, 80, 9, 16, l.hair);
    face(ctx, l);
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath();
    ctx.moveTo(62, 124);
    ctx.lineTo(80, 140);
    ctx.lineTo(98, 124);
    ctx.fill();
    ellipse(ctx, 80, 56, 40, 18, '#7a6a55');
    ellipse(ctx, 92, 62, 34, 9, shade('#7a6a55', -0.2));
    ellipse(ctx, 80, 48, 4, 3, shade('#7a6a55', -0.3));
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(67, 82, 9, 0, Math.PI * 2);
    ctx.arc(93, 82, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(76, 82);
    ctx.lineTo(84, 82);
    ctx.stroke();
    ellipse(ctx, 72, 99, 10, 5, l.hair);
    ellipse(ctx, 88, 99, 10, 5, l.hair);
  } else if (id === 'courier') {
    // Кепка козырьком назад, ремень сумки через плечо.
    face(ctx, l);
    brows(ctx, l.hair);
    ellipse(ctx, 80, 58, 36, 18, '#2f6fb3');
    ellipse(ctx, 44, 60, 14, 6, shade('#2f6fb3', -0.25));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(74, 46, 12, 6);
    ctx.strokeStyle = '#5a3a20';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(44, 128);
    ctx.lineTo(118, 168);
    ctx.stroke();
  } else if (id === 'racer') {
    // Хвост волос, шлем с поднятым визором и полосой.
    ellipse(ctx, 120, 104, 12, 26, l.hair);
    ellipse(ctx, 80, 74, 46, 46, '#d6332b');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(76, 28, 8, 40);
    ellipse(ctx, 80, 92, 34, 32, l.skin);
    face(ctx, l);
    ellipse(ctx, 80, 52, 34, 9, '#30343a');
    ellipse(ctx, 70, 50, 10, 3, 'rgba(255,255,255,0.5)');
    brows(ctx, l.hair, 74);
  } else if (id === 'farmer') {
    // Соломенная шляпа, румянец, лямки комбинезона.
    face(ctx, l);
    ellipse(ctx, 62, 94, 7, 4, 'rgba(230,90,80,0.45)');
    ellipse(ctx, 98, 94, 7, 4, 'rgba(230,90,80,0.45)');
    brows(ctx, l.hair);
    ellipse(ctx, 80, 56, 62, 12, '#e3c26a');
    ellipse(ctx, 80, 44, 32, 18, '#e8cb78');
    ctx.fillStyle = '#b5482e';
    ctx.fillRect(48, 50, 64, 6);
    ctx.fillStyle = '#d9d0b8';
    ctx.fillRect(52, 128, 56, 40);
    ctx.fillStyle = l.shirt;
    ctx.fillRect(56, 128, 10, 40);
    ctx.fillRect(94, 128, 10, 40);
    ellipse(ctx, 61, 140, 4, 4, '#d9a441');
    ellipse(ctx, 99, 140, 4, 4, '#d9a441');
  } else {
    // Сторож: ушанка, седые усы, ватник со строчкой, фонарик на груди.
    face(ctx, l, 0.85);
    brows(ctx, l.hair);
    ellipse(ctx, 72, 100, 11, 5, l.hair);
    ellipse(ctx, 88, 100, 11, 5, l.hair);
    ellipse(ctx, 80, 52, 40, 22, '#5a4632');
    ellipse(ctx, 80, 62, 42, 9, '#c9b593');
    ellipse(ctx, 44, 86, 10, 20, '#c9b593');
    ellipse(ctx, 116, 86, 10, 20, '#c9b593');
    ctx.strokeStyle = shade(l.shirt, -0.25);
    ctx.lineWidth = 2;
    for (let y = 136; y < 170; y += 10) {
      ctx.beginPath();
      ctx.moveTo(24, y);
      ctx.lineTo(136, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#c9cdd2';
    ctx.fillRect(98, 132, 16, 22);
    ellipse(ctx, 106, 132, 9, 4, '#fff6c0');
  }
  ctx.restore();
}

/** Холст портрета вдвое плотнее размера на экране: картинка не мылится на телефоне. */
const ART_RES = 2;

export function createClientTextures(scene: Phaser.Scene) {
  for (const id of CLIENTS) {
    const key = clientKey(id);
    if (scene.textures.exists(key)) continue;
    const name = ART.customer(id);
    if (hasArt(scene, name)) {
      // Картинка вписана в квадрат по высоте, по центру; масштаб текстуры — setScale(… / CLIENT_TEX) у вызова.
      const pic = scene.textures.get(artKey(name)).getSourceImage() as HTMLImageElement;
      const size = CLIENT_TEX * ART_RES;
      const t = scene.textures.createCanvas(key, size, size)!;
      const k = Math.min(size / pic.width, size / pic.height);
      t.getContext().drawImage(pic, (size - pic.width * k) / 2, (size - pic.height * k) / 2, pic.width * k, pic.height * k);
      t.refresh();
      continue;
    }
    const t = scene.textures.createCanvas(key, CLIENT_TEX, CLIENT_TEX)!;
    drawClient(t.getContext(), CLIENT_TEX, id);
    t.refresh();
  }
}
