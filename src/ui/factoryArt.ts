// Рисунки района «Завод» в мастерской (этап 10.3), всё на canvas, кадр постройки — 220 × 200, как у «Гаража» и «Свалки».
// Каждая постройка — бетонная площадка цеха с жёлтой разметкой, за ней стена цеха из гофролиста с рядом окон,
// спереди — своё оборудование. Ночная палитра: сталь, бетон, жёлтая разметка, оранжевые сигнальные огни.
// «Улучшено» — табличка, рабочий прожектор и больше оборудования; «Тюнинг» — неон по контуру, хром и полосы «осторожно».
// «Руины» делает общий ruin() в workshopArt.ts поверх ступени 1. Машина мечты района — гоночный болид (drawRacer, кадр 920 × 350).
// Примитивы — src/ui/paint.ts.

import { carWheel, cinderBlock, corrugated, glow, groundShadow, hazard, metalPanel, neon, rivet, rng, roundRect, shade, shutter, steel, tyre, type Ctx } from './paint';

type Draw = (ctx: Ctx, step: number) => void;

/** Цвет постройки: табличка, неон, акценты. */
const ACCENT: Record<string, string> = {
  conveyor: '#ff9100',
  'paint-booth': '#e040fb',
  dyno: '#00e5ff',
  'race-box': '#ff1744',
  'car-wash': '#40c4ff',
  hangar: '#c6ff00',
  'gantry-crane': '#ffd600',
  'retro-museum': '#ffab40',
  billboard: '#f50057',
  'hq-trailer': '#69f0ae',
};

/** Жёлтая заводская разметка. */
const MARK = '#e8b923';
/** Оранжевый сигнальный огонь. */
const SIGNAL = '#ff8f00';

// ---------------------------------------------------------------------------
// Общий участок

/**
 * Бетонная площадка с жёлтой разметкой, за ней стена цеха (гофролист, ряд окон под крышей);
 * с «Улучшено» — табличка на стене и рабочий прожектор, с «Тюнинга» — неон по верху стены и полосы «осторожно» на площадке.
 */
function lot(ctx: Ctx, step: number, accent: string, seed: number, wall = true) {
  groundShadow(ctx, 110, 194, 104, 6, 0.35);
  // Бетонная площадка в перспективе.
  ctx.fillStyle = '#5b5a57';
  ctx.beginPath();
  ctx.moveTo(4, 196);
  ctx.lineTo(216, 196);
  ctx.lineTo(206, 174);
  ctx.lineTo(14, 174);
  ctx.closePath();
  ctx.fill();
  // Шов плит и пятна масла.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(10, 184, 200, 1.5);
  const r = rng(seed);
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = 'rgba(15,12,10,0.3)';
    ctx.beginPath();
    ctx.ellipse(30 + r() * 160, 180 + r() * 12, 4 + r() * 8, 1.5 + r() * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Жёлтая разметка: линия по краю площадки.
  ctx.fillStyle = MARK;
  ctx.beginPath();
  ctx.moveTo(14, 176);
  ctx.lineTo(206, 176);
  ctx.lineTo(207, 179);
  ctx.lineTo(13, 179);
  ctx.closePath();
  ctx.fill();
  if (step >= 3) hazard(ctx, 18, 188, 184, 6, 8);
  if (!wall) return;
  // Стена цеха: гофролист на бетонном цоколе.
  corrugated(ctx, 12, 50, 196, 124, '#4d5964', 10);
  ctx.fillStyle = '#5f5d58';
  ctx.fillRect(12, 156, 196, 18);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(12, 156, 196, 2);
  // Ряд окон под крышей (ночью — синеватые, с «Улучшено» — горят).
  for (let x = 22; x < 200; x += 36) {
    ctx.fillStyle = '#2b3238';
    ctx.fillRect(x - 2, 60, 28, 18);
    ctx.fillStyle = step >= 2 ? '#ffe3a0' : '#3d5566';
    ctx.fillRect(x, 62, 24, 14);
    ctx.fillStyle = '#2b3238';
    ctx.fillRect(x + 11, 62, 2, 14);
    ctx.fillRect(x, 68, 24, 2);
  }
  if (step >= 2) glow(ctx, 110, 70, 110, '255,214,140', 0.18);
  // Карниз крыши.
  ctx.fillStyle = '#353c42';
  ctx.fillRect(8, 44, 204, 8);
  if (step >= 2) {
    // Табличка на стене справа.
    ctx.fillStyle = shade(accent, -0.3);
    roundRect(ctx, 150, 86, 50, 18, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(158, 93, 34, 4);
    // Рабочий прожектор на кронштейне слева.
    ctx.strokeStyle = '#3a3f45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(12, 92);
    ctx.lineTo(26, 92);
    ctx.stroke();
    ctx.fillStyle = '#2b2f33';
    roundRect(ctx, 22, 84, 16, 14, 3);
    ctx.fill();
    ctx.fillStyle = '#fff4cf';
    ctx.fillRect(36, 86, 3, 10);
    glow(ctx, 50, 100, 40, '255,236,180', 0.3);
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(10, 54);
      ctx.lineTo(210, 54);
    }, accent, 4);
}

/** Сигнальный маячок: колпак и оранжевое свечение. */
function beacon(ctx: Ctx, x: number, y: number, lit = true) {
  ctx.fillStyle = '#2b2f33';
  ctx.fillRect(x - 5, y, 10, 4);
  ctx.fillStyle = lit ? SIGNAL : '#6b4a2a';
  ctx.beginPath();
  ctx.arc(x, y, 5, Math.PI, 0);
  ctx.fill();
  if (lit) glow(ctx, x, y - 2, 16, '255,160,40', 0.55);
}

/** Картонный ящик-коробка с лентой. */
function crate(ctx: Ctx, x: number, y: number, w: number, h: number, color = '#b0844f') {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = shade(color, -0.25);
  ctx.fillRect(x, y + h - 3, w, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(x + w / 2 - 2, y, 4, h);
}

/** Пульт: шкаф с двумя лампами. */
function panel(ctx: Ctx, x: number, y: number, w: number, h: number) {
  metalPanel(ctx, x, y, w, h, '#4a5560', false, 3);
  ctx.fillStyle = '#ef5350';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + 10, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9ccc65';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + 22, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Постройки «Завода»

const conveyor: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT.conveyor, 3);
  // Ножки ленты.
  ctx.fillStyle = '#3d4247';
  for (const x of [34, 104, 174]) ctx.fillRect(x, 148, 6, 28);
  if (step >= 3) for (const x of [34, 104, 174]) hazard(ctx, x, 160, 6, 14, 4);
  // Лента на роликах.
  ctx.fillStyle = '#26282b';
  roundRect(ctx, 18, 132, 184, 18, 9);
  ctx.fill();
  ctx.fillStyle = step >= 3 ? steel(ctx, 18, 202) : '#5a6066';
  for (let x = 28; x < 198; x += 16) {
    ctx.beginPath();
    ctx.arc(x, 141, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#1b1c1e';
  ctx.fillRect(22, 130, 176, 4);
  // Ящики на ленте.
  crate(ctx, 44, 108, 30, 22);
  crate(ctx, 120, 112, 24, 18, '#9c7444');
  // Мотор-редуктор у левого края.
  metalPanel(ctx, 10, 146, 24, 20, '#3b6e8f', false, 3);
  if (step >= 2) {
    // Ещё ящик, лоток-скат справа и пульт.
    crate(ctx, 160, 104, 30, 26, '#c09058');
    ctx.fillStyle = '#7b848c';
    ctx.beginPath();
    ctx.moveTo(196, 132);
    ctx.lineTo(214, 160);
    ctx.lineTo(214, 166);
    ctx.lineTo(194, 138);
    ctx.closePath();
    ctx.fill();
    panel(ctx, 60, 150, 22, 26);
    beacon(ctx, 71, 146);
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(22, 152);
      ctx.lineTo(198, 152);
    }, ACCENT.conveyor, 3);
};

const paintBooth: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['paint-booth'], 5);
  // Короб камеры.
  metalPanel(ctx, 36, 84, 150, 92, step >= 3 ? '#c8ccd0' : '#8d9399', true, 4);
  // Шлюз: проём со шторками-полосами.
  ctx.fillStyle = '#1d2126';
  ctx.fillRect(84, 104, 56, 72);
  ctx.fillStyle = 'rgba(170,210,230,0.45)';
  for (let x = 86; x < 138; x += 9) ctx.fillRect(x, 106, 7, 70);
  // Окно камеры: внутри туман краски.
  ctx.fillStyle = step >= 2 ? '#f3d9f7' : '#3a4048';
  ctx.fillRect(46, 104, 28, 22);
  ctx.fillRect(150, 104, 28, 22);
  if (step >= 2) glow(ctx, 112, 120, 70, '240,180,255', 0.22);
  // Вытяжка на крыше: короб, труба, вентилятор.
  ctx.fillStyle = step >= 3 ? steel(ctx, 70, 96) : '#6b7178';
  ctx.fillRect(70, 52, 24, 34);
  ctx.fillStyle = '#4a4f55';
  ctx.fillRect(64, 46, 36, 8);
  ctx.fillStyle = '#2b2f33';
  ctx.beginPath();
  ctx.arc(150, 76, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a9298';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let a = 0; a < 3; a++) {
    const t = (a / 3) * Math.PI * 2 + 0.3;
    ctx.moveTo(150, 76);
    ctx.lineTo(150 + Math.cos(t) * 10, 76 + Math.sin(t) * 10);
  }
  ctx.stroke();
  if (step >= 2) {
    // Банки краски у камеры и краскопульт на крюке.
    for (const [x, c] of [[192, '#e53935'], [204, '#1e88e5'], [198, '#fdd835']] as const) {
      const y = x === 198 ? 150 : 162;
      ctx.fillStyle = c;
      ctx.fillRect(x - 5, y, 10, 14);
      ctx.fillStyle = steel(ctx, x - 5, x + 5);
      ctx.fillRect(x - 5, y, 10, 3);
    }
    ctx.fillStyle = '#3a3f45';
    ctx.fillRect(20, 120, 12, 6);
    ctx.fillRect(24, 126, 4, 14);
    ctx.fillStyle = '#7b848c';
    ctx.beginPath();
    ctx.arc(26, 116, 6, 0, Math.PI * 2);
    ctx.fill();
    beacon(ctx, 112, 84);
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.rect(36, 84, 150, 92);
    }, ACCENT['paint-booth'], 3);
};

const dyno: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT.dyno, 7);
  // Яма стенда с роликами.
  ctx.fillStyle = '#26282b';
  roundRect(ctx, 30, 166, 120, 14, 4);
  ctx.fill();
  for (const x of [62, 118]) {
    ctx.fillStyle = step >= 3 ? steel(ctx, x - 16, x + 16) : '#6b7178';
    ctx.beginPath();
    ctx.ellipse(x, 168, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - 16, 168, 32, 2);
  }
  // Вентилятор-обдув.
  ctx.fillStyle = '#3a3f45';
  roundRect(ctx, 150, 118, 40, 46, 6);
  ctx.fill();
  ctx.strokeStyle = '#8a9298';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(170, 140, 15, 0, Math.PI * 2);
  for (let a = 0; a < 4; a++) {
    const t = (a / 4) * Math.PI * 2 + 0.5;
    ctx.moveTo(170, 140);
    ctx.lineTo(170 + Math.cos(t) * 13, 140 + Math.sin(t) * 13);
  }
  ctx.stroke();
  ctx.fillStyle = '#3a3f45';
  ctx.fillRect(166, 164, 8, 12);
  // Монитор на стойке с графиком мощности.
  ctx.fillStyle = '#3a3f45';
  ctx.fillRect(48, 120, 5, 46);
  ctx.fillStyle = '#1b1f24';
  roundRect(ctx, 22, 86, 58, 38, 4);
  ctx.fill();
  ctx.fillStyle = step >= 2 ? '#0d2a33' : '#1f2a30';
  ctx.fillRect(26, 90, 50, 30);
  ctx.strokeStyle = step >= 2 ? '#4dd0e1' : '#4a6a70';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 116);
  ctx.quadraticCurveTo(44, 114, 52, 102);
  ctx.quadraticCurveTo(62, 92, 74, 98);
  ctx.stroke();
  if (step >= 2) {
    glow(ctx, 51, 105, 34, '120,230,255', 0.3);
    // Второй экран, тележка с инструментом и кабель к яме.
    ctx.fillStyle = '#1b1f24';
    roundRect(ctx, 86, 92, 40, 28, 3);
    ctx.fill();
    ctx.fillStyle = '#0d2a33';
    ctx.fillRect(89, 95, 34, 22);
    ctx.fillStyle = '#4dd0e1';
    for (let k = 0; k < 4; k++) ctx.fillRect(92 + k * 8, 112 - k * 4, 5, 4 + k * 4);
    ctx.fillStyle = '#3a3f45';
    ctx.fillRect(104, 120, 4, 46);
    metalPanel(ctx, 192, 138, 22, 30, '#b23b2e', false, 3);
    ctx.fillStyle = '#2b2f33';
    ctx.fillRect(196, 168, 4, 6);
    ctx.fillRect(206, 168, 4, 6);
    ctx.strokeStyle = '#1b1c1e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(51, 166);
    ctx.quadraticCurveTo(70, 180, 90, 172);
    ctx.stroke();
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.rect(22, 86, 58, 38);
    }, ACCENT.dyno, 3);
};

const raceBox: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['race-box'], 9);
  // Стойка с инструментом: перфопанель с ключами.
  metalPanel(ctx, 20, 84, 70, 66, '#5a6470', false, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  for (let y = 90; y < 146; y += 8) for (let x = 26; x < 86; x += 8) ctx.fillRect(x, y, 2, 2);
  ctx.fillStyle = step >= 3 ? steel(ctx, 26, 86) : '#9aa1a6';
  for (let k = 0; k < 4; k++) ctx.fillRect(30 + k * 14, 94, 4, 24 + (k % 2) * 6);
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(28, 128, 54, 6);
  ctx.fillStyle = '#3a3f45';
  ctx.fillRect(22, 150, 6, 26);
  ctx.fillRect(82, 150, 6, 26);
  // Стопки шин-сликов (гладкие, с цветной полосой на боковине).
  const slick = (cx: number, n: number, band: string) => {
    for (let i = 0; i < n; i++) {
      const y = 178 - i * 16;
      ctx.fillStyle = '#17140f';
      roundRect(ctx, cx - 22, y - 16, 44, 16, 7);
      ctx.fill();
      ctx.fillStyle = band;
      ctx.fillRect(cx - 18, y - 9, 36, 2);
    }
  };
  slick(122, 4, step >= 3 ? '#ff1744' : '#9c9c9c');
  slick(170, 3, step >= 3 ? '#ffd600' : '#9c9c9c');
  if (step >= 2) {
    // Домкрат-«лягушка» и пит-табло на стойке.
    ctx.fillStyle = '#d84315';
    ctx.fillRect(196, 168, 18, 8);
    ctx.fillStyle = steel(ctx, 190, 214);
    ctx.fillRect(190, 156, 4, 14);
    ctx.fillRect(176, 154, 18, 4);
    ctx.fillStyle = '#3a3f45';
    ctx.fillRect(110, 84, 4, 30);
    ctx.fillStyle = '#1b1f24';
    roundRect(ctx, 96, 70, 32, 18, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd600';
    for (let k = 0; k < 3; k++) ctx.fillRect(100 + k * 9, 76, 6, 6);
    beacon(ctx, 55, 84);
  }
  if (step >= 3) {
    hazard(ctx, 20, 150, 70, 6, 6);
    neon(ctx, () => {
      ctx.beginPath();
      ctx.rect(20, 84, 70, 66);
    }, ACCENT['race-box'], 3);
  }
};

const carWash: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['car-wash'], 11);
  // Портал мойки: две стойки и балка.
  const frame = step >= 3 ? steel(ctx, 30, 190) : '#6b7178';
  ctx.fillStyle = frame;
  ctx.fillRect(26, 76, 12, 100);
  ctx.fillRect(182, 76, 12, 100);
  metalPanel(ctx, 20, 66, 180, 18, '#2f6a8a', false, 3);
  // Щётки: вертикальные ворсистые цилиндры.
  const brush = (x: number, color: string) => {
    ctx.fillStyle = '#4a4f55';
    ctx.fillRect(x - 2, 84, 4, 8);
    ctx.fillStyle = color;
    roundRect(ctx, x - 16, 92, 32, 78, 12);
    ctx.fill();
    ctx.strokeStyle = shade(color, -0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let y = 98; y < 168; y += 8) {
      ctx.moveTo(x - 14, y);
      ctx.lineTo(x + 14, y + 4);
    }
    ctx.stroke();
  };
  brush(64, '#1e88e5');
  brush(156, '#1e88e5');
  // Капли воды и лужа.
  ctx.fillStyle = 'rgba(130,200,240,0.7)';
  const r = rng(12);
  for (let k = 0; k < 10; k++) {
    const x = 84 + r() * 52;
    const y = 96 + r() * 70;
    ctx.beginPath();
    ctx.ellipse(x, y, 1.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(120,180,220,0.3)';
  ctx.beginPath();
  ctx.ellipse(110, 180, 60, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (step >= 2) {
    // Верхняя щётка, сушилка-сопло и шланг на стойке.
    ctx.fillStyle = '#26c6da';
    roundRect(ctx, 76, 86, 68, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#3a3f45';
    roundRect(ctx, 96, 54, 28, 12, 3);
    ctx.fill();
    ctx.strokeStyle = '#ffd600';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(194, 110);
    ctx.quadraticCurveTo(214, 130, 204, 160);
    ctx.stroke();
    glow(ctx, 110, 120, 70, '150,220,255', 0.2);
    beacon(ctx, 32, 66);
    beacon(ctx, 188, 66);
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(32, 176);
      ctx.lineTo(32, 66);
      ctx.lineTo(188, 66);
      ctx.lineTo(188, 176);
    }, ACCENT['car-wash'], 3);
};

const hangar: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT.hangar, 13, false);
  // Ангар: полукруглая крыша из гофролиста.
  const roof = () => {
    ctx.beginPath();
    ctx.moveTo(16, 176);
    ctx.lineTo(16, 112);
    ctx.arc(110, 112, 94, Math.PI, 0);
    ctx.lineTo(204, 176);
    ctx.closePath();
  };
  ctx.save();
  roof();
  ctx.clip();
  corrugated(ctx, 16, 18, 188, 158, step >= 3 ? '#9aa4ac' : '#6e7880', 12);
  // Рёбра арки.
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 3;
  for (const rr of [70, 46]) {
    ctx.beginPath();
    ctx.arc(110, 112, rr, Math.PI, 0);
    ctx.stroke();
  }
  ctx.restore();
  // Ворота-жалюзи, приоткрыты: внутри свет.
  ctx.fillStyle = '#353c42';
  ctx.fillRect(52, 100, 116, 76);
  shutter(ctx, 56, 104, 108, 72, '#8d9399', step >= 2 ? 0.3 : 0);
  if (step >= 2) glow(ctx, 110, 170, 50, '255,214,140', 0.35);
  if (step >= 2) {
    // Лампа над воротами, поддоны с ящиками у стены.
    ctx.fillStyle = '#2b2f33';
    ctx.fillRect(100, 88, 20, 6);
    ctx.fillStyle = '#fff1c4';
    ctx.fillRect(104, 94, 12, 3);
    glow(ctx, 110, 100, 30, '255,226,150', 0.4);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(170, 170, 32, 6);
    crate(ctx, 172, 148, 28, 22);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(18, 170, 32, 6);
    crate(ctx, 20, 152, 26, 18, '#9c7444');
  }
  if (step >= 3) {
    hazard(ctx, 52, 96, 116, 6, 7);
    neon(ctx, () => {
      ctx.beginPath();
      ctx.arc(110, 112, 94, Math.PI, 0);
    }, ACCENT.hangar, 4);
  }
};

const gantryCrane: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['gantry-crane'], 15);
  const yellow = step >= 3 ? '#ffc107' : '#c9a227';
  // Две колонны и балка над площадкой.
  for (const x of [20, 188]) {
    ctx.fillStyle = yellow;
    ctx.fillRect(x, 56, 12, 120);
    ctx.fillStyle = shade(yellow, -0.3);
    ctx.fillRect(x + 8, 56, 4, 120);
    ctx.fillStyle = '#3a3f45';
    ctx.fillRect(x - 4, 170, 20, 6);
  }
  ctx.fillStyle = yellow;
  ctx.fillRect(14, 48, 192, 16);
  if (step >= 3) hazard(ctx, 14, 48, 192, 16, 8);
  for (let x = 30; x < 200; x += 24) rivet(ctx, x, 56, 2);
  // Тележка-таль, трос и крюк с грузом.
  ctx.fillStyle = '#3a3f45';
  roundRect(ctx, 92, 64, 36, 16, 3);
  ctx.fill();
  ctx.strokeStyle = '#2b2f33';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(104, 80);
  ctx.lineTo(104, 114);
  ctx.moveTo(116, 80);
  ctx.lineTo(116, 114);
  ctx.stroke();
  ctx.fillStyle = step >= 3 ? steel(ctx, 100, 120) : '#6b7178';
  ctx.fillRect(100, 112, 20, 8);
  ctx.strokeStyle = '#2b2f33';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(110, 120);
  ctx.lineTo(84, 132);
  ctx.moveTo(110, 120);
  ctx.lineTo(136, 132);
  ctx.stroke();
  // Груз — двигатель-блок на стропах.
  metalPanel(ctx, 80, 132, 60, 30, '#5a6470', true, 4);
  ctx.fillStyle = '#3a3f45';
  for (let k = 0; k < 4; k++) ctx.fillRect(86 + k * 13, 126, 8, 8);
  if (step >= 2) {
    // Пульт на кабеле, огни на балке, поддон под грузом.
    ctx.strokeStyle = '#1b1c1e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(124, 80);
    ctx.quadraticCurveTo(150, 120, 156, 140);
    ctx.stroke();
    ctx.fillStyle = '#ffc107';
    roundRect(ctx, 150, 138, 12, 22, 3);
    ctx.fill();
    ctx.fillStyle = '#2b2f33';
    ctx.fillRect(153, 143, 6, 4);
    ctx.fillRect(153, 150, 6, 4);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(74, 170, 72, 6);
    beacon(ctx, 26, 48);
    beacon(ctx, 194, 48);
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(14, 66);
      ctx.lineTo(206, 66);
    }, ACCENT['gantry-crane'], 3);
};

/** Силуэт старой машины с круглыми крыльями (в витрине музея). */
function retroCar(ctx: Ctx, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + 28);
  ctx.quadraticCurveTo(x + 2, y + 12, x + 22, y + 12);
  ctx.quadraticCurveTo(x + 36, y - 8, x + 62, y - 6);
  ctx.quadraticCurveTo(x + 80, y - 4, x + 88, y + 10);
  ctx.quadraticCurveTo(x + 112, y + 12, x + 116, y + 28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(160,210,230,0.55)';
  ctx.beginPath();
  ctx.moveTo(x + 38, y + 10);
  ctx.quadraticCurveTo(x + 46, y - 2, x + 62, y - 1);
  ctx.lineTo(x + 78, y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8e4da';
  ctx.fillRect(x + 4, y + 22, 108, 3);
  tyre(ctx, x + 26, y + 30, 9, '#d9d6cc');
  tyre(ctx, x + 92, y + 30, 9, '#d9d6cc');
}

const retroMuseum: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['retro-museum'], 17);
  // Фасад: бетонные пилоны и большая витрина.
  metalPanel(ctx, 16, 78, 188, 98, '#6b6358', false, 4);
  ctx.fillStyle = '#1b2228';
  ctx.fillRect(30, 96, 160, 74);
  if (step >= 2) glow(ctx, 110, 140, 80, '255,214,150', 0.35);
  // Подиум и машина за стеклом.
  ctx.fillStyle = '#4a3f36';
  ctx.fillRect(40, 158, 140, 10);
  retroCar(ctx, 52, 120, step >= 3 ? '#d32f2f' : '#8d6e63');
  // Стекло: блики и переплёт.
  ctx.fillStyle = 'rgba(200,230,255,0.12)';
  ctx.fillRect(30, 96, 160, 74);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(48, 96);
  ctx.lineTo(70, 96);
  ctx.lineTo(42, 170);
  ctx.lineTo(30, 170);
  ctx.lineTo(30, 140);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = step >= 3 ? steel(ctx, 104, 116) : '#4a4f55';
  ctx.fillRect(108, 96, 4, 74);
  ctx.fillStyle = '#4a4f55';
  ctx.fillRect(26, 92, 168, 5);
  if (step >= 2) {
    // Вывеска над витриной и софиты.
    ctx.fillStyle = shade(ACCENT['retro-museum'], -0.35);
    roundRect(ctx, 54, 58, 112, 20, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(66, 66, 88, 4);
    for (const x of [60, 160]) {
      ctx.fillStyle = '#2b2f33';
      ctx.fillRect(x - 6, 97, 12, 6);
      glow(ctx, x, 104, 24, '255,236,180', 0.5);
    }
    // Барьер на стойках перед витриной.
    ctx.fillStyle = '#c9a036';
    for (const x of [36, 110, 184]) ctx.fillRect(x - 2, 168, 4, 10);
    ctx.strokeStyle = '#8b1e1e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(36, 170);
    ctx.quadraticCurveTo(73, 176, 110, 170);
    ctx.quadraticCurveTo(147, 176, 184, 170);
    ctx.stroke();
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.rect(30, 96, 160, 74);
    }, ACCENT['retro-museum'], 3);
};

const billboard: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT.billboard, 19);
  // Опоры щита.
  for (const x of [58, 156]) {
    ctx.fillStyle = step >= 3 ? steel(ctx, x - 5, x + 5) : '#59636b';
    ctx.fillRect(x - 5, 110, 10, 66);
  }
  ctx.strokeStyle = '#4a4f55';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(58, 120);
  ctx.lineTo(156, 170);
  ctx.moveTo(156, 120);
  ctx.lineTo(58, 170);
  ctx.stroke();
  // Щит: рамка и плакат без надписей — закат, дорога, шестерёнка.
  ctx.fillStyle = '#2b2f33';
  ctx.fillRect(16, 34, 188, 80);
  const sky = ctx.createLinearGradient(0, 38, 0, 110);
  sky.addColorStop(0, step >= 2 ? '#5e35b1' : '#3d3550');
  sky.addColorStop(1, step >= 2 ? '#ff7043' : '#6a4a42');
  ctx.fillStyle = sky;
  ctx.fillRect(20, 38, 180, 72);
  ctx.fillStyle = step >= 2 ? '#ffd54f' : '#8a7a50';
  ctx.beginPath();
  ctx.arc(70, 92, 20, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#26282b';
  ctx.beginPath();
  ctx.moveTo(110, 110);
  ctx.lineTo(126, 70);
  ctx.lineTo(134, 70);
  ctx.lineTo(170, 110);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f5f0e0';
  for (let k = 0; k < 3; k++) ctx.fillRect(128 + k * 3, 76 + k * 11, 3 + k, 6);
  // Шестерёнка на плакате.
  const gx = 170;
  const gy = 56;
  ctx.fillStyle = step >= 2 ? '#eceff1' : '#9aa1a6';
  for (let a = 0; a < 8; a++) {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate((a / 8) * Math.PI * 2);
    ctx.fillRect(-3, -14, 6, 6);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(gx, gy, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sky;
  ctx.beginPath();
  ctx.arc(gx, gy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Мостик для обслуживания.
  ctx.fillStyle = '#4a4f55';
  ctx.fillRect(14, 114, 192, 5);
  ctx.strokeStyle = '#6b7178';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 18; x < 206; x += 12) {
    ctx.moveTo(x, 114);
    ctx.lineTo(x, 104);
  }
  ctx.stroke();
  if (step >= 2) {
    // Лампы над щитом светят вниз.
    for (const x of [50, 110, 170]) {
      ctx.strokeStyle = '#3a3f45';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 34);
      ctx.lineTo(x, 24);
      ctx.lineTo(x + 8, 24);
      ctx.stroke();
      ctx.fillStyle = '#2b2f33';
      ctx.fillRect(x + 4, 22, 12, 6);
      glow(ctx, x + 10, 40, 30, '255,240,200', 0.4);
    }
    beacon(ctx, 204, 34);
  }
  if (step >= 3)
    neon(ctx, () => {
      ctx.beginPath();
      ctx.rect(18, 36, 184, 76);
    }, ACCENT.billboard, 4);
};

const hqTrailer: Draw = (ctx, step) => {
  lot(ctx, step, ACCENT['hq-trailer'], 21);
  // Трейлер: гладкий алюминий на опорах.
  ctx.fillStyle = step >= 3 ? steel(ctx, 20, 190, 0, 40) : '#8d9399';
  roundRect(ctx, 20, 92, 170, 66, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  for (const y of [110, 140]) ctx.fillRect(22, y, 166, 2);
  ctx.fillStyle = ACCENT['hq-trailer'];
  ctx.globalAlpha = step >= 2 ? 0.9 : 0.4;
  ctx.fillRect(22, 146, 166, 6);
  ctx.globalAlpha = 1;
  // Опоры и колесо.
  ctx.fillStyle = '#3a3f45';
  for (const x of [32, 174]) ctx.fillRect(x, 158, 6, 18);
  tyre(ctx, 96, 166, 11);
  // Окна и дверь.
  ctx.fillStyle = step >= 2 ? '#ffe3a0' : '#2a3036';
  ctx.fillRect(34, 104, 40, 22);
  ctx.fillRect(84, 104, 40, 22);
  if (step >= 2) glow(ctx, 80, 115, 56, '255,214,140', 0.3);
  ctx.fillStyle = '#3d4247';
  ctx.fillRect(140, 102, 28, 56);
  ctx.fillStyle = '#c9a36a';
  ctx.fillRect(162, 128, 3, 6);
  ctx.fillStyle = '#4a4f55';
  ctx.fillRect(136, 160, 36, 5);
  ctx.fillRect(140, 168, 28, 5);
  // Антенна-мачта с растяжкой.
  ctx.strokeStyle = '#9aa1a6';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(56, 92);
  ctx.lineTo(56, 40);
  ctx.moveTo(48, 52);
  ctx.lineTo(64, 52);
  ctx.moveTo(50, 62);
  ctx.lineTo(62, 62);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,155,160,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 44);
  ctx.lineTo(20, 92);
  ctx.stroke();
  if (step >= 2) {
    // Тарелка на крыше, флажок и стол с картой у входа.
    ctx.fillStyle = '#cfd4d8';
    ctx.beginPath();
    ctx.ellipse(120, 84, 14, 8, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a4f55';
    ctx.fillRect(118, 86, 4, 8);
    ctx.strokeStyle = '#9aa1a6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(160, 92);
    ctx.lineTo(160, 62);
    ctx.stroke();
    ctx.fillStyle = ACCENT['hq-trailer'];
    ctx.beginPath();
    ctx.moveTo(160, 62);
    ctx.lineTo(180, 68);
    ctx.lineTo(160, 74);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7a4a26';
    ctx.fillRect(184, 150, 30, 4);
    ctx.fillRect(188, 154, 3, 22);
    ctx.fillRect(208, 154, 3, 22);
    ctx.fillStyle = '#e8dcb5';
    ctx.fillRect(188, 146, 22, 4);
  }
  if (step >= 3) {
    ctx.fillStyle = '#ff5252';
    ctx.beginPath();
    ctx.arc(56, 39, 3, 0, Math.PI * 2);
    ctx.fill();
    glow(ctx, 56, 39, 12, '255,80,80', 0.6);
    neon(ctx, () => {
      roundRect(ctx, 20, 92, 170, 66, 10);
    }, ACCENT['hq-trailer'], 3);
  }
};

export const FACTORY_ART: Record<string, Draw> = {
  conveyor,
  'paint-booth': paintBooth,
  dyno,
  'race-box': raceBox,
  'car-wash': carWash,
  hangar,
  'gantry-crane': gantryCrane,
  'retro-museum': retroMuseum,
  billboard,
  'hq-trailer': hqTrailer,
};

// ---------------------------------------------------------------------------
// Двор «Завода»: бетонный пол цеха и стена цеха

/** Плитка пола цеха (256 × 256, бесшовная): бетон, швы плит, жёлтая разметка проезда, пятна масла. */
export function drawFactoryFloorTile(ctx: Ctx, speckle: (n: number, colors: string[], rMin: number, rMax: number, seed: number) => void) {
  ctx.fillStyle = '#4f4e4b';
  ctx.fillRect(0, 0, 256, 256);
  speckle(100, ['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.14)'], 1, 4, 17);
  // Швы плит по краю плитки и посередине — сетка 128.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 0, 256, 2);
  ctx.fillRect(0, 128, 256, 2);
  ctx.fillRect(0, 0, 2, 256);
  ctx.fillRect(128, 0, 2, 256);
  // Жёлтая разметка проезда: две сплошные через всю ширину (стыкуются по горизонтали).
  ctx.fillStyle = 'rgba(232,185,35,0.75)';
  ctx.fillRect(0, 60, 256, 6);
  ctx.fillRect(0, 194, 256, 6);
  // Потёртости разметки.
  ctx.fillStyle = 'rgba(79,78,75,0.6)';
  for (const [x, y, w] of [[30, 61, 14], [150, 196, 20], [210, 62, 8], [90, 195, 10]] as const) ctx.fillRect(x, y, w, 3);
  // Пятна масла.
  ctx.fillStyle = 'rgba(15,12,10,0.3)';
  ctx.beginPath();
  ctx.ellipse(180, 120, 32, 14, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(60, 150, 14, 7, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(90,70,120,0.12)';
  ctx.beginPath();
  ctx.ellipse(176, 118, 18, 7, 0.25, 0, Math.PI * 2);
  ctx.fill();
}

/** Плитка стены цеха (256 × 128, бесшовная по горизонтали): гофролист, бетонный цоколь, ряд окон с переплётом. */
export function drawFactoryWallTile(ctx: Ctx) {
  corrugated(ctx, 0, 0, 256, 128, '#4d5964', 8);
  // Бетонный цоколь.
  ctx.fillStyle = '#5f5d58';
  ctx.fillRect(0, 100, 256, 28);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 100, 256, 2);
  for (let x = 0; x < 256; x += 64) ctx.fillRect(x, 100, 2, 28);
  // Стыки листов — шаг 64, как у плитки.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let x = 0; x < 256; x += 64) ctx.fillRect(x, 0, 2, 100);
  // Окна по одному на лист: часть светится, часть тёмная.
  const lit = [true, false, true, true];
  for (let i = 0; i < 4; i++) {
    const x = i * 64 + 10;
    ctx.fillStyle = '#2b3238';
    ctx.fillRect(x - 2, 22, 48, 40);
    ctx.fillStyle = lit[i] ? '#d9b46a' : '#33495a';
    ctx.fillRect(x, 24, 44, 36);
    ctx.fillStyle = '#2b3238';
    for (const dx of [14, 29]) ctx.fillRect(x + dx, 24, 2, 36);
    ctx.fillRect(x, 41, 44, 2);
  }
  // Ночь: стена в тени.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 0, 256, 128);
}

// ---------------------------------------------------------------------------
// Машина мечты «Завода»: гоночный болид по этапам (0 — под брезентом … 8 — выезд). Кадр 920 × 350, нос — справа.

const RACER_PAINT = '#ff6d00';
const RACER_STRIPE = '#f5f0e0';
const PRIMER = '#8f969c';
const WHEELS = [220, 730] as const;

/** Монокок: низкий кузов, воздухозаборник над кокпитом, нос клином вправо. */
function monocoque(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(70, 258);
  ctx.lineTo(70, 196);
  ctx.quadraticCurveTo(72, 180, 100, 176);
  ctx.lineTo(300, 164);
  ctx.quadraticCurveTo(330, 108, 380, 104);
  ctx.lineTo(420, 104);
  ctx.quadraticCurveTo(436, 106, 440, 160);
  ctx.lineTo(560, 160);
  ctx.quadraticCurveTo(700, 186, 880, 222);
  ctx.quadraticCurveTo(906, 230, 904, 246);
  ctx.lineTo(896, 258);
  ctx.closePath();
}

export function drawRacer(ctx: Ctx, stage: number) {
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(460, 330, 430, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  if (stage === 0) {
    // Под брезентом на подставках: низкий длинный горб с крылом сзади.
    for (const wx of WHEELS) cinderBlock(ctx, wx);
    ctx.fillStyle = '#3f4a52';
    ctx.beginPath();
    ctx.moveTo(30, 284);
    ctx.lineTo(40, 130);
    ctx.quadraticCurveTo(44, 110, 90, 110);
    ctx.lineTo(180, 116);
    ctx.quadraticCurveTo(200, 160, 300, 160);
    ctx.quadraticCurveTo(340, 96, 420, 100);
    ctx.quadraticCurveTo(460, 110, 470, 170);
    ctx.quadraticCurveTo(760, 190, 900, 240);
    ctx.lineTo(906, 284);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 6;
    for (const [x0, y0] of [[120, 120], [380, 104], [600, 180], [800, 212]] as const) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x0 + 24, 220, x0 - 6, 282);
      ctx.stroke();
    }
    // Стяжные ремни с жёлтыми пряжками.
    ctx.strokeStyle = '#e8b923';
    ctx.lineWidth = 5;
    for (const x of [250, 650]) {
      ctx.beginPath();
      ctx.moveTo(x, x < 400 ? 150 : 176);
      ctx.lineTo(x + 8, 284);
      ctx.stroke();
    }
    ctx.fillStyle = '#2f383e';
    ctx.fillRect(30, 272, 876, 12);
    return;
  }
  const paint = stage >= 5 ? RACER_PAINT : PRIMER;
  const chrome = stage >= 6;
  if (stage < 4) for (const wx of WHEELS) cinderBlock(ctx, wx);
  // Днище и подвеска (этап 2): плита под кузовом, рычаги к ступицам.
  if (stage >= 2) {
    ctx.fillStyle = '#1f2326';
    roundRect(ctx, 60, 254, 850, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#8a9096';
    for (let x = 84; x < 900; x += 60) {
      ctx.beginPath();
      ctx.arc(x, 265, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = chrome ? steel(ctx, 100, 860) : '#4a5056';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const wx of WHEELS) {
      ctx.beginPath();
      ctx.moveTo(wx - 90, 214);
      ctx.lineTo(wx, 248);
      ctx.lineTo(wx + 90, 220);
      ctx.moveTo(wx - 80, 250);
      ctx.lineTo(wx, 278);
      ctx.lineTo(wx + 80, 252);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    if (stage < 5) {
      // Рыжий налёт на рычагах — ещё не крашено.
      ctx.fillStyle = 'rgba(176,96,40,0.55)';
      for (const x of [150, 480, 820]) ctx.fillRect(x, 256, 40, 18);
    }
  }
  // Монокок.
  const g = ctx.createLinearGradient(0, 104, 0, 258);
  g.addColorStop(0, stage >= 5 ? '#ffd2a8' : '#c9cdd1');
  g.addColorStop(0.15, paint);
  g.addColorStop(1, shade(paint, -0.4));
  ctx.fillStyle = g;
  monocoque(ctx);
  ctx.fill();
  ctx.strokeStyle = shade(paint, -0.55);
  ctx.lineWidth = 3;
  ctx.stroke();
  // Воздухозаборник над головой пилота.
  ctx.fillStyle = '#17191b';
  roundRect(ctx, 384, 112, 34, 22, 6);
  ctx.fill();
  // Кокпит: проём, спинка сиденья и руль.
  ctx.fillStyle = '#17191b';
  ctx.beginPath();
  ctx.moveTo(444, 162);
  ctx.quadraticCurveTo(500, 150, 556, 162);
  ctx.lineTo(552, 176);
  ctx.lineTo(448, 176);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a3f45';
  roundRect(ctx, 452, 140, 18, 30, 5);
  ctx.fill();
  ctx.strokeStyle = '#3a3f45';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(526, 160, 10, Math.PI, 0);
  ctx.stroke();
  // Моторный отсек за кокпитом: пусто до этапа 3.
  ctx.fillStyle = '#121416';
  roundRect(ctx, 286, 182, 150, 62, 8);
  ctx.fill();
  if (stage < 5) {
    // Пятна шпаклёвки на грунте.
    ctx.fillStyle = 'rgba(214,200,160,0.5)';
    for (const [x, y, r] of [[150, 214, 18], [600, 216, 18], [820, 236, 14]] as const) {
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Двигатель (этап 3): блок, цилиндры, выхлопные трубы назад.
  if (stage >= 3) {
    metalPanel(ctx, 296, 196, 130, 42, '#4a5056', true, 4);
    ctx.fillStyle = steel(ctx, 300, 424);
    for (let k = 0; k < 5; k++) {
      roundRect(ctx, 304 + k * 24, 186, 18, 14, 3);
      ctx.fill();
    }
    // Трубы идут назад над задним колесом (верх шины — 204).
    ctx.strokeStyle = chrome ? steel(ctx, 40, 300, 0, 40) : '#7a5a44';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    for (const y of [184, 197]) {
      ctx.beginPath();
      ctx.moveTo(300, y + 14);
      ctx.quadraticCurveTo(270, y, 200, y);
      ctx.lineTo(54, y);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.fillStyle = '#17191b';
    for (const y of [184, 197]) {
      ctx.beginPath();
      ctx.arc(52, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Ливрея (этап 5): белая полоса вдоль кузова и круг с номером.
  if (stage >= 5) {
    ctx.save();
    monocoque(ctx);
    ctx.clip();
    ctx.fillStyle = RACER_STRIPE;
    ctx.beginPath();
    ctx.moveTo(440, 236);
    ctx.lineTo(900, 232);
    ctx.lineTo(900, 246);
    ctx.lineTo(440, 250);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1565c0';
    ctx.beginPath();
    ctx.moveTo(560, 172);
    ctx.quadraticCurveTo(720, 196, 900, 236);
    ctx.lineTo(900, 226);
    ctx.quadraticCurveTo(720, 186, 560, 162);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = RACER_STRIPE;
    ctx.beginPath();
    ctx.arc(640, 212, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#17191b';
    ctx.font = 'bold 32px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('7', 640, 214);
  }
  // Колёса-слики (этап 4): гладкая шина, с покраской — цветная полоса на боковине.
  for (const wx of WHEELS) {
    if (stage < 4) continue;
    carWheel(ctx, wx, chrome);
    ctx.strokeStyle = stage >= 5 ? '#ffd600' : '#4a4f55';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(wx, 266, 50, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Антикрылья (этап 6): переднее под носом, заднее на стойках над мотором.
  if (stage >= 6) {
    ctx.fillStyle = '#17191b';
    roundRect(ctx, 800, 270, 112, 12, 4);
    ctx.fill();
    ctx.fillStyle = paint;
    roundRect(ctx, 898, 236, 14, 46, 3);
    ctx.fill();
    ctx.fillStyle = steel(ctx, 100, 160);
    ctx.fillRect(110, 104, 8, 76);
    ctx.fillRect(150, 104, 8, 72);
    ctx.fillStyle = '#17191b';
    roundRect(ctx, 30, 76, 190, 18, 6);
    ctx.fill();
    roundRect(ctx, 40, 98, 170, 10, 4);
    ctx.fill();
    ctx.fillStyle = paint;
    roundRect(ctx, 26, 64, 16, 52, 4);
    ctx.fill();
    roundRect(ctx, 208, 64, 16, 52, 4);
    ctx.fill();
  }
  // Обтекатель, зеркала и огни (этап 7).
  if (stage >= 7) {
    const glass = ctx.createLinearGradient(0, 130, 0, 166);
    glass.addColorStop(0, 'rgba(120,170,200,0.75)');
    glass.addColorStop(1, 'rgba(40,60,75,0.85)');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(536, 162);
    ctx.quadraticCurveTo(548, 132, 590, 132);
    ctx.lineTo(600, 168);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(560, 138, 14, 4);
    for (const x of [584, 620]) {
      ctx.strokeStyle = steel(ctx, x - 10, x + 10);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, 172);
      ctx.lineTo(x + 4, 150);
      ctx.stroke();
      ctx.fillStyle = paint;
      ctx.beginPath();
      ctx.ellipse(x + 6, 146, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Фара в носу и красный фонарь сзади.
    glow(ctx, 886, 236, 56, '255,236,170', stage >= 8 ? 0.85 : 0.5);
    ctx.fillStyle = '#fffbe6';
    roundRect(ctx, 872, 230, 22, 10, 4);
    ctx.fill();
    glow(ctx, 66, 230, 30, '255,60,40', 0.6);
    ctx.fillStyle = '#ff3b2f';
    roundRect(ctx, 58, 220, 14, 22, 4);
    ctx.fill();
  } else {
    ctx.fillStyle = '#17191b';
    roundRect(ctx, 872, 230, 22, 10, 4);
    ctx.fill();
  }
  // Выезд (этап 8): линии скорости позади и блики.
  if (stage >= 8) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineCap = 'round';
    for (const [y, x0, x1, w] of [[140, 0, 26, 5], [180, 0, 60, 6], [300, 0, 120, 4], [124, 240, 320, 4], [190, 0, 40, 3]] as const) {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const [x, y] of [[400, 108], [700, 190], [120, 80]] as const) {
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
