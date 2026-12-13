// Детали-автозапчасти, нарисованные на canvas: гайка (уровень 1) → шестерёнка (2) → колесо (3).
// Цвет — краска детали; форма различается и без цвета (шестигранник, зубья, шина).

import { PIECE_COLORS } from './theme';

type Ctx = CanvasRenderingContext2D;

/** Размер текстуры детали (рисуется с запасом и уменьшается до нужного). */
export const PIECE_TEX = 168;

function polygon(ctx: Ctx, cx: number, cy: number, r: number, n: number, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i * Math.PI * 2) / n;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Контур шестерёнки: teeth зубьев-трапеций между радиусами root и tip. */
function gearPath(ctx: Ctx, cx: number, cy: number, tip: number, root: number, teeth: number) {
  ctx.beginPath();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step - Math.PI / 2;
    const pts: [number, number][] = [
      [a - step * 0.5, root],
      [a - step * 0.24, root],
      [a - step * 0.15, tip],
      [a + step * 0.15, tip],
      [a + step * 0.24, root],
    ];
    pts.forEach(([ang, r], k) => {
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0 && k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  }
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/** Металлический винтик/болтик: блестящая точка с тенью. */
function bolt(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  circle(ctx, x, y + r * 0.35, r);
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.5, '#cfd2d4');
  g.addColorStop(1, '#7c8186');
  ctx.fillStyle = g;
  circle(ctx, x, y, r);
  ctx.fill();
}

/** Залить фигуру краской с объёмом: тёмный бортик снизу, градиент, обводка. */
function paint(ctx: Ctx, color: string, path: () => void, c: number, R: number, lift: number) {
  const pc = PIECE_COLORS[color];
  ctx.save();
  ctx.translate(0, lift);
  path();
  ctx.fillStyle = pc.dark;
  ctx.fill();
  ctx.restore();
  path();
  const g = ctx.createRadialGradient(c - R * 0.35, c - R * 0.45, R * 0.08, c, c, R * 1.2);
  g.addColorStop(0, pc.light);
  g.addColorStop(0.45, pc.base);
  g.addColorStop(1, pc.dark);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = R * 0.06;
  ctx.strokeStyle = pc.dark;
  ctx.stroke();
}

export function drawPiece(ctx: Ctx, color: string, rank: number) {
  const pc = PIECE_COLORS[color];
  const S = PIECE_TEX;
  const c = S / 2;
  const R = S * 0.42;
  ctx.lineJoin = 'round';
  // Тень на доске полки.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(c, c + R * 0.98, R * 0.85, R * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  if (rank === 1) {
    // Гайка: шестигранник с фаской и резьбовым отверстием.
    paint(ctx, color, () => polygon(ctx, c, c, R * 0.95, 6, 0), c, R, S * 0.035);
    ctx.lineWidth = S * 0.03;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    circle(ctx, c, c, R * 0.72);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = S * 0.015;
    for (let i = 0; i < 6; i++) {
      // Грани — едва заметные линии от центра к вершинам.
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * R * 0.72, c + Math.sin(a) * R * 0.72);
      ctx.lineTo(c + Math.cos(a) * R * 0.93, c + Math.sin(a) * R * 0.93);
      ctx.stroke();
    }
    const hole = ctx.createRadialGradient(c, c - R * 0.08, 0, c, c, R * 0.36);
    hole.addColorStop(0, '#120a06');
    hole.addColorStop(0.75, '#2a1a10');
    hole.addColorStop(1, pc.dark);
    ctx.fillStyle = hole;
    circle(ctx, c, c, R * 0.36);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = S * 0.012;
    for (const r of [0.3, 0.24]) {
      circle(ctx, c, c, R * r);
      ctx.stroke();
    }
  } else if (rank === 2) {
    // Шестерёнка: 10 зубьев, утопленный обод, ступица со шпоночным пазом.
    paint(ctx, color, () => gearPath(ctx, c, c, R * 1.0, R * 0.8, 10), c, R, S * 0.035);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    circle(ctx, c, c, R * 0.6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = S * 0.025;
    ctx.beginPath();
    ctx.arc(c, c, R * 0.6, Math.PI * 0.95, Math.PI * 1.85);
    ctx.stroke();
    // Облегчающие отверстия.
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.fillStyle = 'rgba(20,10,5,0.55)';
      circle(ctx, c + Math.cos(a) * R * 0.42, c + Math.sin(a) * R * 0.42, R * 0.09);
      ctx.fill();
    }
    const hub = ctx.createRadialGradient(c - R * 0.1, c - R * 0.12, 0, c, c, R * 0.28);
    hub.addColorStop(0, pc.light);
    hub.addColorStop(1, pc.base);
    ctx.fillStyle = hub;
    circle(ctx, c, c, R * 0.28);
    ctx.fill();
    ctx.strokeStyle = pc.dark;
    ctx.lineWidth = S * 0.02;
    ctx.stroke();
    ctx.fillStyle = '#1a0f08';
    circle(ctx, c, c, R * 0.13);
    ctx.fill();
    ctx.fillRect(c - R * 0.04, c - R * 0.2, R * 0.08, R * 0.1);
  } else {
    // Колесо: шина с протектором и крашеный диск с пятью болтами.
    const tire = ctx.createRadialGradient(c - R * 0.3, c - R * 0.35, R * 0.2, c, c, R * 1.05);
    tire.addColorStop(0, '#5a524c');
    tire.addColorStop(0.7, '#2b2522');
    tire.addColorStop(1, '#141110');
    ctx.fillStyle = '#0d0b0a';
    circle(ctx, c, c + S * 0.03, R * 1.02);
    ctx.fill();
    ctx.fillStyle = tire;
    circle(ctx, c, c, R * 1.02);
    ctx.fill();
    // Протектор.
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    for (let i = 0; i < 18; i++) {
      const a = (i * Math.PI * 2) / 18;
      ctx.save();
      ctx.translate(c + Math.cos(a) * R * 0.94, c + Math.sin(a) * R * 0.94);
      ctx.rotate(a);
      ctx.fillRect(-R * 0.07, -R * 0.06, R * 0.14, R * 0.12);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = S * 0.02;
    circle(ctx, c, c, R * 0.8);
    ctx.stroke();
    paint(ctx, color, () => circle(ctx, c, c, R * 0.68), c, R * 0.8, S * 0.02);
    // Углубление диска и спицы-прорези.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    circle(ctx, c, c, R * 0.52);
    ctx.fill();
    ctx.strokeStyle = pc.light;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = S * 0.02;
    ctx.beginPath();
    ctx.arc(c, c, R * 0.6, Math.PI * 1.0, Math.PI * 1.7);
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      bolt(ctx, c + Math.cos(a) * R * 0.36, c + Math.sin(a) * R * 0.36, R * 0.07);
    }
    const cap = ctx.createRadialGradient(c - R * 0.06, c - R * 0.08, 0, c, c, R * 0.18);
    cap.addColorStop(0, '#ffffff');
    cap.addColorStop(0.6, '#d9dcdf');
    cap.addColorStop(1, '#8a9096');
    ctx.fillStyle = cap;
    circle(ctx, c, c, R * 0.17);
    ctx.fill();
  }
  // Блик.
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.ellipse(c - R * 0.36, c - R * 0.46, R * 0.2, R * 0.09, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Ржавчина поверх детали (этап 5.4, вид — 5А.6): основной цвет остаётся узнаваемым — рыжие пятна только по краю
 * детали (source-atop), а в углу маленький латунный замок с рыжим налётом: «прикипела, не взять».
 * Узор повторяемый (seed), детали одного вида выглядят одинаково.
 */
export function drawRust(ctx: Ctx, seed: number) {
  const S = PIECE_TEX;
  const c = S / 2;
  let a = seed * 7919 + 13;
  const rnd = () => ((a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  // Пятна по кромке: кольцо 0,30…0,46 от центра.
  for (let i = 0; i < 11; i++) {
    const ang = rnd() * Math.PI * 2;
    const rr = S * (0.3 + rnd() * 0.16);
    const x = c + Math.cos(ang) * rr;
    const y = c + Math.sin(ang) * rr;
    const r = S * (0.05 + rnd() * 0.06);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(176, 82, 26, 0.9)');
    g.addColorStop(0.7, 'rgba(140, 64, 22, 0.5)');
    g.addColorStop(1, 'rgba(140, 64, 22, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 10; i++) {
    const ang = rnd() * Math.PI * 2;
    const rr = S * (0.33 + rnd() * 0.12);
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(70, 30, 10, 0.75)' : 'rgba(222, 128, 52, 0.85)';
    ctx.beginPath();
    ctx.arc(c + Math.cos(ang) * rr, c + Math.sin(ang) * rr, S * (0.01 + rnd() * 0.018), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Значок-замок справа сверху (поверх, не только по детали).
  const lx = S * 0.76;
  const ly = S * 0.25;
  const u = S * 0.085;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3b2414';
  ctx.lineWidth = u * 0.9;
  ctx.beginPath();
  ctx.arc(lx, ly - u * 0.2, u * 0.75, Math.PI, 0);
  ctx.stroke();
  ctx.strokeStyle = '#d7dadd';
  ctx.lineWidth = u * 0.45;
  ctx.beginPath();
  ctx.arc(lx, ly - u * 0.2, u * 0.75, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#3b2414';
  ctx.fillRect(lx - u * 1.25, ly - u * 0.25, u * 2.5, u * 2.05);
  ctx.fillStyle = '#c9902f';
  ctx.fillRect(lx - u * 1.05, ly - u * 0.05, u * 2.1, u * 1.65);
  ctx.fillStyle = 'rgba(176, 82, 26, 0.85)';
  ctx.fillRect(lx - u * 1.05, ly + u * 1.0, u * 2.1, u * 0.6);
  ctx.fillStyle = '#3b2414';
  ctx.beginPath();
  ctx.arc(lx, ly + u * 0.6, u * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Деталь в ящике (этап 8.1): небольшой деревянный ящик со свалки — доски, обвязка по краю, гвозди, на крышке
 * трафаретный «?». Какая деталь внутри — не видно; ящик чуть меньше детали, чтобы стопка выглядела как стопка.
 */
export function drawBox(ctx: Ctx) {
  const S = PIECE_TEX;
  const m = S * 0.1;
  const w = S - m * 2;
  const r = S * 0.06;
  const rr = (x: number, y: number, ww: number, hh: number, rad: number) => {
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + ww, y, x + ww, y + hh, rad);
    ctx.arcTo(x + ww, y + hh, x, y + hh, rad);
    ctx.arcTo(x, y + hh, x, y, rad);
    ctx.arcTo(x, y, x + ww, y, rad);
    ctx.closePath();
  };
  // Тень под ящиком.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(m + S * 0.02, m + S * 0.04, w, w, r);
  ctx.fill();
  // Корпус: тёплое дерево с вертикальным градиентом.
  const g = ctx.createLinearGradient(0, m, 0, m + w);
  g.addColorStop(0, '#c48a4e');
  g.addColorStop(1, '#8f5a2c');
  ctx.fillStyle = g;
  rr(m, m, w, w, r);
  ctx.fill();
  // Доски: три горизонтальные, щели между ними и волокна.
  ctx.save();
  rr(m, m, w, w, r);
  ctx.clip();
  const plank = w / 3;
  for (let i = 0; i < 3; i++) {
    const y = m + i * plank;
    ctx.fillStyle = i % 2 ? 'rgba(255,220,170,0.08)' : 'rgba(60,30,10,0.08)';
    ctx.fillRect(m, y, w, plank);
    ctx.strokeStyle = 'rgba(70,38,14,0.35)';
    ctx.lineWidth = S * 0.008;
    for (let k = 0; k < 3; k++) {
      const yy = y + plank * (0.25 + k * 0.25);
      ctx.beginPath();
      ctx.moveTo(m, yy);
      ctx.bezierCurveTo(m + w * 0.3, yy - S * 0.01, m + w * 0.7, yy + S * 0.012, m + w, yy);
      ctx.stroke();
    }
    if (i > 0) {
      ctx.fillStyle = '#4a2a12';
      ctx.fillRect(m, y - S * 0.008, w, S * 0.016);
    }
  }
  ctx.restore();
  // Обвязка по краю — рамка из тёмных брусков.
  ctx.strokeStyle = '#5e3818';
  ctx.lineWidth = S * 0.07;
  rr(m + S * 0.035, m + S * 0.035, w - S * 0.07, w - S * 0.07, r * 0.6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,160,0.35)';
  ctx.lineWidth = S * 0.012;
  rr(m + S * 0.012, m + S * 0.012, w - S * 0.024, w - S * 0.024, r);
  ctx.stroke();
  // Гвозди по углам.
  for (const [x, y] of [
    [m + S * 0.07, m + S * 0.07],
    [m + w - S * 0.07, m + S * 0.07],
    [m + S * 0.07, m + w - S * 0.07],
    [m + w - S * 0.07, m + w - S * 0.07],
  ]) {
    ctx.fillStyle = '#2c2620';
    ctx.beginPath();
    ctx.arc(x, y, S * 0.022, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b9bec3';
    ctx.beginPath();
    ctx.arc(x - S * 0.005, y - S * 0.005, S * 0.012, 0, Math.PI * 2);
    ctx.fill();
  }
  // Трафаретный «?» по центру (краска чуть облупилась).
  ctx.save();
  ctx.font = `900 ${Math.round(S * 0.5)}px "Russo One", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(40,20,6,0.45)';
  ctx.fillText('?', S / 2 + S * 0.012, S / 2 + S * 0.03);
  ctx.fillStyle = '#ffd66b';
  ctx.fillText('?', S / 2, S / 2 + S * 0.02);
  ctx.restore();
}

/**
 * Смазка (этап 10.1): некрашеная стальная гайка или шестерёнка, по ней стекает янтарная капля масла с бликом —
 * джокер: заменит в слиянии деталь любого цвета того же уровня.
 */
export function drawGrease(ctx: Ctx, rank: number) {
  drawPiece(ctx, 'o', rank);
  const S = PIECE_TEX;
  const cx = S / 2;
  const cy = S * 0.52;
  const h = S * 0.5;
  const w = S * 0.34;
  const drop = () => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h * 0.62);
    ctx.bezierCurveTo(cx + w * 0.12, cy - h * 0.3, cx + w * 0.62, cy - h * 0.02, cx + w * 0.5, cy + h * 0.2);
    ctx.arc(cx, cy + h * 0.16, w * 0.5, 0.1, Math.PI - 0.1);
    ctx.bezierCurveTo(cx - w * 0.62, cy - h * 0.02, cx - w * 0.12, cy - h * 0.3, cx, cy - h * 0.62);
    ctx.closePath();
  };
  // Тень капли и подтёк масла по металлу.
  ctx.save();
  ctx.translate(S * 0.012, S * 0.03);
  drop();
  ctx.fillStyle = 'rgba(30,16,0,0.45)';
  ctx.fill();
  ctx.restore();
  drop();
  const g = ctx.createRadialGradient(cx - w * 0.18, cy - h * 0.05, w * 0.05, cx, cy + h * 0.1, w * 0.75);
  g.addColorStop(0, '#ffe08a');
  g.addColorStop(0.45, '#e2a21c');
  g.addColorStop(1, '#7a4a05');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = S * 0.018;
  ctx.strokeStyle = '#5c3502';
  ctx.stroke();
  // Блики: длинный сверху и точка снизу.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.17, cy - h * 0.05, w * 0.07, h * 0.15, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.arc(cx + w * 0.2, cy + h * 0.28, w * 0.06, 0, Math.PI * 2);
  ctx.fill();
}
