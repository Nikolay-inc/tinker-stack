// Рисунки района «Свалка» в мастерской (этап 8.3), всё на canvas, кадр постройки — 220 × 200, как у «Гаража».
// Каждая постройка — участок утоптанной земли за сетчатым забором со своим хозяйством спереди.
// «Улучшено» — табличка на столбе, прожектор и больше хозяйства; «Тюнинг» — неон, хром и полосы «осторожно».
// «Руины» делает общий ruin() в workshopArt.ts. Машина мечты района — старый пикап (drawPickup, кадр 920 × 350).
// Примитивы — src/ui/paint.ts.

import { carWheel, cinderBlock, corrugated, glow, groundShadow, hazard, metalPanel, neon, rng, roundRect, shade, steel, tyre, tyreFlat, type Ctx } from './paint';

type Draw = (ctx: Ctx, step: number) => void;

/** Цвет постройки: табличка, неон, акценты. */
const ACCENT: Record<string, string> = {
  press: '#ff7043',
  'magnet-crane': '#ffca28',
  'tyre-piles': '#9ccc65',
  'guard-trailer': '#4fc3f7',
  'dog-house': '#ffb74d',
  gates: '#ef5350',
  'sorting-belt': '#26c6da',
  containers: '#ab47bc',
  'bus-cafe': '#f06292',
  floodlights: '#fff176',
};

// ---------------------------------------------------------------------------
// Общий участок

/** Земля, сетчатый забор на столбах, с «Улучшено» — табличка и прожектор, с «Тюнинга» — неон по забору. */
function lot(ctx: Ctx, step: number, accent: string, seed: number, fence = true) {
  groundShadow(ctx, 110, 194, 104, 6, 0.35);
  // Утоптанная земля с колеёй и камешками.
  ctx.fillStyle = '#6a563f';
  ctx.beginPath();
  ctx.moveTo(4, 196);
  ctx.lineTo(216, 196);
  ctx.lineTo(206, 174);
  ctx.lineTo(14, 174);
  ctx.closePath();
  ctx.fill();
  const r = rng(seed);
  for (let k = 0; k < 14; k++) {
    ctx.fillStyle = k % 2 ? 'rgba(40,28,16,0.4)' : 'rgba(170,140,100,0.35)';
    ctx.beginPath();
    ctx.ellipse(20 + r() * 180, 178 + r() * 16, 2 + r() * 3, 1.5 + r() * 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (step >= 3) hazard(ctx, 18, 186, 184, 6, 8);
  if (!fence) return;
  mesh(ctx, 14, 52, 192, 120, 'rgba(170,178,184,0.55)');
  // Столбы и верхняя труба.
  for (const x of [14, 110, 206]) {
    ctx.fillStyle = steel(ctx, x - 3, x + 3);
    ctx.fillRect(x - 3, 46, 6, 130);
  }
  ctx.fillStyle = '#8a9298';
  ctx.fillRect(10, 48, 200, 4);
  // Колючая проволока по верху (у руин тоже — так узнаётся свалка).
  ctx.strokeStyle = '#5c6268';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 12; x < 210; x += 8) {
    ctx.moveTo(x, 44);
    ctx.lineTo(x + 4, 40);
    ctx.lineTo(x + 8, 44);
  }
  ctx.stroke();
  if (step >= 2) {
    // Табличка на среднем столбе.
    ctx.fillStyle = shade(accent, -0.25);
    roundRect(ctx, 86, 56, 48, 20, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(94, 64, 32, 4);
    // Прожектор на правом столбе.
    ctx.fillStyle = '#3a3531';
    roundRect(ctx, 196, 32, 22, 14, 3);
    ctx.fill();
    glow(ctx, 196, 60, 50, '255,232,170', 0.3);
    ctx.fillStyle = '#fff4cf';
    ctx.fillRect(198, 42, 18, 3);
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(14, 54);
      ctx.lineTo(206, 54);
    }, accent, 4);
}

/** Сетка-рабица: ромбы в прямоугольнике. */
function mesh(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, step = 10) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = -h; k < w + h; k += step) {
    ctx.moveTo(x + k, y);
    ctx.lineTo(x + k + h, y + h);
    ctx.moveTo(x + k, y);
    ctx.lineTo(x + k - h, y + h);
  }
  ctx.stroke();
  ctx.restore();
}

/** Смятая машина-кубик (продукция пресса, мусор на свалке). */
function cube(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, s, s * 0.8);
  ctx.fillStyle = shade(color, -0.3);
  ctx.fillRect(x, y + s * 0.8 - 4, s, 4);
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let k = 1; k < 4; k++) {
    ctx.moveTo(x + 2, y + (s * 0.8 * k) / 4);
    ctx.lineTo(x + s - 2, y + (s * 0.8 * k) / 4 + (k % 2 ? 3 : -3));
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(140,190,210,0.6)';
  ctx.fillRect(x + s * 0.2, y + s * 0.22, s * 0.3, s * 0.1);
}

// ---------------------------------------------------------------------------
// Постройки «Свалки»

const press: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT.press, 3);
  // Рама пресса: две колонны и траверса с цилиндром.
  const col = step >= 3 ? steel(ctx, 40, 60) : '#59636b';
  ctx.fillStyle = col;
  ctx.fillRect(40, 64, 16, 112);
  ctx.fillRect(140, 64, 16, 112);
  metalPanel(ctx, 32, 56, 132, 24, step >= 3 ? '#c4552f' : '#8a4a32', true, 4);
  ctx.fillStyle = step >= 3 ? steel(ctx, 88, 108) : '#7b848c';
  ctx.fillRect(88, 80, 20, 34);
  // Плита и смятая машина под ней.
  ctx.fillStyle = '#3d4247';
  ctx.fillRect(58, 114, 80, 10);
  cube(ctx, 64, 136, 64, '#5f7ea0');
  ctx.fillStyle = '#2d3135';
  ctx.fillRect(34, 172, 128, 6);
  if (step >= 2) {
    // Готовые кубики стопкой справа.
    cube(ctx, 168, 150, 34, '#a0563f');
    cube(ctx, 172, 124, 30, '#6f8a4a');
    // Пульт с лампами.
    metalPanel(ctx, 4, 120, 26, 40, '#4a5560', false, 3);
    ctx.fillStyle = '#ef5350';
    ctx.beginPath();
    ctx.arc(17, 132, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9ccc65';
    ctx.beginPath();
    ctx.arc(17, 146, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (step >= 3) hazard(ctx, 40, 150, 16, 22, 5);
};

const magnetCrane: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['magnet-crane'], 5);
  const yellow = step >= 3 ? '#ffc107' : '#c9a227';
  // Мачта-решётка.
  ctx.strokeStyle = yellow;
  ctx.lineWidth = 4;
  ctx.strokeRect(34, 40, 22, 136);
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let y = 40; y < 176; y += 18) {
    ctx.moveTo(34, y);
    ctx.lineTo(56, y + 18);
    ctx.moveTo(56, y);
    ctx.lineTo(34, y + 18);
  }
  ctx.stroke();
  // Стрела вправо и трос.
  ctx.fillStyle = yellow;
  ctx.beginPath();
  ctx.moveTo(30, 34);
  ctx.lineTo(186, 46);
  ctx.lineTo(186, 54);
  ctx.lineTo(30, 46);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2b2f33';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(170, 52);
  ctx.lineTo(170, 104);
  ctx.stroke();
  // Магнит-блин с дверцей машины.
  ctx.fillStyle = '#3a3f45';
  ctx.beginPath();
  ctx.ellipse(170, 110, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = step >= 3 ? steel(ctx, 144, 196) : '#5a6066';
  ctx.fillRect(144, 104, 52, 6);
  ctx.fillStyle = '#8d3b2f';
  roundRect(ctx, 150, 120, 40, 30, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,200,220,0.6)';
  ctx.fillRect(156, 124, 26, 10);
  // Противовес.
  ctx.fillStyle = '#4a4f55';
  ctx.fillRect(14, 30, 22, 20);
  if (step >= 2) {
    // Кабина крановщика со светом в окне.
    metalPanel(ctx, 56, 70, 34, 30, '#c9a227', false, 4);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(62, 76, 22, 12);
    glow(ctx, 73, 82, 24, '255,226,150', 0.35);
    // Куча лома под магнитом.
    ctx.fillStyle = '#5b4a3c';
    ctx.beginPath();
    ctx.moveTo(110, 178);
    ctx.quadraticCurveTo(160, 140, 214, 178);
    ctx.fill();
    tyre(ctx, 140, 166, 9);
    cube(ctx, 172, 154, 22, '#5f7ea0');
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(34, 40);
      ctx.lineTo(186, 50);
    }, ACCENT['magnet-crane'], 3);
};

const tyrePiles: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['tyre-piles'], 7);
  // Горы шин: стопки разной высоты.
  const stack = (cx: number, n: number, colors?: string[]) => {
    for (let i = 0; i < n; i++) tyreFlat(ctx, cx, 180 - i * 16, 26, 16, colors ? colors[i % colors.length] : '#1c1915');
  };
  const painted = step >= 3 ? ['#c0392b', '#f2f2f2', '#2e86c1', '#f1c40f'] : undefined;
  stack(46, 5, painted);
  stack(98, 3);
  stack(150, 4, painted);
  // Шины вповалку.
  tyre(ctx, 190, 164, 16);
  tyre(ctx, 124, 168, 12);
  if (step >= 2) {
    // Стеллаж для сортированных шин и качели из шины.
    ctx.fillStyle = '#6b4426';
    ctx.fillRect(176, 74, 6, 80);
    ctx.fillRect(208, 74, 6, 80);
    ctx.fillRect(170, 74, 48, 5);
    ctx.strokeStyle = '#8a7a66';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(186, 79);
    ctx.lineTo(188, 112);
    ctx.moveTo(204, 79);
    ctx.lineTo(202, 112);
    ctx.stroke();
    tyre(ctx, 195, 120, 13, step >= 3 ? '#f1c40f' : '#5d5952');
  }
};

const guardTrailer: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['guard-trailer'], 9);
  // Вагончик на колёсах: гофрированный короб.
  corrugated(ctx, 24, 88, 150, 74, step >= 3 ? '#4f8db8' : '#6e8796', 10);
  ctx.fillStyle = '#3a4650';
  ctx.fillRect(20, 82, 158, 8);
  ctx.fillRect(24, 160, 150, 6);
  tyre(ctx, 60, 170, 9);
  tyre(ctx, 140, 170, 9);
  // Дверь со ступенькой и окно.
  ctx.fillStyle = '#4b3a2e';
  ctx.fillRect(130, 104, 28, 56);
  ctx.fillStyle = '#c9a36a';
  ctx.fillRect(152, 132, 3, 6);
  ctx.fillStyle = '#5a5048';
  ctx.fillRect(126, 166, 36, 6);
  ctx.fillStyle = step >= 2 ? '#ffe9a8' : '#2a3036';
  ctx.fillRect(44, 102, 54, 28);
  ctx.strokeStyle = '#3a4650';
  ctx.lineWidth = 3;
  ctx.strokeRect(44, 102, 54, 28);
  ctx.beginPath();
  ctx.moveTo(71, 102);
  ctx.lineTo(71, 130);
  ctx.stroke();
  if (step >= 2) {
    glow(ctx, 71, 116, 34, '255,226,150', 0.3);
    // Лампа над дверью, кружка и стул сторожа.
    ctx.fillStyle = '#fff1c4';
    ctx.beginPath();
    ctx.arc(144, 98, 4, 0, Math.PI * 2);
    ctx.fill();
    glow(ctx, 144, 100, 22, '255,226,150', 0.4);
    ctx.fillStyle = '#7a4a26';
    ctx.fillRect(184, 140, 22, 4);
    ctx.fillRect(186, 144, 3, 30);
    ctx.fillRect(201, 144, 3, 30);
    ctx.fillRect(201, 118, 3, 24);
  }
  if (step >= 3) {
    // Антенна с огоньком и неон по крыше.
    ctx.strokeStyle = '#8a9298';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 82);
    ctx.lineTo(40, 58);
    ctx.stroke();
    ctx.fillStyle = '#ff5252';
    ctx.beginPath();
    ctx.arc(40, 57, 3, 0, Math.PI * 2);
    ctx.fill();
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(22, 86);
      ctx.lineTo(176, 86);
    }, ACCENT['guard-trailer'], 3);
  }
};

const dogHouse: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['dog-house'], 11);
  // Будка: стены из досок и двускатная крыша.
  ctx.fillStyle = '#8a5a34';
  ctx.fillRect(56, 112, 92, 64);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  for (let y = 124; y < 176; y += 12) {
    ctx.beginPath();
    ctx.moveTo(56, y);
    ctx.lineTo(148, y);
    ctx.stroke();
  }
  ctx.fillStyle = step >= 3 ? '#c0392b' : '#5a3a22';
  ctx.beginPath();
  ctx.moveTo(46, 116);
  ctx.lineTo(102, 76);
  ctx.lineTo(158, 116);
  ctx.closePath();
  ctx.fill();
  // Лаз.
  ctx.fillStyle = '#1d1410';
  ctx.beginPath();
  ctx.moveTo(84, 176);
  ctx.lineTo(84, 146);
  ctx.arc(102, 146, 18, Math.PI, 0);
  ctx.lineTo(120, 176);
  ctx.closePath();
  ctx.fill();
  // Пёс лежит у будки: туловище, голова, ухо, хвост.
  const fur = '#c98a4b';
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(176, 170, 26, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(154, 160, 12, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade(fur, -0.35);
  ctx.beginPath();
  ctx.ellipse(150, 152, 5, 8, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d1410';
  ctx.beginPath();
  ctx.arc(144, 162, 2.5, 0, Math.PI * 2);
  ctx.arc(155, 158, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = fur;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(200, 168);
  ctx.quadraticCurveTo(212, 160, 208, 150);
  ctx.stroke();
  // Миска.
  ctx.fillStyle = step >= 3 ? steel(ctx, 30, 50) : '#5a6066';
  ctx.beginPath();
  ctx.ellipse(36, 178, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (step >= 2) {
    // Табличка с косточкой над лазом и косточка у миски.
    ctx.fillStyle = '#e8d8b0';
    roundRect(ctx, 86, 116, 32, 14, 3);
    ctx.fill();
    const bone = (x: number, y: number, s: number) => {
      ctx.fillStyle = '#f5ecd6';
      ctx.fillRect(x - 6 * s, y - 1.5 * s, 12 * s, 3 * s);
      for (const dx of [-6, 6]) for (const dy of [-2, 2]) {
        ctx.beginPath();
        ctx.arc(x + dx * s, y + dy * s, 2.4 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    bone(102, 123, 0.9);
    bone(58, 182, 1);
  }
  if (step >= 3) {
    // Гирлянда по крыше.
    const colors = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff'];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const x = 48 + t * 108;
      const y = 118 - (1 - Math.abs(t - 0.5) * 2) * 40 + 4;
      glow(ctx, x, y, 7, '255,240,200', 0.5);
      ctx.fillStyle = colors[k % 4];
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
};

const gates: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT.gates, 13, false);
  // Кирпичные столбы ворот.
  for (const x of [18, 180]) {
    ctx.fillStyle = '#7d3f2b';
    ctx.fillRect(x, 60, 22, 116);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 68; y < 176; y += 10) ctx.fillRect(x, y, 22, 2);
    ctx.fillStyle = '#5a5048';
    ctx.fillRect(x - 3, 54, 28, 8);
  }
  // Створки: рама и сетка, одна приоткрыта.
  const leaf = (x0: number, x1: number) => {
    mesh(ctx, x0, 78, x1 - x0, 92, 'rgba(170,178,184,0.65)', 9);
    ctx.strokeStyle = step >= 3 ? '#d84a3a' : '#7d858c';
    ctx.lineWidth = 5;
    ctx.strokeRect(x0, 78, x1 - x0, 92);
    ctx.lineWidth = 3;
    ctx.strokeStyle = step >= 3 ? '#d84a3a' : '#7d858c';
    ctx.beginPath();
    ctx.moveTo(x0, 170);
    ctx.lineTo(x1, 78);
    ctx.stroke();
  };
  leaf(42, 108);
  leaf(114, 176);
  // Цепь с замком на стыке.
  ctx.fillStyle = '#c9a036';
  roundRect(ctx, 104, 118, 14, 16, 3);
  ctx.fill();
  if (step >= 2) {
    // Арка-вывеска над воротами.
    ctx.fillStyle = shade(ACCENT.gates, -0.3);
    roundRect(ctx, 30, 26, 160, 24, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(50, 36, 120, 4);
    ctx.fillStyle = '#5a5048';
    ctx.fillRect(40, 50, 4, 10);
    ctx.fillRect(176, 50, 4, 10);
    // Фонари на столбах.
    for (const x of [29, 191]) {
      glow(ctx, x, 48, 20, '255,226,150', 0.45);
      ctx.fillStyle = '#fff1c4';
      ctx.beginPath();
      ctx.arc(x, 48, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (step >= 3) {
    // Неоновые лампочки по арке.
    for (let x = 40; x <= 180; x += 14) {
      glow(ctx, x, 30, 6, '255,220,200', 0.6);
      ctx.fillStyle = '#ffe0d0';
      ctx.beginPath();
      ctx.arc(x, 30, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(30, 50);
      ctx.lineTo(190, 50);
    }, ACCENT.gates, 3);
  }
};

const sortingBelt: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['sorting-belt'], 15);
  // Наклонная лента на опорах.
  ctx.fillStyle = '#4a4f55';
  for (const [x, h] of [[40, 30], [110, 56], [176, 82]] as const) ctx.fillRect(x, 176 - h, 6, h);
  ctx.save();
  ctx.translate(24, 146);
  ctx.rotate(-0.36);
  ctx.fillStyle = '#26282b';
  roundRect(ctx, 0, 0, 190, 16, 8);
  ctx.fill();
  ctx.fillStyle = step >= 3 ? steel(ctx, 0, 190) : '#5a6066';
  for (let x = 8; x < 186; x += 16) {
    ctx.beginPath();
    ctx.arc(x, 8, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Лом на ленте: гайка, шестерёнка, кусок трубы.
  ctx.fillStyle = '#8f969c';
  ctx.fillRect(30, -10, 14, 10);
  ctx.fillStyle = '#c9a036';
  ctx.beginPath();
  ctx.arc(86, -6, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a0563f';
  ctx.fillRect(130, -8, 24, 8);
  ctx.restore();
  // Баки для сортировки под лентой.
  const bin = (x: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, 150);
    ctx.lineTo(x + 34, 150);
    ctx.lineTo(x + 30, 178);
    ctx.lineTo(x + 4, 178);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade(color, -0.3);
    ctx.fillRect(x - 2, 148, 38, 5);
  };
  bin(56, '#3d7a46');
  if (step >= 2) {
    bin(98, '#2e6a9a');
    bin(140, '#a8452f');
    // Шкаф управления.
    metalPanel(ctx, 186, 128, 26, 44, '#4a5560', false, 3);
    ctx.fillStyle = '#9ccc65';
    ctx.beginPath();
    ctx.arc(199, 140, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(26, 140);
      ctx.lineTo(206, 72);
    }, ACCENT['sorting-belt'], 3);
};

/** Морской контейнер: гофра, рамка, двери с запорами. */
function container(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, stripe?: string) {
  corrugated(ctx, x, y, w, h, color, 8);
  ctx.strokeStyle = shade(color, -0.4);
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = shade(color, -0.4);
  for (const dx of [w - 22, w - 12]) ctx.fillRect(x + dx, y + 4, 2, h - 8);
  if (stripe) {
    ctx.fillStyle = stripe;
    ctx.fillRect(x + 6, y + h / 2 - 3, w - 34, 6);
  }
}

const containers: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT.containers, 17);
  const stripe = step >= 3 ? '#f5f0e0' : undefined;
  container(ctx, 14, 128, 112, 48, '#8a3b2f', stripe);
  container(ctx, 122, 128, 86, 48, '#2f6a8a', stripe);
  if (step >= 2) {
    container(ctx, 40, 82, 120, 46, '#4f7a3a', stripe);
    // Лестница наверх.
    ctx.strokeStyle = '#c9a036';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(176, 176);
    ctx.lineTo(166, 82);
    ctx.moveTo(190, 176);
    ctx.lineTo(180, 82);
    for (let k = 0; k < 7; k++) {
      const y = 170 - k * 14;
      ctx.moveTo(176 - k * 1.5, y);
      ctx.lineTo(190 - k * 1.5, y);
    }
    ctx.stroke();
  }
  if (step >= 3) {
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(40, 80);
      ctx.lineTo(160, 80);
    }, ACCENT.containers, 3);
    hazard(ctx, 14, 170, 112, 6, 6);
  }
};

const busCafe: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['bus-cafe'], 19);
  const body = step >= 3 ? '#e8b923' : '#b59a52';
  // Кузов автобуса с окнами.
  ctx.fillStyle = body;
  roundRect(ctx, 14, 84, 176, 76, 14);
  ctx.fill();
  ctx.fillStyle = shade(body, -0.35);
  ctx.fillRect(14, 140, 176, 8);
  ctx.fillStyle = step >= 2 ? '#ffe9a8' : '#2a3036';
  for (let x = 26; x < 150; x += 30) ctx.fillRect(x, 96, 24, 26);
  ctx.fillStyle = '#2a3036';
  roundRect(ctx, 158, 94, 26, 44, 4);
  ctx.fill();
  if (step >= 2) glow(ctx, 90, 110, 70, '255,226,150', 0.25);
  // Без колёс — на кирпичах.
  ctx.fillStyle = '#7d3f2b';
  for (const x of [38, 150]) ctx.fillRect(x, 160, 24, 16);
  // Тент над окнами.
  const awning = ['#e74c3c', '#f5f0e0'];
  for (let k = 0; k < 8; k++) {
    ctx.fillStyle = awning[k % 2];
    ctx.beginPath();
    ctx.moveTo(20 + k * 17, 80);
    ctx.lineTo(37 + k * 17, 80);
    ctx.lineTo(37 + k * 17, 92);
    ctx.lineTo(20 + k * 17, 92);
    ctx.closePath();
    ctx.fill();
  }
  if (step >= 2) {
    // Столик с зонтиком.
    ctx.fillStyle = '#7a4a26';
    ctx.fillRect(196, 150, 4, 26);
    ctx.fillRect(186, 148, 24, 4);
    ctx.fillStyle = ACCENT['bus-cafe'];
    ctx.beginPath();
    ctx.moveTo(176, 122);
    ctx.quadraticCurveTo(198, 100, 220, 122);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a3519';
    ctx.fillRect(197, 122, 2, 26);
  }
  if (step >= 3)
    // Неоновая кружка на крыше.
    neon(ctx, () => {
      ctx.beginPath();
      ctx.rect(84, 52, 24, 26);
      ctx.moveTo(108, 58);
      ctx.arc(108, 65, 7, -Math.PI / 2, Math.PI / 2);
      ctx.moveTo(90, 46);
      ctx.quadraticCurveTo(94, 40, 90, 34);
      ctx.moveTo(100, 46);
      ctx.quadraticCurveTo(104, 40, 100, 34);
    }, ACCENT['bus-cafe'], 3);
};

const floodlights: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT.floodlights, 21, false);
  // Мачта с прожекторами и лучами.
  const mast = (x: number, top: number, lit: boolean, color: string) => {
    ctx.fillStyle = step >= 3 ? steel(ctx, x - 4, x + 4) : '#5a6066';
    ctx.fillRect(x - 4, top, 8, 176 - top);
    ctx.fillStyle = '#3a3f45';
    ctx.fillRect(x - 22, top - 4, 44, 6);
    for (const dx of [-14, 0, 14]) {
      ctx.fillStyle = '#2b2f33';
      roundRect(ctx, x + dx - 6, top - 18, 12, 14, 2);
      ctx.fill();
      ctx.fillStyle = lit ? '#fffbe0' : '#6b7178';
      ctx.fillRect(x + dx - 4, top - 8, 8, 3);
    }
    if (lit) {
      // Луч вниз-вперёд.
      const g = ctx.createLinearGradient(x, top, x, 176);
      g.addColorStop(0, `rgba(${color},0.4)`);
      g.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 20, top - 4);
      ctx.lineTo(x + 20, top - 4);
      ctx.lineTo(x + 60, 176);
      ctx.lineTo(x - 60, 176);
      ctx.closePath();
      ctx.fill();
      glow(ctx, x, top - 10, 30, color, 0.5);
    }
  };
  // Генератор у основания.
  metalPanel(ctx, 132, 146, 56, 30, '#c9a227', true, 4);
  ctx.fillStyle = '#2b2f33';
  for (let k = 0; k < 4; k++) ctx.fillRect(140 + k * 10, 152, 5, 16);
  mast(70, 46, true, step >= 3 ? '200,240,255' : '255,240,190');
  if (step >= 2) mast(168, 70, true, step >= 3 ? '255,200,240' : '255,240,190');
  if (step >= 3) hazard(ctx, 132, 170, 56, 6, 6);
};

export const SCRAPYARD_ART: Record<string, Draw> = {
  press,
  'magnet-crane': magnetCrane,
  'tyre-piles': tyrePiles,
  'guard-trailer': guardTrailer,
  'dog-house': dogHouse,
  gates,
  'sorting-belt': sortingBelt,
  containers,
  'bus-cafe': busCafe,
  floodlights,
};

// ---------------------------------------------------------------------------
// Двор «Свалки»: утоптанная земля и забор из гофролиста

/** Плитка земли двора (256 × 256, бесшовная). */
export function drawDirtTile(ctx: Ctx, speckle: (n: number, colors: string[], rMin: number, rMax: number, seed: number) => void) {
  ctx.fillStyle = '#5a4936';
  ctx.fillRect(0, 0, 256, 256);
  speckle(110, ['rgba(30,20,10,0.25)', 'rgba(170,140,100,0.18)'], 1.5, 5, 13);
  // Лужа масла.
  ctx.fillStyle = 'rgba(15,12,10,0.3)';
  ctx.beginPath();
  ctx.ellipse(70, 180, 30, 12, -0.2, 0, Math.PI * 2);
  ctx.fill();
}

/** Плитка задней стены (256 × 128): листы гофры разного цвета, ржавые подтёки. */
export function drawFenceTile(ctx: Ctx) {
  const colors = ['#6e7b84', '#7b6e5c', '#5f6f63', '#80766a'];
  for (let i = 0; i < 4; i++) corrugated(ctx, i * 64, 0, 64, 128, colors[i], 10);
  ctx.fillStyle = 'rgba(150,80,30,0.35)';
  for (const [x, w] of [[20, 6], [100, 4], [170, 8], [230, 5]] as const) ctx.fillRect(x, 20, w, 90);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i <= 4; i++) ctx.fillRect(i * 64 - 1, 0, 2, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 0, 256, 128);
}

// ---------------------------------------------------------------------------
// Машина мечты «Свалки»: старый пикап по этапам (0 — под брезентом … 8 — выезд). Кадр 920 × 350.

const PICKUP_PAINT = '#2f7f74';
const PRIMER = '#8f969c';

export function drawPickup(ctx: Ctx, stage: number) {
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(455, 330, 430, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  if (stage === 0) {
    // Под брезентом: горб кабины справа, плоский кузов слева.
    for (const wx of [210, 700]) cinderBlock(ctx, wx);
    ctx.fillStyle = '#6b5a3a';
    ctx.beginPath();
    ctx.moveTo(20, 290);
    ctx.lineTo(30, 170);
    ctx.quadraticCurveTo(40, 150, 80, 150);
    ctx.lineTo(470, 150);
    ctx.quadraticCurveTo(500, 60, 600, 60);
    ctx.quadraticCurveTo(660, 60, 680, 140);
    ctx.quadraticCurveTo(880, 150, 900, 290);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 6;
    for (const [x0, x1] of [[160, 150], [380, 400], [600, 640], [800, 840]] as const) {
      ctx.beginPath();
      ctx.moveTo(x0, x0 > 500 && x0 < 700 ? 80 : 160);
      ctx.quadraticCurveTo((x0 + x1) / 2 + 16, 220, x1, 288);
      ctx.stroke();
    }
    // Верёвки, которыми прихвачен брезент.
    ctx.strokeStyle = '#c9b48a';
    ctx.lineWidth = 4;
    for (const x of [260, 760]) {
      ctx.beginPath();
      ctx.moveTo(x, 150);
      ctx.lineTo(x + 10, 290);
      ctx.stroke();
    }
    ctx.fillStyle = '#56482e';
    ctx.fillRect(20, 278, 880, 12);
    return;
  }
  const paint = stage >= 5 ? PICKUP_PAINT : PRIMER;
  const chrome = stage >= 6;
  if (stage < 4) for (const wx of [210, 700]) cinderBlock(ctx, wx);
  // Кабина: округлая крыша, лобовое стекло наклонено вперёд (вправо).
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.moveTo(470, 166);
  ctx.lineTo(486, 82);
  ctx.quadraticCurveTo(490, 62, 512, 62);
  ctx.lineTo(610, 62);
  ctx.quadraticCurveTo(630, 62, 642, 80);
  ctx.lineTo(700, 166);
  ctx.closePath();
  ctx.fill();
  // Стёкла (этап 7) или пустые проёмы.
  if (stage >= 7) {
    const glass = ctx.createLinearGradient(0, 76, 0, 156);
    glass.addColorStop(0, '#24323b');
    glass.addColorStop(1, '#6c8794');
    ctx.fillStyle = glass;
  } else ctx.fillStyle = '#17191b';
  ctx.beginPath();
  ctx.moveTo(500, 156);
  ctx.lineTo(510, 82);
  ctx.lineTo(590, 82);
  ctx.lineTo(590, 156);
  ctx.closePath();
  ctx.moveTo(606, 156);
  ctx.lineTo(606, 82);
  ctx.lineTo(632, 82);
  ctx.lineTo(680, 156);
  ctx.closePath();
  ctx.fill();
  if (stage >= 7) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(530, 82);
    ctx.lineTo(556, 82);
    ctx.lineTo(530, 156);
    ctx.lineTo(506, 156);
    ctx.closePath();
    ctx.fill();
  }
  // Капот спереди (справа), кузов-платформа сзади (слева).
  const g = ctx.createLinearGradient(0, 160, 0, 270);
  g.addColorStop(0, stage >= 5 ? '#cfeee8' : '#c9cdd1');
  g.addColorStop(0.12, paint);
  g.addColorStop(1, shade(paint, -0.35));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(470, 160);
  ctx.lineTo(820, 166);
  ctx.quadraticCurveTo(880, 170, 890, 210);
  ctx.lineTo(894, 266);
  ctx.lineTo(470, 266);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = shade(paint, -0.5);
  ctx.lineWidth = 3;
  ctx.stroke();
  // Кузов-платформа: борт и задний откидной борт.
  ctx.fillStyle = g;
  roundRect(ctx, 24, 170, 450, 96, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = shade(paint, -0.25);
  ctx.fillRect(30, 162, 440, 12);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 3;
  for (const y of [196, 222]) {
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(460, y);
    ctx.stroke();
  }
  if (stage < 5) {
    // Пятна шпаклёвки на грунте.
    ctx.fillStyle = 'rgba(214,200,160,0.55)';
    for (const [x, y, r] of [[140, 210, 22], [560, 226, 18], [800, 200, 24]] as const) {
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Дверь кабины.
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(490, 166);
  ctx.lineTo(490, 258);
  ctx.moveTo(690, 166);
  ctx.lineTo(690, 258);
  ctx.stroke();
  if (chrome) {
    // Ручка, решётка радиатора, бамперы.
    ctx.fillStyle = '#d9d6cc';
    ctx.fillRect(640, 196, 34, 8);
    ctx.fillStyle = steel(ctx, 878, 912);
    roundRect(ctx, 878, 218, 34, 30, 8);
    ctx.fill();
    roundRect(ctx, 8, 222, 26, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#ece8dc';
    ctx.fillRect(480, 236, 400, 5);
  }
  // Рама снизу.
  if (stage >= 2) {
    ctx.fillStyle = '#2b2f33';
    roundRect(ctx, 0, 262, 912, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#8a9096';
    for (let x = 24; x < 900; x += 56) {
      ctx.beginPath();
      ctx.arc(x, 273, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (stage < 5) {
      ctx.fillStyle = 'rgba(176,96,40,0.6)';
      for (const x of [110, 440, 820]) ctx.fillRect(x, 264, 46, 18);
    }
  }
  // Колёсные арки и колёса.
  for (const wx of [210, 700]) {
    ctx.fillStyle = '#140e0b';
    ctx.beginPath();
    ctx.arc(wx, 266, 72, Math.PI, Math.PI * 2);
    ctx.fill();
    if (stage >= 4) carWheel(ctx, wx, chrome);
  }
  // Двигатель (этап 3): капот поднят, мотор виден, пока не поставлены фары.
  if (stage >= 3 && stage < 7) {
    ctx.fillStyle = '#3a3f45';
    roundRect(ctx, 730, 128, 120, 38, 6);
    ctx.fill();
    ctx.fillStyle = steel(ctx, 734, 846);
    for (let k = 0; k < 4; k++) ctx.fillRect(742 + k * 26, 114, 16, 18);
    ctx.fillStyle = paint;
    ctx.save();
    ctx.translate(706, 162);
    ctx.rotate(-0.7);
    ctx.fillRect(0, -10, 180, 12);
    ctx.restore();
  }
  // Фары (этап 7) — круглые, на крыльях; до этого пустые гнёзда.
  if (stage >= 7) {
    glow(ctx, 870, 190, 60, '255,236,170', stage >= 8 ? 0.9 : 0.5);
    const lamp = ctx.createRadialGradient(868, 190, 2, 868, 190, 18);
    lamp.addColorStop(0, '#fffbe6');
    lamp.addColorStop(1, '#f2c75a');
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.arc(868, 190, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff3b2f';
    roundRect(ctx, 26, 180, 14, 26, 4);
    ctx.fill();
  } else {
    ctx.fillStyle = '#17191b';
    ctx.beginPath();
    ctx.arc(868, 190, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  // Выезд (этап 8): деревянные борта, запаска в кузове, полоса и блики.
  if (stage >= 8) {
    ctx.fillStyle = '#9a6234';
    for (let k = 0; k < 3; k++) ctx.fillRect(40 + k * 150, 128, 120, 12);
    ctx.fillStyle = '#7a4a26';
    for (const x of [40, 190, 340, 450]) ctx.fillRect(x, 128, 8, 40);
    tyre(ctx, 300, 150, 28, '#c4c8cc');
    ctx.fillStyle = '#f5f0e0';
    ctx.fillRect(480, 214, 400, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (const [x, y] of [[160, 176], [560, 70], [820, 180]] as const) {
      ctx.beginPath();
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x + 4, y - 4);
      ctx.lineTo(x + 16, y);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x, y + 16);
      ctx.lineTo(x - 4, y + 4);
      ctx.lineTo(x - 16, y);
      ctx.lineTo(x - 4, y - 4);
      ctx.closePath();
      ctx.fill();
    }
  }
}
