// Мастерская картинками (этап 10Б.5): двор «Гаража», его постройки и машины мечты всех районов. Перерисовываются те же
// текстуры, что рисует код (`ws_<id>_<ступень>`, `ws_car_<район>_<этап>`), поэтому сцена мастерской, окна построек
// и машины и трасса показывают картинки без своих веток. Откат (`onArtFallback`) возвращает графику в коде.

import Phaser from 'phaser';
import { districtBuildings } from '../core/workshop';
import { CAR_OF, type DistrictId } from '../core/workshopData';
import { ART, artKey, GARAGE_BUILDINGS, hasArt, onArtFallback } from './art';
import { ART_RES, buildingKey, drawBuildingCode, drawCarCode, dreamCarKey, DREAM_H, DREAM_W, roadKey, ruin } from './workshopArt';
import { ART_H, ART_W } from './workshopLayout';
import { glow, hazard, type Ctx } from './paint';
import { paintCar } from './skinArt';
import { equipped } from '../skinStore';

const DISTRICTS: readonly DistrictId[] = ['garage', 'scrapyard', 'factory'];
/** Код постройки «Гаража» → имя картинки (по порядку восстановления). */
const garageIds = () => districtBuildings('garage').map((b) => b.id);
const carKind = (d: DistrictId) => CAR_OF[d];

/** Картинки мастерской — догружаются при входе в мастерскую (isLazy: workshop/, cars/). */
export function workshopArtNames(): string[] {
  return [ART.yard, ...GARAGE_BUILDINGS.map(ART.building), ...(['sedan', 'pickup', 'racer'] as const).flatMap((k) => [ART.car(k, false), ART.car(k, true)])];
}

/** Двор «Гаража» картинкой: есть двор и все 10 построек. */
export function artYardOn(scene: Phaser.Scene): boolean {
  return hasArt(scene, ART.yard) && GARAGE_BUILDINGS.every((n) => hasArt(scene, ART.building(n)));
}

const img = (scene: Phaser.Scene, name: string) => scene.textures.get(artKey(name)).getSourceImage() as HTMLImageElement;

/** Холст текстуры: существующий (перерисовать) или новый нужного размера. */
function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number) {
  const ex = scene.textures.exists(key) ? scene.textures.get(key) : null;
  if (ex instanceof Phaser.Textures.CanvasTexture) {
    ex.getContext().clearRect(0, 0, ex.width, ex.height);
    return ex;
  }
  if (ex) scene.textures.remove(key);
  return scene.textures.createCanvas(key, w, h)!;
}

/**
 * Постройка картинкой на холсте ART_W × ART_H × ART_RES: вписана по высоте, стоит на низу холста, с тенью.
 * Ступени: 0 «Руины» — та же картинка выцветшая и тёмная (сепия), с трещинами и доской (`ruin` из кода);
 * 1 — как есть; 2 «Улучшено» — тёплый свет рабочей лампы сверху; 3 «Тюнинг» — неоновый контур и полоса «осторожно».
 */
function drawBuildingArt(ctx: Ctx, pic: HTMLImageElement, step: number, seed: number) {
  const W = ART_W * ART_RES;
  const H = ART_H * ART_RES;
  const k = Math.min((H * 0.96) / pic.height, (W * 0.92) / pic.width);
  const w = pic.width * k;
  const h = pic.height * k;
  const x = (W - w) / 2;
  const y = H - 6 - h;
  const sh = ctx.createRadialGradient(W / 2, H - 10, 4, W / 2, H - 10, w * 0.55);
  sh.addColorStop(0, 'rgba(0,0,0,0.45)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.translate(0, H - 10);
  ctx.scale(1, 0.22);
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(W / 2, 0, w * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (step >= 3) {
    // Неон по контуру: картинка с цветным свечением, дважды — ярче.
    ctx.save();
    ctx.shadowColor = '#ff4fd8';
    ctx.shadowBlur = 26;
    ctx.drawImage(pic, x, y, w, h);
    ctx.shadowColor = '#4ff3ff';
    ctx.shadowBlur = 14;
    ctx.drawImage(pic, x, y, w, h);
    ctx.restore();
    hazard(ctx, x + w * 0.1, H - 18, w * 0.8, 10, 12);
  }
  if (step >= 2) glow(ctx, W / 2, y + h * 0.18, w * 0.6, '255,214,140', 0.45);
  ctx.drawImage(pic, x, y, w, h);
  if (step === 0) ruin(ctx, seed);
}

/**
 * Машина мечты картинкой: этап 0 — развалина (у болида — рама), 8 — собранная; между ними собранная проступает
 * поверх развалины слева направо с мягким краем (маска по этапам), этап 8 — с бликом.
 */
function drawCarArt(ctx: Ctx, w: number, h: number, from: HTMLImageElement, to: HTMLImageElement, stage: number) {
  const fit = (pic: HTMLImageElement) => {
    const k = Math.min((w * 0.98) / pic.width, (h * 0.96) / pic.height);
    return { x: (w - pic.width * k) / 2, y: h - pic.height * k - 2, w: pic.width * k, h: pic.height * k };
  };
  const shadow = ctx.createLinearGradient(0, h - 14, 0, h);
  shadow.addColorStop(0, 'rgba(0,0,0,0)');
  shadow.addColorStop(1, 'rgba(0,0,0,0.4)');
  ctx.fillStyle = shadow;
  ctx.fillRect(w * 0.06, h - 14, w * 0.88, 14);
  const p = stage / 8;
  if (p < 1) {
    const a = fit(from);
    ctx.drawImage(from, a.x, a.y, a.w, a.h);
  }
  if (p <= 0) return;
  const b = fit(to);
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  const lc = layer.getContext('2d')!;
  lc.drawImage(to, b.x, b.y, b.w, b.h);
  if (p < 1) {
    const edge = b.x + b.w * p;
    const g = lc.createLinearGradient(edge - 40, 0, edge + 40, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.globalCompositeOperation = 'destination-in';
    lc.fillStyle = g;
    lc.fillRect(0, 0, w, h);
  }
  ctx.drawImage(layer, 0, 0);
}

let hooked = false;
/** Что уже перерисовано картинками (текстуры общие для всех сцен — рисуем один раз). */
const done = new Set<string>();

/** Перерисовать постройки «Гаража» и машины мечты картинками (после загрузки); при откате — кодом. */
export function applyWorkshopArt(scene: Phaser.Scene) {
  const ids = garageIds();
  if (!done.has('buildings') && GARAGE_BUILDINGS.every((n) => hasArt(scene, ART.building(n)))) {
    done.add('buildings');
    ids.forEach((id, n) => {
      const pic = img(scene, ART.building(GARAGE_BUILDINGS[n]));
      for (let step = 0; step <= 3; step++) {
        const t = canvasTex(scene, buildingKey(id, step), ART_W * ART_RES, ART_H * ART_RES);
        drawBuildingArt(t.getContext(), pic, step, 31 + n * 7);
        t.refresh();
      }
    });
  }
  for (const d of DISTRICTS) {
    const kind = carKind(d);
    if (done.has(d) || !hasArt(scene, ART.car(kind, false)) || !hasArt(scene, ART.car(kind, true))) continue;
    done.add(d);
    const k = (300 * ART_RES) / DREAM_W;
    const w = Math.ceil(DREAM_W * k);
    const h = Math.ceil(DREAM_H * k);
    for (let s = 0; s <= 8; s++) {
      const t = canvasTex(scene, dreamCarKey(d, s), w, h);
      drawCarArt(t.getContext(), w, h, img(scene, ART.car(kind, false)), img(scene, ART.car(kind, true)), s);
      if (d === 'garage') paintCar(t.getContext(), w, h, equipped('car'));
      t.refresh();
    }
  }
  if (hooked) return;
  hooked = true;
  // Откат: те же текстуры снова рисует код.
  onArtFallback(() => {
    done.clear();
    const tex = scene.game.textures;
    ids.forEach((id, n) => {
      for (let step = 0; step <= 3; step++) {
        const t = tex.get(buildingKey(id, step));
        if (!(t instanceof Phaser.Textures.CanvasTexture)) continue;
        t.getContext().clearRect(0, 0, t.width, t.height);
        drawBuildingCode(t.getContext(), id, step, 31 + n * 7);
        t.refresh();
      }
    });
    for (const d of DISTRICTS)
      for (let s = 0; s <= 8; s++) {
        const t = tex.get(dreamCarKey(d, s));
        if (!(t instanceof Phaser.Textures.CanvasTexture)) continue;
        t.getContext().clearRect(0, 0, t.width, t.height);
        drawCarCode(t.getContext(), d, s, t.width / DREAM_W);
        if (d === 'garage') paintCar(t.getContext(), t.width, t.height, equipped('car'));
        t.refresh();
      }
  });
}

/**
 * Скин машины (этап 11.2): седан «Гаража» перерисовывается заново (картинкой, если она загружена, иначе кодом) в
 * покраске надетого скина. Текстур ещё нет (мастерскую не открывали) — ничего: их покрасят при создании.
 */
export function repaintGarageCar(scene: Phaser.Scene) {
  const kind = carKind('garage');
  const art = hasArt(scene, ART.car(kind, false)) && hasArt(scene, ART.car(kind, true));
  const tex = scene.game.textures;
  for (let s = 0; s <= 8; s++) {
    const t = tex.get(dreamCarKey('garage', s));
    if (!(t instanceof Phaser.Textures.CanvasTexture)) continue;
    const ctx = t.getContext();
    ctx.clearRect(0, 0, t.width, t.height);
    if (art) drawCarArt(ctx, t.width, t.height, img(scene, ART.car(kind, false)), img(scene, ART.car(kind, true)), s);
    else drawCarCode(ctx, 'garage', s, t.width / DREAM_W);
    paintCar(ctx, t.width, t.height, equipped('car'));
    t.refresh();
  }
}

/**
 * Дорога на дворе-картинке: покрытие ступени (текстура `ws_road_<ступень>` узором) в скруглённой полосе с мягкой
 * тенью — не плоский прямоугольник поверх нарисованной земли. Одна текстура на ступень и размер.
 */
export function artRoadKey(scene: Phaser.Scene, step: number, w: number, h: number): string {
  const key = `ws_road_art_${step}_${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const pad = 8;
  const t = scene.textures.createCanvas(key, w + pad * 2, h + pad * 2)!;
  const ctx = t.getContext();
  const src = scene.textures.get(roadKey(step)).getSourceImage() as CanvasImageSource;
  const r = h / 2;
  const shape = (x: number, y: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  };
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  shape(pad, pad);
  ctx.fillStyle = '#3a342e';
  ctx.fill();
  ctx.restore();
  ctx.save();
  shape(pad, pad);
  ctx.clip();
  ctx.translate(pad, pad);
  ctx.fillStyle = ctx.createPattern(src, 'repeat')!;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  t.refresh();
  return key;
}
