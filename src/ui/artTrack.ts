// Трасса в рисованной графике (этап 10Б.4) — чистые функции без Phaser, с тестом (tests/artTrack.test.ts).
// Фон мира — картинка map/track_<мир> (864×1536) с нарисованной извилистой дорогой; она повторяется по вертикали
// от нижнего края участка мира. Боксы уровней стоят на нарисованной дороге: x кружка берётся с её осевой линии,
// y — прежний (mapLayout), поэтому прокрутка, ворота и тесты раскладки не меняются.

import type { MapLayout, Zone } from './mapLayout';
import { W } from './theme';

/** Размер картинки фона трассы. */
export const TRACK_SRC = { w: 864, h: 1536 };
/** Картинка растянута на ширину поля 1080: плитка — 1080 × 1920 единиц раскладки. */
export const TRACK_SCALE = W / TRACK_SRC.w;
export const TRACK_TILE = TRACK_SRC.h * TRACK_SCALE;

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
  const py = (1 - inTile / TRACK_TILE) * TRACK_SRC.h;
  return W / 2 + (roadSrcX(band.zone, py) - TRACK_SRC.w / 2) * TRACK_SCALE;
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
