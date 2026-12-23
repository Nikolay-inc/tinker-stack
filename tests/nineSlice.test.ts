// @vitest-environment jsdom
// Растянутая плашка не рвётся на границе пачки вершин (src/ui/nineSlice.ts).
import { expect, it, vi } from 'vitest';
import { stubCanvas } from './helpers/headless';

it('плашка не влезает в пачку целиком — пачка сбрасывается до неё, влезает — нет', async () => {
  stubCanvas();
  const { default: Phaser } = await import('phaser');
  const { patchNineSlice } = await import('../src/ui/nineSlice');
  const proto = Phaser.GameObjects.NineSlice.prototype as unknown as { renderWebGL: (...a: unknown[]) => void };
  const log: string[] = [];
  proto.renderWebGL = () => void log.push('плашка');
  patchNineSlice();
  patchNineSlice(); // второй раз — ничего не меняет
  let free = 53;
  const pipeline = { vertexAvailable: () => free, flush: vi.fn(() => ((free = 1000), log.push('сброс'))) };
  const renderer = { pipelines: { set: () => pipeline } };
  const src = { vertices: Array(54) };
  proto.renderWebGL(renderer, src, {});
  proto.renderWebGL(renderer, src, {});
  expect(log).toEqual(['сброс', 'плашка', 'плашка']);
});
