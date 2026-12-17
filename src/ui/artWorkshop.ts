// Мастерская картинками (этап 10Б.5): дворы и постройки районов (у «Свалки» и «Завода» — с 10В.0) и машины мечты. Перерисовываются те же
// текстуры, что рисует код (`ws_<id>_<ступень>`, `ws_car_<район>_<этап>`), поэтому сцена мастерской, окна построек
// и машины и трасса показывают картинки без своих веток. Откат (`onArtFallback`) возвращает графику в коде.

import Phaser from 'phaser';
import { districtBuildings } from '../core/workshop';
import { CAR_OF, type DistrictId } from '../core/workshopData';
import { ART, artKey, districtArtNames, GARAGE_BUILDINGS, hasArt, onArtFallback } from './art';
import { ART_RES, buildingKey, drawBuildingCode, drawCarCode, dreamCarKey, DREAM_H, DREAM_W, roadKey, ruin } from './workshopArt';
import { ART_H, ART_W, MAP_W, PATH_W, type Pt } from './workshopLayout';
import { glow, groundShadow, hazard, metalPanel, roundRect, type Ctx } from './paint';
import { paintCar } from './skinArt';
import { equipped } from '../skinStore';
import { carFrameArt, carHasArt, carStageArt, CAR_FRAMES, frameOf, type CarKind } from './carFrames';

const DISTRICTS: readonly DistrictId[] = ['garage', 'scrapyard', 'factory'];
const carKind = (d: DistrictId) => CAR_OF[d];

/**
 * Картинки мастерской — догружаются при входе в мастерскую (isLazy: workshop/, cars/): двор и постройки открытого
 * района (без района — всех; смена района перезапускает сцену и догружает свой) и машины мечты всех районов.
 */
export function workshopArtNames(only?: DistrictId): string[] {
  const of = (d: DistrictId) =>
    d === 'garage'
      ? [ART.yard, ...GARAGE_BUILDINGS.flatMap((n) => [ART.building(n), ART.ruins(n), ART.restored(n)])]
      : [ART.districtYard(d), ...districtArtNames(d).flatMap((n) => [ART.restored(n, d), ART.ruins(n, d)])];
  return [...(only ? [only] : DISTRICTS).flatMap(of), ...CAR_KINDS.flatMap(carArtNames)];
}

/** Основа ступеней 1–3 постройки: у «Гаража» — `restored/` или общая картинка, у остальных районов — `restored/`. */
const basePic = (scene: Phaser.Scene, d: DistrictId, name: string) =>
  hasArt(scene, ART.restored(name, d)) ? ART.restored(name, d) : d === 'garage' && hasArt(scene, ART.building(name)) ? ART.building(name) : null;
/** Все 10 построек района есть картинками. */
const buildingsReady = (scene: Phaser.Scene, d: DistrictId) => districtArtNames(d).every((n) => basePic(scene, d, n) !== null);

const CAR_KINDS: readonly CarKind[] = ['sedan', 'pickup', 'racer'];
/** Картинки машины: 8 кадров этапов (10В.2) и старые «развалина → собранная» — запасные, пока кадров нет. */
export const carArtNames = (k: CarKind) => [...Array.from({ length: CAR_FRAMES }, (_, i) => carStageArt(k, i + 1)), ART.car(k, false), ART.car(k, true)];
/** Есть ли картинка (загружена) — для выбора кадра. */
const loaded = (scene: Phaser.Scene) => (name: string) => hasArt(scene, name);

/** Имя картинки двора района. */
export const yardArt = (d: DistrictId) => (d === 'garage' ? ART.yard : ART.districtYard(d));
/** Двор района картинкой: есть двор и все 10 построек. */
export function artYardOn(scene: Phaser.Scene, d: DistrictId = 'garage'): boolean {
  return hasArt(scene, yardArt(d)) && buildingsReady(scene, d);
}

const img = (scene: Phaser.Scene, name: string) => scene.textures.get(artKey(name)).getSourceImage() as HTMLImageElement;

/** Холст текстуры: существующий (перерисовать) или новый нужного размера. */
function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number) {
  const ex = scene.textures.exists(key) ? scene.textures.get(key) : null;
  if (ex instanceof Phaser.Textures.CanvasTexture) {
    if (ex.width !== w || ex.height !== h) ex.setSize(w, h);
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
 * Есть картинка руин (`ruins/<имя>`) — ступень 0 рисуется ею как есть; картинка `restored/<имя>` — основа ступеней 1–3.
 */
function drawBuildingArt(ctx: Ctx, pic: HTMLImageElement, step: number, seed: number, ownRuin = false) {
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
  if (step === 0 && !ownRuin) ruin(ctx, seed);
}

/**
 * Машина мечты картинкой (10В.2): этап N — кадр N (cars/<вид>_stage_N), кадры уже выровнены и одного размера,
 * поэтому смена этапа — просто другая картинка на том же месте. Этап 0 (ничего не собрано) — первый кадр в тени.
 */
function drawCarFrame(ctx: Ctx, w: number, h: number, pic: HTMLImageElement, stage: number) {
  const k = Math.min((w * 0.98) / pic.width, (h - 6) / pic.height);
  const pw = pic.width * k;
  const ph = pic.height * k;
  const shadow = ctx.createLinearGradient(0, h - 14, 0, h);
  shadow.addColorStop(0, 'rgba(0,0,0,0)');
  shadow.addColorStop(1, 'rgba(0,0,0,0.4)');
  ctx.fillStyle = shadow;
  ctx.fillRect(w * 0.06, h - 14, w * 0.88, 14);
  ctx.save();
  if (stage <= 0) ctx.filter = 'grayscale(0.7) brightness(0.55)';
  ctx.drawImage(pic, (w - pw) / 2, h - ph - 2, pw, ph);
  ctx.restore();
}

/** Нарисовать этап s машины района картинкой (если кадры есть). */
function drawCarStage(scene: Phaser.Scene, ctx: Ctx, w: number, h: number, kind: CarKind, s: number): boolean {
  const name = carFrameArt(kind, frameOf(s), loaded(scene));
  if (!name) return false;
  drawCarFrame(ctx, w, h, img(scene, name), s);
  return true;
}

let hooked = false;
/** Что уже перерисовано картинками (текстуры общие для всех сцен — рисуем один раз). */
const done = new Set<string>();

/** Перерисовать постройки «Гаража» и машины мечты картинками (после загрузки); при откате — кодом. */
export function applyWorkshopArt(scene: Phaser.Scene) {
  for (const d of DISTRICTS) {
    if (done.has(`buildings:${d}`) || !buildingsReady(scene, d)) continue;
    done.add(`buildings:${d}`);
    const names = districtArtNames(d);
    districtBuildings(d).forEach((b, n) => {
      const name = names[n];
      const pic = img(scene, basePic(scene, d, name)!);
      const ruins = hasArt(scene, ART.ruins(name, d)) ? img(scene, ART.ruins(name, d)) : null;
      for (let step = 0; step <= 3; step++) {
        const t = canvasTex(scene, buildingKey(b.id, step), ART_W * ART_RES, ART_H * ART_RES);
        drawBuildingArt(t.getContext(), step === 0 && ruins ? ruins : pic, step, 31 + n * 7, step === 0 && !!ruins);
        t.refresh();
      }
    });
  }
  for (const d of DISTRICTS) {
    const kind = carKind(d);
    if (done.has(d) || !carHasArt(kind, loaded(scene))) continue;
    done.add(d);
    // Текстура — в пропорциях кадров (10В.2), а не прежнего рисунка в коде: машина занимает её целиком.
    const first = img(scene, carFrameArt(kind, 1, loaded(scene))!);
    const w = Math.ceil(300 * ART_RES);
    const h = Math.ceil(((w * 0.98) / first.width) * first.height + 6);
    for (let s = 0; s <= 8; s++) {
      const t = canvasTex(scene, dreamCarKey(d, s), w, h);
      drawCarStage(scene, t.getContext(), w, h, kind, s);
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
    for (const d of DISTRICTS)
      districtBuildings(d).forEach(({ id }, n) => {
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
        // Обратно в пропорции рисунка в коде.
        t.setSize(t.width, Math.ceil((DREAM_H * t.width) / DREAM_W));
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
  const art = carHasArt(kind, loaded(scene));
  const tex = scene.game.textures;
  for (let s = 0; s <= 8; s++) {
    const t = tex.get(dreamCarKey('garage', s));
    if (!(t instanceof Phaser.Textures.CanvasTexture)) continue;
    const ctx = t.getContext();
    ctx.clearRect(0, 0, t.width, t.height);
    if (art) drawCarStage(scene, ctx, t.width, t.height, kind, s);
    else drawCarCode(ctx, 'garage', s, t.width / DREAM_W);
    paintCar(ctx, t.width, t.height, equipped('car'));
    t.refresh();
  }
}

/** Насколько витрина машины заходит на низ картинки двора — мягкий переход. */
export const SHOWCASE_FADE = 140;

/**
 * Витрина машины мечты под двором-картинкой (высота h, низ машины — carBase от верха витрины): переход от двора в
 * тёмный бетонный пол, луч лампы сверху, стальной подиум с заклёпками и полосой «осторожно» спереди.
 */
export function showcaseKey(scene: Phaser.Scene, h: number, carBase: number): string {
  const key = `ws_showcase_${h}_${carBase}`;
  if (scene.textures.exists(key)) return key;
  const W = MAP_W;
  const F = SHOWCASE_FADE;
  const t = scene.textures.createCanvas(key, W, h + F)!;
  const ctx = t.getContext();
  const floor = ctx.createLinearGradient(0, 0, 0, h + F);
  floor.addColorStop(0, 'rgba(36,30,26,0)');
  floor.addColorStop(F / (h + F), 'rgba(36,30,26,1)');
  floor.addColorStop(1, '#16110e');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 0, W, h + F);
  // Швы бетонных плит пола.
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 3;
  for (let y = F + 120; y < h + F; y += 150) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  const cx = W / 2;
  const py = F + carBase;
  // Луч лампы на машину.
  const cone = ctx.createLinearGradient(0, F - 40, 0, py + 60);
  cone.addColorStop(0, 'rgba(255,226,160,0)');
  cone.addColorStop(0.35, 'rgba(255,226,160,0.10)');
  cone.addColorStop(1, 'rgba(255,226,160,0.22)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(cx - 90, F - 40);
  ctx.lineTo(cx + 90, F - 40);
  ctx.lineTo(cx + 420, py + 60);
  ctx.lineTo(cx - 420, py + 60);
  ctx.closePath();
  ctx.fill();
  glow(ctx, cx, py - 20, 380, '255,214,140', 0.35);
  // Подиум: стальная плита, спереди — полоса «осторожно».
  const pw = 760;
  const ph = 70;
  groundShadow(ctx, cx, py + ph + 26, pw / 2 + 20, 22, 0.6);
  metalPanel(ctx, cx - pw / 2, py - 24, pw, ph, '#6d747a', true, 16);
  ctx.save();
  roundRect(ctx, cx - pw / 2, py + ph - 34, pw, 40, 10);
  ctx.clip();
  hazard(ctx, cx - pw / 2, py + ph - 34, pw, 40, 22);
  ctx.restore();
  t.refresh();
  return key;
}

/**
 * Подъезд на дворе-картинке (ломаная от главной дороги к площадке постройки): ступень 0 — едва заметная
 * утоптанная колея (видно, куда ляжет дорога), 1 — щебень, 2 — асфальт с бордюром, 3 — ещё и разметка пунктиром.
 * Покрытие — узор текстуры ступени, края скруглены, под полосой — мягкая тень. customData — левый верхний угол.
 */
export function artPathKey(scene: Phaser.Scene, id: string, p: readonly Pt[], step: number): string {
  const key = `ws_path_${id}_${step}`;
  if (scene.textures.exists(key)) return key;
  const pad = PATH_W;
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  const x0 = Math.floor(Math.min(...xs) - pad);
  const y0 = Math.floor(Math.min(...ys) - pad);
  const w = Math.ceil(Math.max(...xs) + pad - x0);
  const h = Math.ceil(Math.max(...ys) + pad - y0);
  const t = scene.textures.createCanvas(key, w, h)!;
  t.customData = { x: x0, y: y0 };
  const ctx = t.getContext();
  const line = () => {
    ctx.beginPath();
    p.forEach(([x, y], i) => (i ? ctx.lineTo(x - x0, y - y0) : ctx.moveTo(x - x0, y - y0)));
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (step === 0) {
    ctx.strokeStyle = 'rgba(60,42,24,0.28)';
    ctx.lineWidth = PATH_W * 0.8;
    line();
    ctx.stroke();
    t.refresh();
    return key;
  }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.strokeStyle = step >= 2 ? '#9b958c' : '#5a4a3a';
  ctx.lineWidth = PATH_W + (step >= 2 ? 12 : 4);
  line();
  ctx.stroke();
  ctx.restore();
  const src = scene.textures.get(roadKey(step)).getSourceImage() as CanvasImageSource;
  ctx.strokeStyle = ctx.createPattern(src, 'repeat')!;
  ctx.lineWidth = PATH_W;
  line();
  ctx.stroke();
  if (step >= 3) {
    ctx.strokeStyle = 'rgba(242,239,230,0.9)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'butt';
    ctx.setLineDash([34, 30]);
    line();
    ctx.stroke();
  }
  t.refresh();
  return key;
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
