// Трасса картинками (этап 10Б.4): кружки на нарисованной дороге, y прежний, x — в пределах дороги картинки.
import { describe, expect, it } from 'vitest';
import { artMapLayout, bandAt, roadCutMatches, roadCutRow, roadSrcX, tileRoadSrcX, TILE_SRC, trackBands, trackRoadX, TRACK_ROAD, TRACK_SRC, TRACK_TILE } from '../src/ui/artTrack';
import { mapLayout, type Zone } from '../src/ui/mapLayout';
import { W } from '../src/ui/theme';

const ZONES: Zone[] = ['garage', 'scrapyard', 'factory'];
const layout = mapLayout(90, [30, 60]);

describe('трасса картинками', () => {
  it('ось дороги каждого мира — сверху вниз, в средней части картинки, верх и низ стыкуются', () => {
    for (const z of ZONES) {
      const pts = TRACK_ROAD[z];
      expect(pts[0][0]).toBe(0);
      expect(pts[pts.length - 1][0]).toBe(TRACK_SRC.h);
      for (let i = 1; i < pts.length; i++) expect(pts[i][0]).toBeGreaterThan(pts[i - 1][0]);
      for (const [, x] of pts) expect(Math.abs(x - TRACK_SRC.w / 2)).toBeLessThan(TRACK_SRC.w * 0.2);
      expect(Math.abs(roadSrcX(z, 0) - roadSrcX(z, TRACK_SRC.h))).toBeLessThan(80);
    }
  });

  it('участки миров идут от низа карты вверх и не перекрываются; ворота — на границах', () => {
    const bands = trackBands(layout, ZONES);
    expect(bands.map((b) => b.zone)).toEqual(ZONES);
    for (let i = 1; i < bands.length; i++) expect(bands[i].bottom).toBe(bands[i - 1].top);
    expect(bands.slice(1).map((b) => b.bottom)).toEqual(layout.gates);
  });

  it('кружки: y прежний, x на оси дороги своего мира, в пределах поля', () => {
    const art = artMapLayout(layout, ZONES);
    art.pos.forEach((p, i) => {
      expect(p.y).toBe(layout.pos[i].y);
      const band = bandAt(art.bands, p.y);
      expect(band.zone).toBe(ZONES[Math.floor(i / 30)]);
      expect(p.x).toBeCloseTo(trackRoadX(band, p.y));
      expect(p.x).toBeGreaterThan(W * 0.3);
      expect(p.x).toBeLessThan(W * 0.7);
    });
    expect(art.gateX).toHaveLength(layout.gates.length);
  });

  it('плитки повторяются по вертикали: через высоту плитки x тот же', () => {
    const band = trackBands(layout, ZONES)[0];
    const y = band.bottom - 500;
    expect(trackRoadX(band, y - TRACK_TILE)).toBeCloseTo(trackRoadX(band, y));
  });
});

describe('склейка плитки трассы', () => {
  it('ось дороги на шве плитки непрерывна: снизу плитки и сверху следующей x почти тот же', () => {
    for (const z of ZONES) {
      // Низ плитки (строка TILE_SRC.h − 1) продолжается верхом следующей (строка 0) — это одна и та же дорога.
      expect(Math.abs(tileRoadSrcX(z, TILE_SRC.h - 1) - tileRoadSrcX(z, 0))).toBeLessThan(4);
      // На разрезе перекрытия x нижнего и верхнего края совпадают («Свалка» — нет: там разрез ищет место сам).
      const r = roadCutRow(z);
      const d = Math.abs(roadSrcX(z, TILE_SRC.h + r) - roadSrcX(z, r));
      expect(roadCutMatches(z)).toBe(d < 12);
      expect(d).toBeLessThan(z === 'scrapyard' ? 40 : 12);
    }
  });
});
