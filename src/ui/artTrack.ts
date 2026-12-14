// Трасса в рисованной графике (этап 10Б.4) — чистые функции без Phaser, с тестом (tests/artTrack.test.ts).
// Фон мира — картинка map/track_<мир> (864×1536) с нарисованной извилистой дорогой; из неё склеивается бесшовная
// плитка (trackLoop.ts: перекрытие LOOP_X по ширине и LOOP_Y по высоте), плитки идут вверх от нижнего края участка
// мира и по бокам для широкого экрана. Боксы уровней стоят на нарисованной дороге: x кружка берётся с её осевой линии,
// y — прежний (mapLayout), поэтому прокрутка, ворота и тесты раскладки не меняются.

import type { MapLayout, Zone } from './mapLayout';
import { W } from './theme';

/** Размер картинки фона трассы. */
export const TRACK_SRC = { w: 864, h: 1536 };
/** Картинка растянута на ширину поля 1080 (масштаб 1,25). */
export const TRACK_SCALE = W / TRACK_SRC.w;
/** Перекрытие краёв при склейке плитки (пикселей картинки): по ширине и по высоте. */
export const LOOP_X = 96;
export const LOOP_Y = 320;
/** Плитка в пикселях картинки и в единицах раскладки (по высоте — шаг повтора 1520, по ширине — 960). */
export const TILE_SRC = { w: TRACK_SRC.w - LOOP_X, h: TRACK_SRC.h - LOOP_Y };
export const TRACK_TILE = TILE_SRC.h * TRACK_SCALE;
export const TRACK_TILE_W = TILE_SRC.w * TRACK_SCALE;
/** Сдвиг плитки по ширине (loopX): столбец картинки x — столбец плитки x − TILE_SHIFT. */
export const TILE_SHIFT = Math.floor(LOOP_X / 2);

/**
 * Осевая линия нарисованной дороги: [y, x] в пикселях картинки сверху вниз (сняты вручную по краям дороги).
 * Верх и низ картинки почти совпадают по x — плитки стыкуются, шов прикрыт затемнением.
 */
export const TRACK_ROAD: Record<Zone, readonly (readonly [number, number])[]> = {
  garage: [
    [0, 513],
    [144, 482],
    [288, 428],
    [432, 405],
    [576, 432],
    [720, 468],
    [864, 472],
    [1008, 405],
    [1152, 378],
    [1296, 414],
    [1440, 486],
    [1536, 520],
  ],
  scrapyard: [
    [0, 477],
    [126, 522],
    [252, 553],
    [396, 526],
    [522, 475],
    [648, 455],
    [774, 430],
    [900, 410],
    [1044, 400],
    [1170, 432],
    [1296, 459],
    [1422, 446],
    [1536, 440],
  ],
  factory: [
    [0, 468],
    [108, 446],
    [234, 396],
    [360, 382],
    [486, 405],
    [612, 396],
    [738, 432],
    [864, 486],
    [990, 472],
    [1116, 423],
    [1242, 427],
    [1368, 463],
    [1536, 477],
  ],
};

/** x оси дороги (в пикселях картинки) на высоте py картинки: по отрезкам между точками. */
export function roadSrcX(zone: Zone, py: number): number {
  const pts = TRACK_ROAD[zone];
  const y = Math.min(Math.max(py, 0), TRACK_SRC.h);
  let i = 0;
  while (i < pts.length - 2 && pts[i + 1][0] < y) i++;
  const [y0, x0] = pts[i];
  const [y1, x1] = pts[i + 1];
  return x0 + ((y - y0) / (y1 - y0 || 1)) * (x1 - x0);
}

/**
 * Строка перекрытия, где нарисованная дорога нижнего края (строки TILE_SRC.h + r) и верхнего (строки r) совпадает
 * по x: здесь разрез склейки проходит через дорогу (loopY держит его там), и ось дороги переходит с одного края на
 * другой без скачка.
 */
export function roadCutRow(zone: Zone): number {
  let best = LOOP_Y / 2;
  let diff = Infinity;
  for (let r = 16; r < LOOP_Y - 16; r++) {
    const d = Math.abs(roadSrcX(zone, TILE_SRC.h + r) - roadSrcX(zone, r));
    if (d < diff) (diff = d), (best = r);
  }
  return best;
}

/** Держать ли разрез на дороге: только если дорога краёв где-то совпадает (у «Свалки» края расходятся на ~37 px). */
export function roadCutMatches(zone: Zone): boolean {
  const r = roadCutRow(zone);
  return Math.abs(roadSrcX(zone, TILE_SRC.h + r) - roadSrcX(zone, r)) < 12;
}

/** x оси дороги (в пикселях картинки) на строке py плитки: в верхней полосе перекрытия над разрезом — нижний край. */
export function tileRoadSrcX(zone: Zone, py: number): number {
  return py < roadCutRow(zone) ? roadSrcX(zone, TILE_SRC.h + py) : roadSrcX(zone, py);
}

/** Участок мира на карте: нижний и верхний край (y растёт вниз). */
export interface TrackBand {
  zone: Zone;
  bottom: number;
  top: number;
}

/** Участки миров: от нижнего края карты до первых ворот, между воротами, от последних ворот до верха. */
export function trackBands(layout: MapLayout, zones: readonly Zone[]): TrackBand[] {
  const edges = [layout.height + 600, ...layout.gates, -600];
  return zones.map((zone, k) => ({ zone, bottom: edges[k], top: edges[k + 1] }));
}

/** x оси дороги на карте на высоте y внутри участка: плитки идут вверх от нижнего края участка. */
export function trackRoadX(band: TrackBand, y: number): number {
  const d = band.bottom - y;
  const inTile = d - Math.floor(d / TRACK_TILE) * TRACK_TILE;
  const py = (1 - inTile / TRACK_TILE) * TILE_SRC.h;
  return W / 2 + (tileRoadSrcX(band.zone, py) - TRACK_SRC.w / 2) * TRACK_SCALE;
}

/** Участок, в котором лежит y (на воротах — нижний). */
export function bandAt(bands: readonly TrackBand[], y: number): TrackBand {
  return bands.find((b) => y <= b.bottom && y > b.top) ?? bands[bands.length - 1];
}

/**
 * Раскладка трассы для картинок: кружки на нарисованной дороге (x с её оси, y прежний).
 * zones — по участкам: мир каждого участка от нижнего края карты вверх.
 */
export function artMapLayout(layout: MapLayout, zones: readonly Zone[]): MapLayout & { bands: TrackBand[]; gateX: number[] } {
  const bands = trackBands(layout, zones);
  const pos = layout.pos.map((p) => ({ x: trackRoadX(bandAt(bands, p.y), p.y), y: p.y }));
  const gateX = layout.gates.map((gy) => trackRoadX(bandAt(bands, gy), gy));
  return { ...layout, pos, bands, gateX };
}
