// Интерфейс картинками (этап 10В.5): плашки окон, карточек, кнопок, вкладок, счётчиков и полос — картинки ui/
// (описание — public/art/README2.md). Растягиваемые — через Phaser NineSlice с отступами по заклёпкам; 3-slice
// (кнопки, плашка счётчика, полосы, лента заголовка) тянется только по ширине, высота — масштабом картинки.
// NineSlice работает только в WebGL: на Canvas, при `?art=code` и после отката — прежняя графика в коде.

import Phaser from 'phaser';
import { artKey, artOn, hasArt } from './art';

import { BUBBLE, SLICE, sliceSize, UI_ART, type UiName } from './uiSlice';

export { SLICE, sliceSize, UI_ART, type UiName };

/** Картинка интерфейса есть и её можно показать (режим картинок, файл загружен, WebGL для NineSlice). */
export function uiOn(scene: Phaser.Scene, name: UiName): boolean {
  return artOn() && scene.game.renderer.type === Phaser.WEBGL && hasArt(scene, UI_ART[name]);
}

export type Plate = Phaser.GameObjects.NineSlice & {
  resize: (w: number, h: number) => Plate;
};

/** Плашка name размером w × h с центром (x, y); resize — поменять размер на месте. */
export function plate(scene: Phaser.Scene, name: UiName, x: number, y: number, w: number, h: number, k = 1): Plate {
  const spec = SLICE[name]!;
  const [l, r, t, b] = spec.inset;
  const s = sliceSize(spec, w, h, k);
  const ns = scene.add.nineslice(x, y, artKey(UI_ART[name]), undefined, s.sw, s.sh, l, r, t, b) as Plate;
  ns.setScale(s.sx, s.sy);
  ns.resize = (nw: number, nh: number) => {
    const z = sliceSize(spec, nw, nh, k);
    ns.setSize(z.sw, z.sh);
    ns.setScale(z.sx, z.sy);
    return ns;
  };
  return ns;
}

/** Картинка без растяжения (круглые кнопки, бейдж, вкладки, выключатели), вписанная в w × h. */
export function uiImage(scene: Phaser.Scene, name: UiName, x: number, y: number, w: number, h = w): Phaser.GameObjects.Image {
  const img = scene.add.image(x, y, artKey(UI_ART[name]));
  return img.setScale(Math.min(w / img.width, h / img.height));
}

/**
 * Полоса прогресса картинками (репутация, загрузка): рамка progress_frame и заполнение progress_fill внутри,
 * обрезанное по доле. Возвращает контейнер с set(доля).
 */
export function progressBar(scene: Phaser.Scene, x: number, y: number, w: number, h: number) {
  const c = scene.add.container(x, y) as Phaser.GameObjects.Container & {
    set: (f: number) => void;
  };
  const frame = plate(scene, 'progressFrame', 0, 0, w, h);
  // Рамка непрозрачная (тёмный жёлоб внутри) — заполнение лежит поверх жёлоба, между заклёпками на концах.
  const fh = h * 0.46;
  const fy = -h * 0.08;
  const inner = w - h * 1.2;
  // У NineSlice точка привязки — центр: заполнение двигаем так, чтобы левый край стоял на месте.
  const fill = plate(scene, 'progressFill', 0, fy, inner, fh);
  c.add([frame, fill]);
  c.set = (f: number) => {
    const v = Math.max(0, Math.min(1, f));
    fill.setVisible(v > 0);
    if (v <= 0) return;
    // Заполнение не уже своих закруглённых концов.
    const fw = Math.max(fh * 0.6, inner * v);
    fill.resize(fw, fh).setX(-inner / 2 + fw / 2);
  };
  return c;
}

/**
 * Карточка в окне (10В.5): panel_small через 9-slice, углы в масштабе k (у низких карточек — меньше).
 * null — картинок нет (рисуй как раньше). Подсветку (рамка «сегодня», «готово») кладут поверх графикой.
 */
export function card(scene: Phaser.Scene, x: number, y: number, w: number, h: number, k = 0.55): Plate | null {
  return uiOn(scene, 'panelSmall') ? plate(scene, 'panelSmall', x, y, w, h, k) : null;
}

/**
 * Облачко енота картинкой (10В.5): тело w × h с центром (cx, cy), хвостик — у левого края (flipX — у правого),
 * вниз (up — вверх, картинка отражена). null — картинки нет. tip — кончик хвостика (к нему подводят пунктир).
 */
export function bubble(scene: Phaser.Scene, cx: number, cy: number, w: number, h: number, o: { flipX?: boolean; up?: boolean; k?: number } = {}) {
  if (!uiOn(scene, 'bubble')) return null;
  const spec = SLICE.bubble!;
  const k = o.k ?? 0.5;
  const tail = spec.h - BUBBLE.body;
  const s0 = sliceSize(spec, w, h + tail * k, k).sy;
  const full = h + tail * s0;
  const pl = plate(scene, 'bubble', cx, o.up ? cy + h / 2 - full / 2 : cy - h / 2 + full / 2, w, full, k);
  pl.setScale(o.flipX ? -pl.scaleX : pl.scaleX, o.up ? -pl.scaleY : pl.scaleY);
  const s = Math.abs(pl.scaleY);
  const dy = (spec.h - BUBBLE.tipY) * s;
  const tip = {
    x: o.flipX ? cx + w / 2 - BUBBLE.tipX * s : cx - w / 2 + BUBBLE.tipX * s,
    y: o.up ? cy + h / 2 - full + dy : cy - h / 2 + full - dy,
  };
  return { plate: pl, tip };
}

/**
 * Выключатель картинкой (10В.5): toggle_on / toggle_off шириной w, тап переключает. null — картинок нет (тогда
 * кнопка-значок, как раньше). on() — текущее состояние, flip() — переключить.
 */
export function toggleSwitch(scene: Phaser.Scene, w: number, on: () => boolean, flip: () => void) {
  if (!uiOn(scene, 'toggleOn') || !uiOn(scene, 'toggleOff')) return null;
  const img = uiImage(scene, on() ? 'toggleOn' : 'toggleOff', 0, 0, w, w);
  const show = () => {
    img.setTexture(artKey(UI_ART[on() ? 'toggleOn' : 'toggleOff']));
    img.setScale(w / img.width);
  };
  show();
  img.setInteractive({ useHandCursor: true });
  img.on('pointerup', () => {
    flip();
    show();
  });
  return img;
}
