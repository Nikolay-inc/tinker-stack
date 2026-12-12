// Общие примитивы рисования на canvas: кирпич, металл, шины, неон, полосы «осторожно», тени.
// Ими пользуются фон гаража (garage.ts), декорации трассы (mapScenery.ts) и районы мастерской (workshopArt.ts),
// чтобы три района и трасса не дублировали один и тот же код.

export type Ctx = CanvasRenderingContext2D;

/** Повторяемый «случайный» ряд — одна и та же картинка при каждом запуске. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Темнее/светлее на долю amount (−1…1). */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** Мягкая тень на земле — эллипс под предметом. */
export function groundShadow(ctx: Ctx, cx: number, y: number, rx: number, ry = 7, alpha = 0.3) {
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Кирпич

export const BRICK_RED = ['#8a4630', '#7d3f2b', '#93503a', '#743a27'];
export const BRICK_MORTAR = '#4a2a1c';

/** Кирпичная кладка в прямоугольнике: ряды со сдвигом на полкирпича, цвета кирпичей — из списка. */
export function bricks(ctx: Ctx, x: number, y: number, w: number, h: number, bw: number, bh: number, colors: string[] = BRICK_RED, mortar = BRICK_MORTAR, seed = 1) {
  const r = rng(seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = mortar;
  ctx.fillRect(x, y, w, h);
  for (let row = 0; row * bh < h; row++) {
    const off = row % 2 ? -bw / 2 : 0;
    for (let bx = off; bx < w; bx += bw) {
      ctx.fillStyle = colors[Math.floor(r() * colors.length)];
      ctx.fillRect(x + bx + 1.5, y + row * bh + 1.5, bw - 3, bh - 3);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Металл

/** Горизонтальный блик полированной стали (для ручек, труб, хрома). */
export function steel(ctx: Ctx, x0: number, x1: number, y0 = 0, y1 = 0) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#6f757b');
  g.addColorStop(0.45, '#e2e5e8');
  g.addColorStop(1, '#7d838a');
  return g;
}

/** Металлический лист: заливка с вертикальным градиентом, светлая кромка сверху, заклёпки по углам. */
export function metalPanel(ctx: Ctx, x: number, y: number, w: number, h: number, base = '#7b848c', rivets = true, r = 6) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, shade(base, 0.18));
  g.addColorStop(1, shade(base, -0.25));
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x + r, y + 2, w - 2 * r, 3);
  if (!rivets || w < 30 || h < 30) return;
  for (const [rx, ry] of [[x + 9, y + 9], [x + w - 9, y + 9], [x + 9, y + h - 9], [x + w - 9, y + h - 9]]) rivet(ctx, rx, ry, 3.5);
}

export function rivet(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(x + 1, y + 1, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9ced2';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Гофрированный лист (стены ангаров, ворота): вертикальные полосы света и тени. */
export function corrugated(ctx: Ctx, x: number, y: number, w: number, h: number, base = '#8a939a', step = 14) {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  for (let i = x; i < x + w; i += step) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(i, y, step * 0.3, h);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(i + step * 0.6, y, step * 0.3, h);
  }
}

/** Подъёмные ворота-жалюзи: горизонтальные ламели. */
export function shutter(ctx: Ctx, x: number, y: number, w: number, h: number, base = '#9aa1a6', open = 0) {
  const hh = h * (1 - open);
  ctx.fillStyle = '#1b1714';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, hh);
  for (let yy = y + 8; yy < y + hh - 2; yy += 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, yy, w, 3);
  }
}

/** Полосы «осторожно» (жёлто-чёрные, под 45°). */
export function hazard(ctx: Ctx, x: number, y: number, w: number, h: number, stripe = 14) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#e3a72f';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1d1d1d';
  for (let i = -h; i < w + h; i += stripe * 2) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + h);
    ctx.lineTo(x + i + stripe, y + h);
    ctx.lineTo(x + i + stripe + h, y);
    ctx.lineTo(x + i + h, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Шины

/** Шина «анфас»: протектор насечками, серый диск, ступица. */
export function tyre(ctx: Ctx, x: number, y: number, r: number, rim = '#5d5952') {
  ctx.fillStyle = '#16130f';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2c2721';
  ctx.lineWidth = Math.max(1.5, r * 0.13);
  for (let a = 0; a < 12; a++) {
    const t = (a / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(t) * r * 0.78, y + Math.sin(t) * r * 0.78);
    ctx.lineTo(x + Math.cos(t) * r * 0.97, y + Math.sin(t) * r * 0.97);
    ctx.stroke();
  }
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#26221d';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
}

/** Шина лёжа (вид сбоку): для стопок и клумб из шин. */
export function tyreFlat(ctx: Ctx, cx: number, y: number, rw: number, h: number, color = '#1c1915') {
  ctx.fillStyle = color;
  roundRect(ctx, cx - rw, y - h, rw * 2, h, h * 0.45);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(cx - rw + h * 0.4, y - h + 3, rw * 2 - h * 0.8, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = cx - rw + 8; i < cx + rw - 6; i += 9) ctx.fillRect(i, y - h * 0.55, 3, h * 0.3);
}

// ---------------------------------------------------------------------------
// Неон

/**
 * Неоновая трубка: путь (path рисует его заново) обводится дважды — широким размытым свечением и тонкой
 * светлой сердцевиной. lit = false — выключенный неон (тусклое стекло без свечения).
 */
export function neon(ctx: Ctx, path: () => void, color: string, width = 6, lit = true) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (!lit) {
    ctx.strokeStyle = 'rgba(120,120,120,0.55)';
    ctx.lineWidth = width;
    path();
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.shadowColor = color;
  ctx.shadowBlur = width * 3;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  path();
  ctx.stroke();
  ctx.shadowBlur = width * 1.2;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1.5, width * 0.35);
  path();
  ctx.stroke();
  ctx.restore();
}

/** Неоновая надпись (контуром системного жирного шрифта). */
export function neonText(ctx: Ctx, str: string, x: number, y: number, size: number, color: string, lit = true) {
  ctx.save();
  ctx.font = `bold ${size}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, size * 0.09);
  if (lit) {
    ctx.shadowColor = color;
    ctx.shadowBlur = size * 0.35;
    ctx.strokeStyle = color;
    ctx.strokeText(str, x, y);
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.strokeText(str, x, y);
  } else {
    ctx.strokeStyle = 'rgba(120,120,120,0.55)';
    ctx.strokeText(str, x, y);
  }
  ctx.restore();
}

/** Тёплое пятно света (лампа, окно) — радиальный градиент. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color = '255,214,140', alpha = 0.5) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Шлакоблок-подставка под машину мечты (кадр 920 × 350, низ — 330). */
export function cinderBlock(ctx: Ctx, x: number) {
  ctx.fillStyle = '#9a958c';
  ctx.fillRect(x - 46, 280, 92, 50);
  ctx.fillStyle = '#7d786f';
  ctx.fillRect(x - 30, 292, 22, 26);
  ctx.fillRect(x + 8, 292, 22, 26);
}

/** Колесо машины мечты (кадр 920 × 350, ось — 266): шина, диск, болты; хром — блестящий диск. */
export function carWheel(ctx: Ctx, wx: number, chrome: boolean) {
  ctx.fillStyle = '#1a1614';
  ctx.beginPath();
  ctx.arc(wx, 266, 62, 0, Math.PI * 2);
  ctx.fill();
  const rim = ctx.createRadialGradient(wx - 10, 256, 4, wx, 266, 38);
  if (chrome) {
    rim.addColorStop(0, '#ffffff');
    rim.addColorStop(0.6, '#c4c8cc');
    rim.addColorStop(1, '#6e747a');
  } else {
    rim.addColorStop(0, '#6b7178');
    rim.addColorStop(1, '#3a3f45');
  }
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(wx, 266, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = chrome ? '#5a6066' : '#2b2f33';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    ctx.beginPath();
    ctx.arc(wx + Math.cos(a) * 20, 266 + Math.sin(a) * 20, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}
