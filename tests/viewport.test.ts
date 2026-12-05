// Безопасная зона и подгонка текста (перенесено из Glowtrail).
import { describe, expect, it } from 'vitest';
import { boundsChanged, computeView, edgeRows, stretchBounds } from '../src/ui/viewport';
import { fitLines, wrapLines } from '../src/ui/UIText';
import { H, W } from '../src/ui/theme';

const none = { top: 0, right: 0, bottom: 0, left: 0 };

describe('computeView — раскладка 1080×1920 в безопасной зоне', () => {
  it('ровно 9:16 без выреза — как раньше, масштаб 1', () => {
    const v = computeView(W, H, none);
    expect(v).toMatchObject({ x: 0, y: 0, w: W, h: H, zoom: 1, cx: W / 2, cy: H / 2 });
  });

  it('высокий экран (iPhone): раскладка по центру, сверху и снизу — фон, без полос', () => {
    const v = computeView(1080, 2337, none); // 19.5:9
    expect(v.zoom).toBe(1);
    expect(v.w).toBe(1080);
    expect(v.h).toBeCloseTo(2337);
    expect(v.y).toBeCloseTo(-(2337 - H) / 2); // фон рисуется выше раскладки
    expect(v.y + v.h).toBeCloseTo(H + (2337 - H) / 2);
  });

  it('вырез и полоска «домой»: раскладка не заходит в небезопасную зону', () => {
    const ins = { top: 160, right: 0, bottom: 100, left: 0 };
    const gameH = 2337;
    const v = computeView(1080, gameH, ins);
    // Экранная координата верха раскладки: (0 - v.y) * zoom
    const layoutTop = (0 - v.y) * v.zoom;
    const layoutBottom = (H - v.y) * v.zoom;
    expect(layoutTop).toBeGreaterThanOrEqual(ins.top - 0.01);
    expect(layoutBottom).toBeLessThanOrEqual(gameH - ins.bottom + 0.01);
  });

  it('широкий экран (компьютер): уменьшаем по высоте, по бокам — фон', () => {
    const v = computeView(3000, 1500, none);
    expect(v.zoom).toBeCloseTo(1500 / H);
    expect(v.x).toBeLessThan(0);
    expect(v.y).toBeCloseTo(0);
    expect(v.h).toBeCloseTo(H);
  });

  it('растянутая раскладка: верх и низ встают к краям безопасной зоны, камера та же', () => {
    const ins = { top: 125, right: 0, bottom: 89, left: 0 }; // iPhone 11
    const v = computeView(1080, 2337, ins);
    const b = stretchBounds(v, 320);
    expect(b.top).toBeCloseTo(v.safeTop);
    expect(b.bottom).toBeCloseTo(v.safeBottom);
    expect(b.top).toBeLessThan(0);
    expect(b.bottom).toBeGreaterThan(H);
    const v2 = computeView(1080, 2337, ins, b);
    expect(v2.zoom).toBe(1);
    expect(v2.cy).toBeCloseTo(v.cy);
  });

  it('растягиваем не больше maxExtra; на экране 9:16 и на компьютере — без изменений', () => {
    const tall = stretchBounds(computeView(1080, 3000, none), 320);
    expect(tall).toEqual({ top: -320, bottom: H + 320 });
    expect(stretchBounds(computeView(W, H, none), 320)).toEqual({ top: 0, bottom: H });
    expect(stretchBounds(computeView(3000, 1500, none), 320)).toEqual({ top: 0, bottom: H });
  });

  it('экран вытянулся после открытия (окно, поворот, отступы iOS) — границы другие, сцену надо перестроить', () => {
    // Сцену открыли на квадратном окне — растягивать было некуда; потом окно стало телефонным 375×812.
    const opened = stretchBounds(computeView(1920, 1920, none), 320);
    expect(opened).toEqual({ top: 0, bottom: H });
    const now = stretchBounds(computeView(1080, 2339, none), 320);
    expect(boundsChanged(now, opened)).toBe(true);
    // Пересчитанные границы: заголовок и вкладки — у краёв видимой области, без пустых полос.
    const v = computeView(1080, 2339, none, now);
    expect(edgeRows(now).topY - 85).toBeCloseTo(v.y);
    expect(edgeRows(now).rowY + 135).toBeCloseTo(v.y + v.h);
    // Мелкое дрожание (пара пикселей) не перестраивает.
    expect(boundsChanged(now, { top: now.top + 3, bottom: now.bottom - 3 })).toBe(false);
  });

  it('окно стало ниже — растянутая раскладка целиком помещается (камера уменьшает)', () => {
    const b = { top: -200, bottom: H + 200 };
    const v = computeView(1080, 1920, none, b);
    expect(v.zoom).toBeCloseTo(1920 / (H + 400));
    expect(v.y).toBeCloseTo(b.top - (v.h - (H + 400)) / 2);
    expect(v.y).toBeLessThanOrEqual(b.top + 0.01);
    expect(v.y + v.h).toBeGreaterThanOrEqual(b.bottom - 0.01);
  });

  it('не помещается по высоте с отступами — уменьшаем', () => {
    const v = computeView(1080, 1920, { top: 120, right: 0, bottom: 80, left: 0 });
    expect(v.zoom).toBeCloseTo(1720 / 1920);
  });
});

describe('UIText: перенос, уменьшение, многоточие', () => {
  // В тестах нет canvas — ширина символа ~0,6 размера шрифта (подмена measure через document).
  const fakeCtx = { font: '16px x', measureText(s: string) { return { width: s.length * parseFloat(this.font.replace(/^bold /, '')) * 0.6 }; } };
  (globalThis as unknown as { document: unknown }).document = { createElement: () => ({ getContext: () => fakeCtx }) };

  it('переносит по словам и разбивает длинное слово с дефисом', () => {
    expect(wrapLines('aa bb cc', 30, 10)).toEqual(['aa bb', 'cc']);
    const long = wrapLines('Donaudampfschifffahrt', 60, 10);
    expect(long.length).toBeGreaterThan(1);
    expect(long[0].endsWith('-')).toBe(true);
  });

  it('сначала строки, потом уменьшение до 70%, потом многоточие', () => {
    expect(fitLines('aa bb cc dd', { w: 60, lines: 2, size: 10 }).ellipsis).toBe(false);
    const shrink = fitLines('aaaa bbbb cccc', { w: 50, lines: 2, size: 10 });
    expect(shrink.size).toBeLessThan(10);
    expect(shrink.size).toBeGreaterThanOrEqual(7);
    const cut = fitLines('word '.repeat(40), { w: 50, lines: 2, size: 10 });
    expect(cut.ellipsis).toBe(true);
    expect(cut.lines).toHaveLength(2);
    expect(cut.lines[1].endsWith('…')).toBe(true);
  });
});
