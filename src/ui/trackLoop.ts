// Бесшовная плитка фона трассы из картинки map/track_<мир> (картинка сама не повторяется ни по вертикали, ни по
// горизонтали). Чистые функции без Phaser, тест — tests/trackLoop.test.ts.
//
// Приём — «image quilting» (Efros, Freeman): край картинки накладывается на её противоположный край, и между ними
// проводится разрез по линии наименьшей разницы (динамическое программирование: разрез сдвигается не больше чем на
// пиксель за шаг). Одна сторона разреза берётся из одного края, другая — из другого; вдоль разреза — растушёвка в
// несколько пикселей. Разрез сам обходит гаражи и бочки там, где края не совпадают, и идёт по земле и асфальту.
// Плитка становится короче картинки на перекрытие: по ширине — на ox, по высоте — на oy.

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Ширина растушёвки вдоль разреза (пикселей в каждую сторону). */
export const FEATHER = 12;

const sq = (d: Uint8ClampedArray, i: number, j: number) => {
  const r = d[i] - d[j];
  const g = d[i + 1] - d[j + 1];
  const b = d[i + 2] - d[j + 2];
  return r * r + g * g + b * b;
};

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * Путь наименьшей стоимости через таблицу cost (n шагов × m положений): на каждом шаге положение меняется не больше
 * чем на 1, положения — в [lo, hi]. start — если задано, путь начинается там и кончается не дальше 1 от него
 * (замыкание по кругу). Возвращает положения и стоимость.
 */
export function cheapestPath(cost: Float64Array, n: number, m: number, lo: number, hi: number, start?: number): { path: Int16Array; total: number } {
  const acc = new Float64Array(n * m).fill(Infinity);
  const from = new Int8Array(n * m);
  for (let k = lo; k <= hi; k++) if (start === undefined || k === start) acc[k] = cost[k];
  for (let s = 1; s < n; s++) {
    for (let k = lo; k <= hi; k++) {
      let best = acc[(s - 1) * m + k];
      let d = 0;
      if (k > lo && acc[(s - 1) * m + k - 1] < best) (best = acc[(s - 1) * m + k - 1]), (d = -1);
      if (k < hi && acc[(s - 1) * m + k + 1] < best) (best = acc[(s - 1) * m + k + 1]), (d = 1);
      acc[s * m + k] = best + cost[s * m + k];
      from[s * m + k] = d;
    }
  }
  let end = -1;
  let total = Infinity;
  for (let k = lo; k <= hi; k++) {
    if (start !== undefined && Math.abs(k - start) > 1) continue;
    if (acc[(n - 1) * m + k] < total) (total = acc[(n - 1) * m + k]), (end = k);
  }
  const path = new Int16Array(n);
  path[n - 1] = end;
  for (let s = n - 1; s > 0; s--) path[s - 1] = path[s] + from[s * m + path[s]];
  return { path, total };
}

/**
 * Склейка по горизонтали: плитка шириной width − ox, повторяется вправо и влево без шва. Левые ox столбцов — смесь
 * левого края (справа от разреза) и правого края картинки (слева от разреза: это продолжение предыдущей плитки).
 * Результат сдвинут на ox/2, чтобы середина плитки совпадала с серединой картинки (дорога остаётся на месте).
 */
export function loopX(src: Pixels, ox: number): Pixels {
  const { data, width, height } = src;
  const P = width - ox;
  const cost = new Float64Array(height * ox);
  for (let y = 0; y < height; y++) for (let c = 0; c < ox; c++) cost[y * ox + c] = sq(data, (y * width + c) * 4, (y * width + P + c) * 4);
  const { path } = cheapestPath(cost, height, ox, FEATHER, ox - FEATHER - 1);
  const out = new Uint8ClampedArray(P * height * 4);
  const shift = Math.floor(ox / 2);
  for (let y = 0; y < height; y++) {
    const cut = path[y];
    for (let x = 0; x < P; x++) {
      const o = (y * P + ((x - shift + P) % P)) * 4;
      const a = (y * width + x) * 4;
      if (x >= ox) {
        out[o] = data[a];
        out[o + 1] = data[a + 1];
        out[o + 2] = data[a + 2];
        out[o + 3] = data[a + 3];
        continue;
      }
      const b = (y * width + P + x) * 4;
      const t = smooth((x - cut + FEATHER) / (2 * FEATHER));
      for (let ch = 0; ch < 4; ch++) out[o + ch] = data[b + ch] * (1 - t) + data[a + ch] * t;
    }
  }
  return { data: out, width: P, height };
}

/** Где держать разрез по вертикали: столбцы [x0, x1] (дорога) — на строке row, за отход — штраф. */
export interface CutHint {
  x0: number;
  x1: number;
  row: number;
}

/**
 * Склейка по вертикали: плитка высотой height − oy, повторяется вверх и вниз без шва. Верхние oy строк — смесь
 * верхнего края (под разрезом) и нижнего края картинки (над разрезом: это продолжение плитки выше). Разрез замкнут
 * по кругу (край плитки слева и справа на одной строке) — склейка по горизонтали не ломается. hint держит разрез
 * на дороге там, где нарисованная дорога верхнего и нижнего края совпадает по x.
 */
export function loopY(src: Pixels, oy: number, hint?: CutHint): { tile: Pixels; cut: Int16Array } {
  const { data, width, height } = src;
  const PH = height - oy;
  const cost = new Float64Array(width * oy);
  for (let x = 0; x < width; x++) {
    const onRoad = hint && x >= hint.x0 && x <= hint.x1;
    for (let r = 0; r < oy; r++) {
      let c = sq(data, (r * width + x) * 4, ((PH + r) * width + x) * 4);
      if (onRoad) c += 6000 * Math.abs(r - hint.row);
      cost[x * oy + r] = c;
    }
  }
  let best: { path: Int16Array; total: number } | null = null;
  for (let s = FEATHER; s <= oy - FEATHER - 1; s += 24) {
    const p = cheapestPath(cost, width, oy, FEATHER, oy - FEATHER - 1, s);
    if (!best || p.total < best.total) best = p;
  }
  const cut = best!.path;
  const out = new Uint8ClampedArray(width * PH * 4);
  for (let y = 0; y < PH; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const a = (y * width + x) * 4;
      if (y >= oy) {
        out[o] = data[a];
        out[o + 1] = data[a + 1];
        out[o + 2] = data[a + 2];
        out[o + 3] = data[a + 3];
        continue;
      }
      const b = ((PH + y) * width + x) * 4;
      const t = smooth((y - cut[x] + FEATHER) / (2 * FEATHER));
      for (let ch = 0; ch < 4; ch++) out[o + ch] = data[b + ch] * (1 - t) + data[a + ch] * t;
    }
  }
  return { tile: { data: out, width, height: PH }, cut };
}
