// Экран уровня картинками (этап 10Б.2, образец — public/art/preview_level.png): фон мира с затемнением,
// стальной стеллаж (стойки по высоте, полки по ширине, жёлтые бирки с номерами), детали, бланк-планшет,
// спидометр со своей стрелкой. Картинки нет или режим `code` — прежняя графика в коде (garage.ts, parts.ts).

import Phaser from 'phaser';
import { COLORS, MAX_RANK } from '../core/types';
import { code } from '../core/pieces';
import type { WorldId } from '../levels/worlds';
import { ART, artKey, hasArt, onArtFallback } from './art';
import { drawPiece, PIECE_TEX } from './parts';
import { drawPlank, drawRack } from './garage';
import { type BoardLayout, POST, SHELF_TILT } from './layout';
import { FONT } from './theme';
import { keepFitted } from './viewport';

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

/** Обычные детали (цвет × уровень): текстуры `piece-<код>`. */
function eachPiece(fn: (key: string, color: string, rank: number) => void) {
  for (const c of COLORS) for (let r = 1; r <= MAX_RANK; r++) fn(`piece-${code(c, r as 1 | 2 | 3)}`, c, r);
}

let piecesFromArt = false;
let hooked = false;

/**
 * Детали картинками: те же текстуры `piece-*`, поэтому картинки сразу и на полках, и в бланке, и в лотке, и в
 * карточках правил. Звать после загрузки (PreloadScene). Откат на графику в коде — текстуры перерисовываются кодом.
 */
export function applyPieceArt(scene: Phaser.Scene) {
  eachPiece((key, c, r) => {
    const name = ART.piece(c, r);
    if (!hasArt(scene, name)) return;
    const img = source(scene, name);
    redraw(scene, key, (ctx) => drawArtPiece(ctx, img));
    piecesFromArt = true;
  });
  if (hooked) return;
  hooked = true;
  onArtFallback(() => {
    if (!piecesFromArt) return;
    piecesFromArt = false;
    eachPiece((key, c, r) =>
      redraw(scene, key, (ctx) => {
        ctx.clearRect(0, 0, PIECE_TEX, PIECE_TEX);
        drawPiece(ctx, c, r);
      }),
    );
  });
}

// ── Фон уровня ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Затемнение фона: детали читаются первыми. */
export const BG_DIM = 0.25;

/** Фон мира на весь экран (по размеру видимой области, без полос) с затемнением; нет картинки — false. */
export function addLevelBackground(scene: Phaser.Scene, world: WorldId): boolean {
  const name = ART.levelBg(world);
  if (!hasArt(scene, name)) return false;
  const bg = scene.add.image(0, 0, artKey(name)).setDepth(-100);
  const dim = scene.add.rectangle(0, 0, 10, 10, 0x000000, BG_DIM).setDepth(-99);
  const cover = (v: { cx: number; cy: number; w: number; h: number }) => {
    const k = Math.max(v.w / bg.width, v.h / bg.height);
    bg.setPosition(v.cx, v.cy).setScale(k);
    dim.setPosition(v.cx, v.cy).setSize(v.w + 8, v.h + 8);
  };
  cover(keepFitted(scene, cover));
  return true;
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
  scene.add.image(L.rackLeft + POST / 2, top, artKey(ART.rack.postL)).setOrigin(0.5, 0).setDisplaySize(postW, h).setDepth(depth);
  scene.add.image(right + POST / 2, top, artKey(ART.rack.postR)).setOrigin(0.5, 0).setDisplaySize(postW, h).setDepth(depth);
  const planks = L.shelves.map((box) => {
    const w = right - box.left + POST + 8;
    // Верх полки — линия, на которой стоят детали (baseY), центр — посередине между стойками.
    return scene.add
      .image(box.left - POST / 2 + w / 2 - 4, box.baseY, artKey(ART.rack.shelf))
      .setOrigin(0.5, 0.12)
      .setDisplaySize(w, sh)
      .setRotation(SHELF_TILT)
      .setDepth(depth + 1);
  });
  if (tags && hasArt(scene, ART.rack.tag)) {
    L.shelves.forEach((box, i) => {
      const tw = Math.max(64, Math.round(L.piece * 0.62));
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
