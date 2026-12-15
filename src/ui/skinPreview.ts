// Образцы скинов (этап 11.2) — для витрины магазина, награды дня и окон «новый скин»: три детали в отделке, кусок
// стеллажа, лампа со светом, седан в покраске, енот в одежде. Картинками, если они есть, иначе — графикой в коде.

import Phaser from 'phaser';
import { skinById } from '../core/skins';
import { ART, artKey, hasArt } from './art';
import { drawSkinnedPiece, lampSample, rackSample } from './artLevel';
import { PIECE_TEX } from './parts';
import { addRaccoonBadge } from './raccoon';
import { LAMP_LOOK, paintCar } from './skinArt';
import { DREAM_H, DREAM_W, drawDreamCar } from './workshopArt';

/** Холст-образец (создаётся один раз на ключ). */
function canvasKey(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): string {
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, w, h)!;
  draw(t.getContext());
  t.refresh();
  return key;
}

/** Образец скина по центру (0, 0), вписан в size × size·0.7. */
export function skinIcon(scene: Phaser.Scene, id: string, size: number): Phaser.GameObjects.Container {
  const it = skinById(id);
  const c = scene.add.container(0, 0);
  if (!it) return c;
  const h = size * 0.7;
  if (it.slot === 'pieces') {
    // Гайка, шестерёнка и колесо разных цветов — видно и отделку, и что цвета узнаются.
    const set = [['r', 1], ['b', 2], ['y', 3]] as const;
    const mode = hasArt(scene, ART.piece('r', 1)) ? 'art' : 'code';
    set.forEach(([col, r], i) => {
      const key = canvasKey(scene, `skinprev-${id}-${col}${r}-${mode}`, PIECE_TEX, PIECE_TEX, (ctx) => drawSkinnedPiece(scene, ctx, col, r, id));
      const img = scene.add.image((i - 1) * size * 0.33, 0, key).setDisplaySize(size * 0.4, size * 0.4);
      c.add(img);
    });
  } else if (it.slot === 'rack') {
    const r = rackSample(scene, id, size * 0.9, h * 0.8);
    if (r) c.add(r);
    else {
      // Без картинок: доски стеллажа в коде — образец цветом краски.
      const g = scene.add.graphics();
      const color = { 'rack-steel': 0x8a929a, 'rack-red': 0xc8372b, 'rack-blue': 0x2f66c4, 'rack-chrome': 0xdfe6ee }[id] ?? 0x8a929a;
      g.fillStyle(color, 1);
      g.fillRect(-size * 0.45, -h / 2, size * 0.09, h);
      g.fillRect(size * 0.36, -h / 2, size * 0.09, h);
      g.fillRect(-size * 0.45, -h * 0.2, size * 0.9, h * 0.13);
      g.fillRect(-size * 0.45, h * 0.28, size * 0.9, h * 0.13);
      c.add(g);
    }
  } else if (it.slot === 'lamp') {
    const l = lampSample(scene, id, h);
    if (l) c.add(l);
    else {
      const light = LAMP_LOOK[id]?.light ?? 0xffc46b;
      c.add(scene.add.image(0, h * 0.3, 'glow').setTint(light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8).setDisplaySize(h * 0.7, h * 0.7));
      const img = scene.add.image(0, 0, scene.textures.exists(`lamp#${id}`) ? `lamp#${id}` : 'lamp');
      img.setScale(h / Math.max(img.width, img.height));
      c.add(img);
    }
  } else if (it.slot === 'car') {
    const art = hasArt(scene, ART.car('sedan', true));
    const key = canvasKey(scene, `skinprev-${id}-${art ? 'art' : 'code'}`, DREAM_W / 2, DREAM_H / 2, (ctx) => {
      if (art) {
        const src = scene.textures.get(artKey(ART.car('sedan', true))).getSourceImage() as HTMLImageElement;
        const k = Math.min(DREAM_W / 2 / src.width, DREAM_H / 2 / src.height);
        ctx.drawImage(src, (DREAM_W / 2 - src.width * k) / 2, (DREAM_H / 2 - src.height * k) / 2, src.width * k, src.height * k);
      } else {
        ctx.scale(0.5, 0.5);
        drawDreamCar(ctx, 8);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      paintCar(ctx, DREAM_W / 2, DREAM_H / 2, id);
    });
    const img = scene.add.image(0, 0, key);
    img.setScale(Math.min(size / img.width, h / img.height));
    c.add(img);
  } else if (it.avatar !== undefined) c.add(addRaccoonBadge(scene, 0, 0, h * 0.4, it.avatar));
  return c;
}
