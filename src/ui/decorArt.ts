// Украшения двора (Украшения 2.0): картинка public/art/workshop/decor/<id>, а пока её нет — цветная заглушка нужного
// размера с подписью id. Свет и анимация — поверх картинки из готовых текстур и простых фигур (новых больших
// текстур нет): лампы и неон мягко светятся, премиум мигает, льёт воду, искрит.

import Phaser from 'phaser';
import { DECOR, decorItem, type DecorCategory } from '../core/decor';
import { DECOR_BOX, type DecorPlace } from '../core/decorPlaces';
import { ART, ART_FILES, artKey, artName, hasArt } from './art';
import { drawStar } from './draw';

/** Картинки украшений — догружаются в мастерской и в магазине (есть только то, что уже нарисовано). */
export const decorArtNames = (ids: readonly string[] = DECOR.map((d) => d.id)) => ids.flatMap((id) => [ART.decor(id), ART.decor(flipId(id))]);

/**
 * Картинка украшения уже нарисована (лежит в public/art/workshop/decor/). Ненарисованное игроку не предлагаем: положили
 * файл — украшение само появится в каталоге и магазине.
 */
const DRAWN = new Set(ART_FILES.map((f) => artName(f.p)));
export const decorDrawn = (id: string) => DRAWN.has(ART.decor(id));

/**
 * Развёрнутое украшение — зеркало картинки. Есть надпись (растяжка) — рядом лежит своя картинка `<id>_flip`: полотно
 * отражено, а буквы читаются как надо.
 */
function flipId(id: string) {
  return `${id}_flip`;
}

const COLOR: Record<DecorCategory, [string, string]> = {
  green: ['#4f9d4a', '#2c6430'],
  light: ['#e0a72e', '#8f6412'],
  flags: ['#c8453a', '#7c221b'],
  retro: ['#3f7fc4', '#214a7c'],
};
/** Точек заглушки на единицу карты. */
const RES = 3;
const size = (id: string) => {
  const kind = decorItem(id)?.fits[0] ?? 'small';
  return kind === 'road' ? { kind, w: 180, h: DECOR_BOX.road.h } : { kind, ...DECOR_BOX[kind] };
};

/** Текстура украшения: картинка или заглушка (`ws_decor_<id>` — уход из мастерской её удаляет). */
export function decorKey(scene: Phaser.Scene, id: string): string {
  const name = ART.decor(id);
  if (hasArt(scene, name)) return artKey(name);
  const key = `ws_decor_${id}`;
  if (scene.textures.exists(key)) return key;
  const { kind, w, h } = size(id);
  const tex = scene.textures.createCanvas(key, w * RES, h * RES)!;
  const ctx = tex.getContext();
  ctx.scale(RES, RES);
  const it = decorItem(id);
  const [c, d] = it?.product ? ['#8e5cb5', '#4d2a6e'] : COLOR[it?.category ?? 'retro'];
  ctx.lineWidth = 3;
  ctx.fillStyle = c;
  ctx.strokeStyle = it?.product ? '#ffd45a' : d;
  // Над дорогой — две стойки и полотно, на земле — плашка во весь размер.
  const box = kind === 'road' ? { x: 2, y: 2, w: w - 4, h: 54 } : { x: 2, y: 2, w: w - 4, h: h - 4 };
  if (kind === 'road')
    for (const x of [6, w - 16]) {
      ctx.fillStyle = d;
      ctx.fillRect(x, 20, 10, h - 20);
    }
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 10);
  ctx.fill();
  ctx.stroke();
  const lines = kind === 'road' ? [id.split('_')[0], id.split('_').slice(1).join('_')] : id.split('_');
  let fs = kind === 'large' ? 30 : 22;
  ctx.font = `bold ${fs}px sans-serif`;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  fs = Math.min(fs, (fs * (box.w - 12)) / widest, (box.h - 8) / (lines.length * 1.15));
  ctx.font = `bold ${fs}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  lines.forEach((l, i) => ctx.fillText(l, w / 2, box.y + box.h / 2 + (i - (lines.length - 1) / 2) * fs * 1.15));
  tex.refresh();
  return key;
}

/** Ушли из магазина — картинки и заглушки украшений не нужны (в мастерской их убирает releaseWorkshopArt). */
export function releaseDecorArt(scene: Phaser.Scene) {
  for (const key of scene.textures.getTextureKeys()) if (key.startsWith('ws_decor') || key.startsWith(artKey(ART.decor('')))) scene.textures.remove(key);
}

/** Украшение размером не больше w × h (низ по центру — в точке 0, 0); fx — со светом и анимацией, flip — развёрнуто. */
export function decorSprite(scene: Phaser.Scene, id: string, w: number, h: number, fx = true, flip = false): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const own = flip && hasArt(scene, ART.decor(flipId(id)));
  const img = scene.add.image(0, 0, own ? artKey(ART.decor(flipId(id))) : decorKey(scene, id)).setOrigin(0.5, 1).setFlipX(flip && !own);
  img.setScale(Math.min(w / img.width, h / img.height));
  c.add(img);
  c.setSize(img.displayWidth, img.displayHeight);
  // Метка — для ui-check: искры и вода идут без конца, их не ждём.
  if (fx) {
    // Свет стоит по рисунку — отражается вместе с ним; у своей картинки с надписью буквы на прежних местах.
    const light = scene.add.container(0, 0).setScale(flip && !own ? -1 : 1, 1);
    c.add(light).setData('fx', true);
    decorFx(scene, light, id, img.displayWidth, img.displayHeight);
  }
  return c;
}

/** Украшение на месте двора: малое и большое — по своему размеру, над дорогой — во всю ширину места. */
export function decorOnPlace(scene: Phaser.Scene, id: string, p: DecorPlace, k: number, flip = false): Phaser.GameObjects.Container {
  const s = size(id);
  const c = s.kind === 'road' ? decorSprite(scene, id, p.w ?? s.w, Infinity, true, flip) : decorSprite(scene, id, s.w * k, s.h * k, true, flip);
  return c.setPosition(p.x, p.base);
}

const ADD = Phaser.BlendModes.ADD;
/** Лампочки гирлянды light_bulbs_road: доля ширины от середины и доля высоты от низа картинки. */
const BULBS = [[-0.383, 0.741], [-0.245, 0.649], [-0.144, 0.607], [0.003, 0.589], [0.15, 0.616], [0.247, 0.653], [0.381, 0.737]] as const;
/** Лампы арки prem_lights_arch, слева направо: так же, и цвет лампы. */
const ARCH_BULBS = [
  [-0.457, 0.506, 0xff5a4d], [-0.425, 0.582, 0xff5a4d], [-0.384, 0.664, 0xffc23d], [-0.332, 0.739, 0x5aa8ff], [-0.272, 0.798, 0xff5a4d], [-0.208, 0.846, 0xffc23d],
  [-0.141, 0.879, 0x7be36a], [-0.072, 0.902, 0x5aa8ff], [0.001, 0.867, 0xc98bff], [0.072, 0.902, 0xc98bff], [0.141, 0.879, 0xff5a4d], [0.207, 0.846, 0xffc23d],
  [0.272, 0.798, 0x5aa8ff], [0.332, 0.738, 0xc98bff], [0.383, 0.663, 0xff5a4d], [0.425, 0.582, 0xffc23d], [0.457, 0.506, 0xffc23d],
] as const;
/** Буквы арки prem_neon_arch (числа печатает scripts/art/decor_art.py). */
const NEON_LETTERS = [-0.317, -0.267, -0.213, -0.149, -0.088, -0.026, 0.07, 0.13, 0.191, 0.253, 0.314] as const;
/** Стеклянные трубки музыкального автомата и лампы постамента золотого седана. */
const JUKE_TUBES = [[-0.448, 0.556, 0xff7ac0], [-0.381, 0.553, 0xff9a4a], [0.258, 0.505, 0xffd45a], [0.343, 0.506, 0x5af0e0]] as const;
const CAR_LAMPS = [[-0.42, 0.454], [-0.368, 0.369], [-0.243, 0.303], [-0.094, 0.272], [0.088, 0.272], [0.238, 0.307], [0.362, 0.375], [0.41, 0.455], [0.394, 0.536]] as const;
const RAINBOW = [0xff5a4d, 0xffc23d, 0x7be36a, 0x5ac8ff, 0xc98bff];

/** Свет и движение поверх украшения (w × h, низ — в 0). Всё своё убирает вместе с контейнером. */
function decorFx(scene: Phaser.Scene, c: Phaser.GameObjects.Container, id: string, w: number, h: number) {
  const tweens: Phaser.Tweens.Tween[] = [];
  const timers: Phaser.Time.TimerEvent[] = [];
  c.once(Phaser.GameObjects.Events.DESTROY, () => {
    for (const t of tweens) t.remove();
    for (const t of timers) t.remove();
  });
  const tween = (cfg: Phaser.Types.Tweens.TweenBuilderConfig) => void tweens.push(scene.tweens.add(cfg));
  const every = (delay: number, callback: () => void) => void timers.push(scene.time.addEvent({ delay, loop: true, callback }));
  const glow = (x: number, y: number, d: number, tint: number, alpha = 0.7) => {
    const g = scene.add.image(x, y, 'glow').setTint(tint).setBlendMode(ADD).setAlpha(alpha).setDisplaySize(d, d);
    c.add(g);
    return g;
  };
  /** Мягкое дыхание света. */
  const breathe = (g: Phaser.GameObjects.Image, from: number, to: number, duration: number) => tween({ targets: g, alpha: { from, to }, duration, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  /** Огоньки по рисунку: какие горят на шаге t, решает on. */
  const running = (dots: Phaser.GameObjects.Image[], delay: number, on: (i: number, t: number) => boolean) => {
    let t = 0;
    const tick = () => {
      dots.forEach((g, i) => g.setAlpha(on(i, t) ? 1 : 0.12));
      t++;
    };
    tick();
    every(delay, tick);
  };
  /** Искра: летит из точки и гаснет. */
  const spark = (x: number, y: number, dx: number, dy: number, color: number, r: number, ms: number) => {
    const s = scene.add.circle(x, y, r, color).setBlendMode(ADD);
    c.add(s);
    tween({ targets: s, x: x + dx, y: y + dy, alpha: 0, duration: ms, ease: 'Quad.out', onComplete: () => s.destroy() });
  };
  const rnd = Phaser.Math.FloatBetween;
  switch (id) {
    case 'light_lamp':
      return breathe(glow(0, -h * 0.665, h * 0.8, 0xffc46b), 0.45, 0.75, 1600);
    case 'light_neon_sign':
      return breathe(glow(0, -h * 0.64, w * 1.35, 0xff5fae), 0.25, 0.55, 1100);
    case 'light_bulbs_road':
      // Лампочки — там, где они на картинке; дышат вразнобой.
      return BULBS.forEach(([x, y], i) => breathe(glow(x * w, -y * h, w * 0.15, 0xffd27a), 0.35, 0.95, 900 + (i % 3) * 260));
    case 'light_fire_barrel': {
      breathe(glow(0, -h * 0.72, h * 0.95, 0xff8a2e), 0.35, 0.7, 320);
      return every(420, () => spark(rnd(-0.2, 0.2) * w, -h * 0.85, rnd(-10, 10), -h * rnd(0.25, 0.5), 0xffb347, w * 0.04, 700));
    }
    case 'retro_pump':
      return breathe(glow(-w * 0.058, -h * 0.908, w * 0.95, 0xffe9b8), 0.3, 0.6, 1500);
    case 'prem_lights_arch':
      return running(ARCH_BULBS.map(([x, y, c]) => glow(x * w, -y * h, w * 0.14, c)), 130, (i, t) => (i - t + 1500) % 5 < 2);
    case 'prem_neon_arch': {
      // Буквы загораются по одной, потом вся вывеска мигает дважды.
      const n = NEON_LETTERS.length;
      return running(NEON_LETTERS.map((x, i) => glow(x * w, -h * (0.767 - 0.52 * x * x), w * 0.15, i < 6 ? 0xff5fae : 0x5ee0ff)), 170, (i, t) => {
        const k = t % (n + 8);
        return k < n ? i <= k : (k - n) % 2 === 1 || k - n > 4;
      });
    }
    case 'prem_retro_jukebox': {
      const a = glow(0, -h * 0.55, w * 1.3, RAINBOW[0], 0.4);
      let t = 0;
      every(520, () => a.setTint(RAINBOW[++t % RAINBOW.length]));
      JUKE_TUBES.forEach(([x, y, c], i) => breathe(glow(x * w, -y * h, w * 0.2, c).setDisplaySize(w * 0.2, h * 0.7), 0.15, 0.95, 420 + i * 90));
      return every(900, () => {
        // Нота: кружок со штилем и флажком.
        const g = scene.add.graphics({ x: rnd(-0.25, 0.25) * w, y: -h });
        const r = w * 0.05;
        g.fillStyle(0xfff1c4, 1);
        g.fillEllipse(0, 0, r * 2.4, r * 1.8);
        g.fillRect(r * 0.8, -r * 5, r * 0.5, r * 5);
        g.fillTriangle(r * 1.2, -r * 5, r * 3, -r * 3.6, r * 1.2, -r * 3.4);
        c.add(g);
        tween({ targets: g, x: g.x + rnd(-0.2, 0.2) * w, y: -h * 1.45, alpha: 0, duration: 1500, ease: 'Sine.out', onComplete: () => g.destroy() });
      });
    }
    case 'prem_tyre_fountain': {
      breathe(glow(0, -h * 0.75, w * 0.9, 0x7fd4ff), 0.25, 0.5, 900);
      return every(70, () => {
        // Капли падают в нижнюю чашу, а не мимо неё.
        const s = rnd(-1, 1);
        const d = scene.add.circle(0, -h * 0.98, w * 0.022, 0xbfeaff, 0.95);
        c.add(d);
        tween({ targets: d, x: s * w * 0.25, duration: 760, ease: 'Linear' });
        tween({ targets: d, y: { from: -h * 0.98, to: -h * rnd(0.28, 0.4) }, duration: 760, ease: 'Back.in', easeParams: [2.4], onComplete: () => d.destroy() });
      });
    }
    case 'prem_gold_car': {
      breathe(glow(0, -h * 0.55, w * 1.35, 0xffd45a), 0.25, 0.5, 1300);
      CAR_LAMPS.forEach(([x, y], i) => breathe(glow(x * w, -y * h, w * 0.12, 0xffe08a), 0.3, 1, 700 + (i % 3) * 180));
      return every(480, () => {
        const st = scene.add.graphics({ x: rnd(-0.42, 0.42) * w, y: -h * rnd(0.3, 0.95) });
        drawStar(st, 0, 0, w * 0.06, 0xfff6cf);
        c.add(st.setScale(0));
        tween({ targets: st, scale: 1, angle: 90, duration: 320, yoyo: true, ease: 'Sine.inOut', onComplete: () => st.destroy() });
      });
    }
    case 'prem_rocket_garage': {
      const nx = -w * 0.106; // сопло на рисунке левее середины: справа торчит вывеска
      const fire = glow(nx, -h * 0.07, w * 0.6, 0xff8a2e, 0.9);
      tween({ targets: fire, scaleY: fire.scaleY * 1.35, alpha: { from: 0.65, to: 1 }, duration: 110, yoyo: true, repeat: -1 });
      return every(90, () => spark(nx + rnd(-0.1, 0.1) * w, -h * 0.1, rnd(-0.3, 0.3) * w, h * rnd(0, 0.12), Phaser.Math.RND.pick([0xffe08a, 0xffb347, 0xff6a3d]), w * 0.022, 460));
    }
  }
}
