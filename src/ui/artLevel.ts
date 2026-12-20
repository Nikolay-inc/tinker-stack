// Экран уровня картинками (этап 10Б.2, образец — public/art/preview_level.png): фон мира с затемнением,
// стальной стеллаж (стойки по высоте, полки по ширине, жёлтые бирки с номерами), детали, бланк-планшет,
// спидометр со своей стрелкой. Картинки нет или режим `code` — прежняя графика в коде (garage.ts, parts.ts).

import Phaser from 'phaser';
import { COLORS, MAX_RANK } from '../core/types';
import { code, grease } from '../core/pieces';
import type { WorldId } from '../levels/worlds';
import { ART, artKey, hasArt, onArtFallback } from './art';
import { drawBox, drawGrease, drawPiece, drawRust, PIECE_TEX } from './parts';
import { pieceKey } from './draw';
import { drawSprayGun, GUN_TEX, gunKey } from './paintView';
import { drawPlank, drawRack } from './garage';
import { type BoardLayout, POST, SHELF_TILT } from './layout';
import { FONT, PIECE_COLORS } from './theme';
import { keepFitted } from './viewport';
import { paintLampShade, paintRack, pieceSkin, LAMP_LOOK, LAMP_ON_BG } from './skinArt';
import { equipped } from '../skinStore';

type Ctx = CanvasRenderingContext2D;
type Img = CanvasImageSource & { width: number; height: number };

const source = (scene: Phaser.Scene, name: string) => scene.textures.get(artKey(name)).getSourceImage() as Img;

// ── Детали ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Деталь-картинка в квадрате S: вписана с полем, под ней мягкая тень (детали читаются на любом фоне). */
export function drawArtPiece(ctx: Ctx, img: Img, S = PIECE_TEX, fill = 0.9) {
  ctx.clearRect(0, 0, S, S);
  const k = Math.min((S * fill) / img.width, (S * fill) / img.height);
  const w = img.width * k;
  const h = img.height * k;
  const cx = S / 2;
  const cy = S / 2 - S * 0.02;
  // Тень — радиальный градиент в сплющенном круге (без ctx.filter: в старых WebView его нет).
  ctx.save();
  ctx.translate(cx, cy + h * 0.44);
  ctx.scale(1, 0.22);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.48);
  g.addColorStop(0, 'rgba(0,0,0,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}

/** Перерисовать холст текстуры (созданной createTextures в draw.ts) — все картинки игры с этим ключом обновятся. */
function redraw(scene: Phaser.Scene, key: string, draw: (ctx: Ctx) => void) {
  const tex = scene.textures.get(key);
  if (!(tex instanceof Phaser.Textures.CanvasTexture)) return;
  draw(tex.getContext());
  tex.refresh();
}

/** Текстура, которую можно нарисовать картинкой: ключ, картинки-источники, рисунок картинкой и запасной — кодом. */
interface ArtTex {
  key: string;
  needs: string[];
  art: (ctx: Ctx, img: (name: string) => Img) => void;
  code: (ctx: Ctx) => void;
  size: { w: number; h: number };
  /** Цветная деталь (обычная или ржавая) — на неё ложится отделка скина деталей (этап 11.2). */
  color?: string;
}

const SQ = { w: PIECE_TEX, h: PIECE_TEX };

/** Яркость пикселя (0…255). */
const luma = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;

/**
 * Перекрасить пиксели холста (прозрачность не трогается): to — цвет `#rrggbb` (оттенок по яркости исходного) или
 * null — без цвета (серая сталь). rects — участки в долях (по умолчанию весь холст).
 */
function recolor(ctx: Ctx, w: number, h: number, to: string | null, rects: [number, number, number, number][] = [[0, 0, 1, 1]]) {
  const t = to ? [1, 3, 5].map((i) => parseInt(to.slice(i, i + 2), 16)) : null;
  const tl = t ? Math.max(1, luma(t[0], t[1], t[2])) : 1;
  for (const [fx, fy, fw, fh] of rects) {
    const x0 = Math.round(fx * w);
    const y0 = Math.round(fy * h);
    const rw = Math.max(1, Math.round(fw * w));
    const rh = Math.max(1, Math.round(fh * h));
    const data = ctx.getImageData(x0, y0, rw, rh);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const l = luma(d[i], d[i + 1], d[i + 2]);
      if (!t) d[i] = d[i + 1] = d[i + 2] = Math.min(255, l * 1.08);
      else for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, (t[k] * l) / tl);
    }
    ctx.putImageData(data, x0, y0);
  }
}

/** Картинка, вписанная в поле w×h (по центру). */
function fit(ctx: Ctx, img: Img, w: number, h: number, k = 1) {
  const s = Math.min((w * k) / img.width, (h * k) / img.height);
  ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
}

/** Все текстуры, которые рисуются картинками (этапы 10Б.2–10Б.3). */
function artTextures(): ArtTex[] {
  const out: ArtTex[] = [];
  for (const c of COLORS) {
    for (let r = 1; r <= MAX_RANK; r++) {
      const rank = r as 1 | 2 | 3;
      out.push({ key: pieceKey(code(c, rank)), color: c, needs: [ART.piece(c, r)], size: SQ, art: (ctx, img) => drawArtPiece(ctx, img(ART.piece(c, r))), code: (ctx) => drawPiece(ctx, c, r) });
      // Ржавые — только гайки и шестерёнки (ржавое колесо — кодом).
      if (r < 3)
        out.push({
          key: pieceKey(code(c, rank, true)),
          color: c,
          needs: [ART.piece(c, r, true)],
          size: SQ,
          art: (ctx, img) => drawArtPiece(ctx, img(ART.piece(c, r, true))),
          code: (ctx) => {
            drawPiece(ctx, c, r);
            drawRust(ctx, COLORS.indexOf(c) * 3 + r);
          },
        });
    }
  }
  // Ящик с сюрпризом: закрытый — на полке, открытый — крышка, что отлетает (animateOpen).
  out.push({ key: 'piece-box', needs: [ART.crate(false)], size: SQ, art: (ctx, img) => drawArtPiece(ctx, img(ART.crate(false))), code: drawBox });
  out.push({ key: 'piece-box-open', needs: [ART.crate(true)], size: SQ, art: (ctx, img) => drawArtPiece(ctx, img(ART.crate(true))), code: drawBox });
  // Смазка: деталь серой стали (картинка без цвета) и капля масла в углу.
  for (const r of [1, 2] as const) {
    const base = ART.piece('r', r);
    out.push({
      key: pieceKey(grease(r)),
      needs: [base, ART.grease],
      size: SQ,
      art: (ctx, img) => {
        drawArtPiece(ctx, img(base));
        recolor(ctx, PIECE_TEX, PIECE_TEX, null);
        const d = img(ART.grease);
        const dh = PIECE_TEX * 0.46;
        const dw = (d.width / d.height) * dh;
        ctx.drawImage(d, PIECE_TEX * 0.94 - dw, PIECE_TEX * 0.04, dw, dh);
      },
      code: (ctx) => drawGrease(ctx, r),
    });
  }
  // Краскопульт покрасочной камеры: бачок и брызги — цвета камеры.
  COLORS.forEach((c, i) =>
    out.push({
      key: gunKey(i),
      needs: [ART.paintGun],
      size: GUN_TEX,
      art: (ctx, img) => {
        fit(ctx, img(ART.paintGun), GUN_TEX.w, GUN_TEX.h, 0.98);
        recolor(ctx, GUN_TEX.w, GUN_TEX.h, PIECE_COLORS[c].base, [[0.12, 0.04, 0.42, 0.4], [0.56, 0.12, 0.44, 0.62]]);
      },
      code: (ctx) => drawSprayGun(ctx, c),
    }),
  );
  return out;
}

let drawnFromArt: ArtTex[] = [];
let hooked = false;

/**
 * Детали и спецдетали картинками: те же текстуры (`piece-*`, `paint-gun-*`), поэтому картинки сразу и на полках, и в
 * бланке, и в лотке, и в карточках правил. Звать после загрузки (PreloadScene). Откат на графику в коде — эти
 * текстуры перерисовываются кодом (onArtFallback).
 */
export function applyPieceArt(scene: Phaser.Scene) {
  const img = (name: string) => source(scene, name);
  for (const t of artTextures()) {
    if (!t.needs.every((n) => hasArt(scene, n))) continue;
    redraw(scene, t.key, (ctx) => {
      ctx.clearRect(0, 0, t.size.w, t.size.h);
      t.art(ctx, img);
    });
    drawnFromArt.push(t);
  }
  repaintPieces(scene);
  if (hooked) return;
  hooked = true;
  onArtFallback(() => {
    for (const t of drawnFromArt)
      redraw(scene, t.key, (ctx) => {
        ctx.clearRect(0, 0, t.size.w, t.size.h);
        t.code(ctx);
      });
    drawnFromArt = [];
    repaintPieces(scene);
  });
}

/**
 * Скин деталей (этап 11.2): цветные детали перерисовываются с нуля (картинкой, если она есть, иначе кодом) и
 * получают отделку надетого скина. Звать после создания текстур, после картинок и после смены скина.
 */
export function repaintPieces(scene: Phaser.Scene, skin = equipped('pieces')) {
  const img = (name: string) => source(scene, name);
  for (const t of artTextures()) {
    if (!t.color) continue;
    redraw(scene, t.key, (ctx) => {
      ctx.clearRect(0, 0, t.size.w, t.size.h);
      if (t.needs.every((n) => hasArt(scene, n))) t.art(ctx, img);
      else t.code(ctx);
      pieceSkin(ctx, t.size.w, skin, PIECE_COLORS[t.color!].base);
    });
  }
}

/** Деталь со скином на холсте (образец в магазине): картинка или код, затем отделка. */
export function drawSkinnedPiece(scene: Phaser.Scene, ctx: Ctx, c: (typeof COLORS)[number], r: 1 | 2 | 3, skin: string) {
  const t = artTextures().find((x) => x.key === pieceKey(code(c, r)))!;
  ctx.clearRect(0, 0, PIECE_TEX, PIECE_TEX);
  if (t.needs.every((n) => hasArt(scene, n))) t.art(ctx, (name) => source(scene, name));
  else t.code(ctx);
  pieceSkin(ctx, PIECE_TEX, skin, PIECE_COLORS[c].base);
}

// ── Фон уровня ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Затемнение фона: детали читаются первыми. */
export const BG_DIM = 0.25;

/** Фон мира на весь экран (по размеру видимой области, без полос) с затемнением; нет картинки — false. */
/** lift — доля высоты экрана, на которую фон поднят вверх (лампа уходит под шапку экранов с вкладками). */
export function addLevelBackground(scene: Phaser.Scene, world: WorldId, dimAlpha = BG_DIM, lift = 0): boolean {
  const name = ART.levelBg(world);
  if (!hasArt(scene, name)) return false;
  // Скин лампы (этап 11.2): абажур перекрашен на копии фона, свет — цветное свечение у лампочки.
  const lamp = equipped('lamp');
  const look = LAMP_LOOK[lamp];
  const bg = scene.add.image(0, 0, lampBgKey(scene, world, lamp)).setDepth(-100);
  const dim = scene.add.rectangle(0, 0, 10, 10, 0x000000, dimAlpha).setDepth(-99);
  const spot = LAMP_ON_BG[world];
  const lights = look?.light
    ? [
        scene.add.image(0, 0, 'glow').setTint(look.light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.42).setDepth(-98),
        scene.add.image(0, 0, 'glow').setTint(look.light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8).setDepth(-98),
      ]
    : [];
  if (lights.length) scene.tweens.add({ targets: lights, alpha: '*=0.85', duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const cover = (v: { cx: number; cy: number; w: number; h: number }) => {
    const k = Math.max(v.w / bg.width, (v.h * (1 + lift)) / bg.height);
    bg.setPosition(v.cx, v.cy - (v.h * lift) / 2).setScale(k);
    dim.setPosition(v.cx, v.cy).setSize(v.w + 8, v.h + 8);
    const lx = bg.x + (spot.bulbX - bg.width / 2) * k;
    const ly = bg.y + (spot.bulbY - bg.height / 2) * k;
    lights.forEach((l, i) => l.setPosition(lx, ly + (i ? 0 : spot.h * k * 1.2)).setScale(k * (i ? 1.4 : 7)));
  };
  cover(keepFitted(scene, cover));
  return true;
}

/** Фон мира со скином лампы: копия картинки с перекрашенным абажуром (одна на мир и скин). */
function lampBgKey(scene: Phaser.Scene, world: WorldId, lamp: string): string {
  const base = artKey(ART.levelBg(world));
  if (!LAMP_LOOK[lamp]?.shade) return base;
  const key = `${base}#${lamp}`;
  if (scene.textures.exists(key)) return key;
  const img = source(scene, ART.levelBg(world));
  const t = scene.textures.createCanvas(key, img.width, img.height)!;
  const ctx = t.getContext();
  ctx.drawImage(img, 0, 0);
  // Координаты лампы сняты с картинки 864 × 1536 — на другом размере пересчитываются.
  const k = img.width / 864;
  const r = LAMP_ON_BG[world];
  paintLampShade(ctx, Math.round(r.x * k), Math.round(r.y * k), Math.round(r.w * k), Math.round(r.h * k), lamp);
  t.refresh();
  return key;
}

/** Часть стеллажа (картинка) со скином стеллажа: перекрашенная копия (одна на картинку и скин). */
function rackKey(scene: Phaser.Scene, name: string, skin = equipped('rack')): string {
  const base = artKey(name);
  if (skin === 'rack-steel') return base;
  const key = `${base}#${skin}`;
  if (scene.textures.exists(key)) return key;
  const img = source(scene, name);
  const t = scene.textures.createCanvas(key, img.width, img.height)!;
  t.getContext().drawImage(img, 0, 0);
  paintRack(t.getContext(), img.width, img.height, skin);
  t.refresh();
  return key;
}

/** Образец стеллажа для магазина: кусок полки между двумя стойками (только картинками; нет — null). */
export function rackSample(scene: Phaser.Scene, skin: string, w: number, h: number): Phaser.GameObjects.Container | null {
  const parts = [ART.rack.postL, ART.rack.postR, ART.rack.shelf];
  if (!parts.every((n) => hasArt(scene, n))) return null;
  const c = scene.add.container(0, 0);
  const pw = Math.round(w * 0.11);
  c.add(scene.add.image(-w / 2 + pw / 2, 0, rackKey(scene, ART.rack.postL, skin)).setDisplaySize(pw, h));
  c.add(scene.add.image(w / 2 - pw / 2, 0, rackKey(scene, ART.rack.postR, skin)).setDisplaySize(pw, h));
  for (const y of [-h * 0.18, h * 0.3]) c.add(scene.add.image(0, y, rackKey(scene, ART.rack.shelf, skin)).setDisplaySize(w, h * 0.16));
  return c;
}

/** Образец лампы для магазина: абажур с фона «Гаража» со скином и свет. Нет картинки — null. */
export function lampSample(scene: Phaser.Scene, skin: string, size: number): Phaser.GameObjects.Container | null {
  if (!hasArt(scene, ART.levelBg('garage'))) return null;
  // Вырезка — на своём холсте: кадр, добавленный к общей текстуре фона, Phaser сделал бы её кадром по умолчанию.
  const sample = `lamp-sample-${skin}`;
  if (!scene.textures.exists(sample)) {
    const src = scene.textures.get(lampBgKey(scene, 'garage', skin)).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const r = LAMP_ON_BG.garage;
    const k = src.width / 864;
    const [x, y, w, h] = [r.x, r.y, r.w, r.h].map((v) => Math.round(v * k));
    const t = scene.textures.createCanvas(sample, w, h)!;
    t.getContext().drawImage(src, x, y, w, h, 0, 0, w, h);
    t.refresh();
  }
  const c = scene.add.container(0, 0);
  const img = scene.add.image(0, 0, sample);
  img.setScale(size / Math.max(img.width, img.height));
  const light = LAMP_LOOK[skin]?.light ?? 0xffc46b;
  // Свет — поверх, у лампочки (картинка непрозрачная).
  const r = LAMP_ON_BG.garage;
  const by = ((r.bulbY - r.y) / r.h - 0.5) * img.displayHeight;
  c.add(img);
  c.add(scene.add.image(0, by, 'glow').setTint(light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.9).setDisplaySize(size * 0.6, size * 0.6));
  return c;
}

// ── Стеллаж ────────────────────────────────────────────────────────────────────────────────────────────────────

export type Plank = Phaser.GameObjects.Graphics | Phaser.GameObjects.Image;

/** Высота стальной полки в единицах поля от размера детали. */
const shelfH = (piece: number) => Math.round(piece * 0.3);

/**
 * Стеллаж: стальные стойки слева и справа (растянуты по высоте), стальные полки (по ширине, с наклоном к упору),
 * жёлтые бирки с номерами полок сверху вниз. Нет картинок — фанерный щит и деревянные доски (garage.ts).
 * Возвращает доски по полкам — их пружинит GameScene.
 */
export function addRack(scene: Phaser.Scene, L: BoardLayout, depth = 0, tags = true): Plank[] {
  const parts = [ART.rack.postL, ART.rack.postR, ART.rack.shelf];
  if (!parts.every((n) => hasArt(scene, n))) {
    drawRack(scene.add.graphics().setDepth(depth), L);
    return L.shelves.map((box) => {
      const g = scene.add.graphics().setDepth(depth + 1);
      drawPlank(g, box.right - box.left, Math.round(L.piece * 0.42));
      return g.setPosition(box.x, box.baseY).setRotation(SHELF_TILT);
    });
  }
  const top = L.rackTop - 6;
  const h = L.rackBottom - top + 10;
  const postW = POST + 12;
  const sh = shelfH(L.piece);
  // Правая стойка — за местом, куда выдвигается взятая группа (pull): группа её не задевает.
  const right = L.shelves[0].right + L.pull;
  // Стойки — за полками (полки лежат на них).
  scene.add.image(L.rackLeft + POST / 2, top, rackKey(scene, ART.rack.postL)).setOrigin(0.5, 0).setDisplaySize(postW, h).setDepth(depth);
  scene.add.image(right + POST / 2, top, rackKey(scene, ART.rack.postR)).setOrigin(0.5, 0).setDisplaySize(postW, h).setDepth(depth);
  const planks = L.shelves.map((box) => {
    const w = right - box.left + POST + 8;
    // Верх полки — линия, на которой стоят детали (baseY), центр — посередине между стойками.
    return scene.add
      .image(box.left - POST / 2 + w / 2 - 4, box.baseY, rackKey(scene, ART.rack.shelf))
      .setOrigin(0.5, 0.12)
      .setDisplaySize(w, sh)
      .setRotation(SHELF_TILT)
      .setDepth(depth + 1);
  });
  if (tags && hasArt(scene, ART.rack.tag)) {
    L.shelves.forEach((box, i) => {
      const tw = Math.max(96, Math.round(L.piece * 0.62));
      const tx = L.rackLeft + tw * 0.42;
      const ty = box.baseY + sh * 0.9;
      scene.add.image(tx, ty, artKey(ART.rack.tag)).setDisplaySize(tw, tw * 0.62).setDepth(depth + 2);
      scene.add
        .text(tx + tw * 0.08, ty + 1, String(i + 1), { fontFamily: FONT, fontSize: `${Math.round(tw * 0.36)}px`, color: '#3a2508' })
        .setOrigin(0.5)
        .setDepth(depth + 3);
    });
  }
  return planks;
}

// ── Спидометр ──────────────────────────────────────────────────────────────────────────────────────────────────

/** Центр циферблата и радиус шкалы в картинке props/speedometer (360×360). */
const GAUGE = { size: 360, cx: 180, cy: 178, face: 138, hub: 34 };

/**
 * Циферблат без нарисованной стрелки (стрелку рисует игра — она показывает, сколько ходов осталось): нижняя левая
 * четверть шкалы, где лежит стрелка, — зеркало нижней правой, хвостик стрелки у центра — зеркало левой половины.
 * Возвращает ключ текстуры или null (картинки нет).
 */
export function gaugeFace(scene: Phaser.Scene): string | null {
  const name = ART.props.speedometer;
  if (!hasArt(scene, name)) return null;
  const key = 'art-gauge-face';
  if (scene.textures.exists(key)) return key;
  const img = source(scene, name);
  const { size, cx, cy, face, hub } = GAUGE;
  const k = img.width / size;
  const tex = scene.textures.createCanvas(key, img.width, img.height)!;
  const ctx = tex.getContext();
  ctx.drawImage(img, 0, 0);
  const mirror = (clip: () => void) => {
    ctx.save();
    ctx.beginPath();
    clip();
    ctx.clip();
    ctx.translate(2 * cx * k, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  };
  // Нижняя левая четверть шкалы.
  mirror(() => {
    ctx.moveTo(cx * k, cy * k);
    ctx.arc(cx * k, cy * k, face * k, Math.PI / 2, Math.PI);
    ctx.closePath();
  });
  // Хвостик стрелки вокруг центра (правая половина у оси).
  mirror(() => ctx.rect(cx * k, (cy - hub) * k, hub * k, hub * 2 * k));
  tex.refresh();
  return key;
}

/** Размер циферблата-картинки на экране уровня (диаметр с ободом, в единицах поля при масштабе 1). */
export const GAUGE_ART_D = 216;
/** Радиус шкалы на экране (под стрелку) при этом диаметре. */
export const gaugeArtR = () => (GAUGE.face / GAUGE.size) * GAUGE_ART_D;

// ── Бланк заказа ───────────────────────────────────────────────────────────────────────────────────────────────

/** Части картинки props/clipboard (265×384): доска, бумага, зажим. */
const CLIP = { w: 265, h: 384, top: 10, sideL: 56, sideR: 210, col: 214, clipX0: 56, clipX1: 210, clipY1: 100, paperTop: 76 };

/**
 * Планшет заказа шириной w и высотой h (единицы поля): края доски — как в картинке, середина растянута по ширине
 * (линейки бумаги горизонтальные — растягиваются без искажений), зажим — посередине в своих пропорциях, низ листа
 * плавно обрезан. Возвращает ключ текстуры и где на ней начинается бумага, или null.
 */
export function clipboardTexture(scene: Phaser.Scene, w: number, h: number): { key: string; paperTop: number } | null {
  const name = ART.props.clipboard;
  if (!hasArt(scene, name)) return null;
  const img = source(scene, name);
  const k = img.width / CLIP.w;
  const s = 1.25;
  const key = `art-clipboard-${w}x${h}`;
  const paperTop = (CLIP.paperTop - CLIP.top) * s;
  if (scene.textures.exists(key)) return { key, paperTop };
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  const srcH = h / s;
  const part = (sx0: number, sx1: number, dx0: number, dx1: number) =>
    ctx.drawImage(img, sx0 * k, CLIP.top * k, (sx1 - sx0) * k, srcH * k, dx0, 0, dx1 - dx0, h);
  const lw = CLIP.sideL * s;
  const rw = (CLIP.w - CLIP.sideR) * s;
  part(0, CLIP.sideL, 0, lw);
  part(CLIP.col, CLIP.col + 4, lw - 1, w - rw + 1);
  part(CLIP.sideR, CLIP.w, w - rw, w);
  // Зажим — по центру, своих пропорций.
  const cw = (CLIP.clipX1 - CLIP.clipX0) * s;
  ctx.drawImage(img, CLIP.clipX0 * k, CLIP.top * k, (CLIP.clipX1 - CLIP.clipX0) * k, (CLIP.clipY1 - CLIP.top) * k, w / 2 - cw / 2, 0, cw, (CLIP.clipY1 - CLIP.top) * s);
  // Низ листа уходит в прозрачность.
  const fade = Math.min(70, h * 0.25);
  ctx.globalCompositeOperation = 'destination-out';
  const g = ctx.createLinearGradient(0, h - fade, 0, h);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, h - fade, w, fade);
  ctx.globalCompositeOperation = 'source-over';
  tex.refresh();
  return { key, paperTop };
}
