// Бесшовная плитка трассы (trackLoop.ts): на случайной картинке со «зданиями» стык плиток не хуже, чем внутри.
import { describe, expect, it } from 'vitest';
import { cheapestPath, loopX, loopY, type Pixels } from '../src/ui/trackLoop';

function picture(w: number, h: number): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  let s = 7;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  // Плавный фон и прямоугольники-«гаражи».
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = 90 + 40 * Math.sin(x / 17) + 30 * Math.sin(y / 23);
      data[i + 1] = 80 + 30 * Math.cos(x / 29 + y / 31);
      data[i + 2] = 60;
      data[i + 3] = 255;
    }
  for (let k = 0; k < 30; k++) {
    const x0 = Math.floor(rnd() * w);
    const y0 = Math.floor(rnd() * h);
    const c = 200 * rnd();
    for (let y = y0; y < Math.min(h, y0 + 20); y++) for (let x = x0; x < Math.min(w, x0 + 14); x++) data[(y * w + x) * 4] = c;
  }
  return { data, width: w, height: h };
}

const px = (p: Pixels, x: number, y: number) => {
  const i = (y * p.width + x) * 4;
  return [p.data[i], p.data[i + 1], p.data[i + 2]];
};
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('склейка плитки трассы', () => {
  it('путь наименьшей стоимости идёт по дешёвым клеткам и меняется не больше чем на 1 за шаг', () => {
    const n = 20;
    const m = 10;
    const cost = new Float64Array(n * m).fill(100);
    for (let s = 0; s < n; s++) cost[s * m + (s < 10 ? 3 : 5)] = 0;
    const { path, total } = cheapestPath(cost, n, m, 0, m - 1);
    for (let s = 1; s < n; s++) expect(Math.abs(path[s] - path[s - 1])).toBeLessThanOrEqual(1);
    expect(total).toBeLessThanOrEqual(200);
    const ring = cheapestPath(cost, n, m, 0, m - 1, 3);
    expect(ring.path[0]).toBe(3);
    expect(Math.abs(ring.path[n - 1] - 3)).toBeLessThanOrEqual(1);
  });

  it('плитка меньше картинки на перекрытие и стыкуется сама с собой по обеим осям', () => {
    const src = picture(120, 160);
    const x = loopX(src, 24);
    expect(x.width).toBe(96);
    const { tile, cut } = loopY(x, 40);
    expect(tile.height).toBe(120);
    expect(cut).toHaveLength(96);
    // Стык справа-налево и снизу-вверх — разница соседних пикселей как у соседних внутри картинки.
    let seamX = 0;
    let seamY = 0;
    let inner = 0;
    for (let y = 0; y < tile.height; y++) seamX += dist(px(tile, tile.width - 1, y), px(tile, 0, y));
    for (let xx = 0; xx < tile.width; xx++) seamY += dist(px(tile, xx, tile.height - 1), px(tile, xx, 0));
    for (let y = 0; y < tile.height; y++) inner += dist(px(tile, 50, y), px(tile, 51, y));
    expect(seamX / tile.height).toBeLessThan((inner / tile.height) * 3 + 8);
    expect(seamY / tile.width).toBeLessThan((inner / tile.height) * 3 + 8);
  });
});
