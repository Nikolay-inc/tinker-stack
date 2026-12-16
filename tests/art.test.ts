import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ART, ART_FILES, artKey, artName, expectedArt, isLazy, pickMode, preloadList, totalBytes } from '../src/ui/art';
import { scanArt } from '../scripts/artPlugin';

describe('рисованная графика (этап 10Б.1)', () => {
  it('имя и ключ картинки — путь без расширения', () => {
    expect(artName('pieces/nut_red.png')).toBe('pieces/nut_red');
    expect(artName('bg/level_garage.webp')).toBe('bg/level_garage');
    expect(artKey('pieces/nut_red')).toBe('art:pieces/nut_red');
    expect(ART.piece('r', 2, true)).toBe('pieces/gear_red_rust');
  });

  it('?art=code и пустой набор — графика в коде', () => {
    const some = [{ p: 'ui/coin.png', b: 10 }];
    expect(pickMode('?art=code', some)).toEqual({ mode: 'code', reason: 'flag' });
    expect(pickMode('?level=3', [])).toEqual({ mode: 'code', reason: 'empty' });
    expect(pickMode('?level=3&art=1', some)).toEqual({ mode: 'art' });
  });

  it('фоны уровней (кроме «Гаража»), двор и машины не грузятся на старте', () => {
    const list = [
      { p: 'bg/level_garage.png', b: 500 },
      { p: 'bg/level_factory.png', b: 500 },
      { p: 'map/track_garage.png', b: 300 },
      { p: 'pieces/nut_red.png', b: 20 },
    ];
    // Фон «Гаража» — и фон экранов с вкладками: грузится сразу.
    expect(isLazy(ART.levelBg('garage'))).toBe(false);
    expect(isLazy(ART.levelBg('factory'))).toBe(true);
    expect(isLazy(ART.yard)).toBe(true);
    expect(isLazy(ART.car('sedan', true))).toBe(true);
    expect(isLazy(ART.piece('r', 1))).toBe(false);
    expect(preloadList(list).map((f) => f.p)).toEqual(['bg/level_garage.png', 'map/track_garage.png', 'pieces/nut_red.png']);
    expect(totalBytes(preloadList(list))).toBe(820);
  });

  it('плагин находит картинки рекурсивно, без образца экрана и описания', () => {
    const dir = mkdtempSync(join(tmpdir(), 'art-'));
    mkdirSync(join(dir, 'pieces'));
    writeFileSync(join(dir, 'pieces', 'nut_red.png'), 'xx');
    writeFileSync(join(dir, 'preview_level.png'), 'xxxx');
    writeFileSync(join(dir, 'README.md'), '#');
    // Иконка приложения (10В.0) — не картинка игры.
    mkdirSync(join(dir, 'brand'));
    writeFileSync(join(dir, 'brand', 'app_icon.webp'), 'xxx');
    expect(scanArt(dir)).toEqual([{ p: 'pieces/nut_red.png', b: 2 }]);
    expect(scanArt(join(dir, 'nope'))).toEqual([]);
  });

  // Набор картинок положен — игра должна найти все ожидаемые имена (иначе опечатка в имени тихо даст графику в коде).
  it.skipIf(ART_FILES.length === 0)('в public/art/ есть все картинки, которых ждёт игра', () => {
    const have = new Set(ART_FILES.map((f) => artName(f.p)));
    expect(expectedArt().filter((n) => !have.has(n))).toEqual([]);
  });
});
