// Плашки интерфейса картинками (этап 10В.5) — чистая часть без Phaser (тест tests/uiArt.test.ts): имена картинок ui/,
// отступы растяжения по заклёпкам (public/art/README2.md) и расчёт размера NineSlice.

export const UI_ART = {
  panelLarge: 'ui/panel_large',
  panelSmall: 'ui/panel_small',
  slot: 'ui/slot',
  tabbar: 'ui/tabbar',
  progressFrame: 'ui/progress_frame',
  progressFill: 'ui/progress_fill',
  pill: 'ui/pill',
  buttonYellow: 'ui/button_yellow',
  buttonYellowPressed: 'ui/button_yellow_pressed',
  buttonSteel: 'ui/button_steel',
  buttonRound: 'ui/button_round',
  buttonClose: 'ui/button_close',
  badge: 'ui/badge',
  tabActive: 'ui/tab_active',
  tabIdle: 'ui/tab_idle',
  toggleOn: 'ui/toggle_on',
  toggleOff: 'ui/toggle_off',
  ribbon: 'ui/ribbon',
  bubble: 'ui/bubble',
} as const;
export type UiName = keyof typeof UI_ART;

/** Размер файла и отступы растяжения (лево, право, верх, низ) в пикселях файла; верх и низ 0 — 3-slice. */
export interface SliceSpec {
  w: number;
  h: number;
  inset: readonly [number, number, number, number];
}
export const SLICE: Partial<Record<UiName, SliceSpec>> = {
  panelLarge: { w: 768, h: 415, inset: [56, 56, 50, 50] },
  panelSmall: { w: 535, h: 426, inset: [56, 56, 54, 54] },
  slot: { w: 316, h: 303, inset: [48, 48, 48, 48] },
  tabbar: { w: 768, h: 104, inset: [24, 24, 22, 30] },
  // Хвостик (x 44…112 файла) — в левом нижнем углу: левый отступ шире, чем в README2 (40), иначе хвостик тянется.
  bubble: { w: 572, h: 278, inset: [120, 40, 36, 70] },
  progressFrame: { w: 768, h: 73, inset: [46, 46, 0, 0] },
  progressFill: { w: 768, h: 50, inset: [14, 14, 0, 0] },
  pill: { w: 471, h: 187, inset: [93, 93, 0, 0] },
  buttonYellow: { w: 512, h: 194, inset: [40, 40, 0, 0] },
  buttonYellowPressed: { w: 512, h: 183, inset: [40, 40, 0, 0] },
  buttonSteel: { w: 494, h: 193, inset: [40, 40, 0, 0] },
  ribbon: { w: 768, h: 161, inset: [70, 70, 0, 0] },
};

/**
 * Как растянуть плашку на w × h единиц игры (чистая функция, тест tests/uiArt.test.ts): размер NineSlice в пикселях
 * файла (sw × sh) и масштаб. 3-slice — масштаб по высоте (концы не искажаются), 9-slice — углы в масштабе k
 * (меньше, если плашка не вмещает углы). Плашка уже своих концов — концы сжимаются по ширине (scaleX меньше scaleY).
 */
export function sliceSize(spec: SliceSpec, w: number, h: number, k = 1): { sw: number; sh: number; sx: number; sy: number } {
  const [l, r, t, b] = spec.inset;
  if (t === 0 && b === 0) {
    const s = h / spec.h;
    const sw = Math.max(l + r, w / s);
    return { sw, sh: spec.h, sx: w / sw, sy: s };
  }
  const s = Math.min(k, w / (l + r), h / (t + b));
  return { sw: w / s, sh: h / s, sx: s, sy: s };
}

/** Облачко: тело — до y 222 файла, кончик хвостика — (45, 265). */
export const BUBBLE = { body: 222, tipX: 45, tipY: 265 } as const;
