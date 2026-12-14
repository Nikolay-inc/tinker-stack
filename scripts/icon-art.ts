// Рисунок иконки приложения (этап 10А.3, по образцу Glowtrail): голова енота-механика в красной кепке, за ней —
// хромированный гаечный ключ наискосок, фон — стальной стеллаж мастерской с деталями на полках и тёплым светом
// лампы. Крупные контрастные формы — читается и на 48 px. Всё — SVG-строки в координатах 1024×1024; make-icons.ts
// собирает из них иконку, слои адаптивной иконки Android, значок заставки и favicon. Формы головы — те же, что
// у drawRaccoonHead (src/ui/raccoon.ts, единицы r = 52).

export const S = 1024;
/** Цвет фона игры (C.wallBottom). */
export const BG = '#22150d';
const FUR = '#8e8a86';
const FUR_LIGHT = '#e3ded6';
const MASK = '#2a2624';
const CAP = '#c0392b';
const CAP_DARK = '#8f2a20';

export const defs = `
  <radialGradient id="lamp" cx="0.5" cy="0.18" r="0.7">
    <stop offset="0" stop-color="#ffcf7a" stop-opacity="0.55"/>
    <stop offset="0.45" stop-color="#ff9f43" stop-opacity="0.16"/>
    <stop offset="1" stop-color="#ff9f43" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#4a2f1c"/>
    <stop offset="1" stop-color="${BG}"/>
  </linearGradient>
  <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#c9ced3"/>
    <stop offset="0.45" stop-color="#8d959c"/>
    <stop offset="1" stop-color="#4f565c"/>
  </linearGradient>
  <linearGradient id="post" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#5b636a"/>
    <stop offset="0.5" stop-color="#aab1b7"/>
    <stop offset="1" stop-color="#4a5157"/>
  </linearGradient>
  <linearGradient id="chrome" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#f4f7fa"/>
    <stop offset="0.5" stop-color="#b7c0c8"/>
    <stop offset="1" stop-color="#6d7780"/>
  </linearGradient>
  <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.72">
    <stop offset="0.6" stop-color="#000" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity="0.5"/>
  </radialGradient>
  <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
    <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#000" flood-opacity="0.5"/>
  </filter>`;

/** Гайка (шестигранник с отверстием) цвета color в точке (x, y), радиус r. */
function nut(x: number, y: number, r: number, color: string, dark: string): string {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="${color}" stroke="${dark}" stroke-width="${r * 0.12}" stroke-linejoin="round"/>
    <circle cx="${x}" cy="${y}" r="${r * 0.38}" fill="${dark}"/>`;
}

/** Фон: стена, лампа, стальной стеллаж (стойки, две полки с заклёпками) и детали на полках. */
export function rack(): string {
  const shelf = (y: number) => `
    <rect x="-40" y="${y}" width="1104" height="46" fill="url(#steel)"/>
    <rect x="-40" y="${y + 46}" width="1104" height="14" fill="#000" opacity="0.35"/>
    ${[90, 300, 512, 724, 934].map((x) => `<circle cx="${x}" cy="${y + 23}" r="8" fill="#e6eaee" stroke="#4f565c" stroke-width="3"/>`).join('')}`;
  return `
  <rect x="-200" y="-200" width="1424" height="1424" fill="url(#wall)"/>
  <rect x="-200" y="-200" width="1424" height="1424" fill="url(#lamp)"/>
  <rect x="40" y="-200" width="56" height="1424" fill="url(#post)"/>
  <rect x="928" y="-200" width="56" height="1424" fill="url(#post)"/>
  ${nut(176, 296, 66, '#e8b923', '#9a7410')}
  ${shelf(366)}
  ${nut(860, 800, 70, '#2f6fb5', '#1c4272')}
  ${shelf(870)}`;
}

/** Гаечный ключ наискосок (рожковый с обеих сторон), центр (512, 540). */
export function wrench(): string {
  const end = (x: number) => `
    <circle cx="${x}" cy="0" r="98"/>`;
  const jaw = (x: number, dir: number) => `<rect x="${dir > 0 ? x - 10 : x - 120}" y="-38" width="130" height="76" fill="#000"/>`;
  return `
  <defs><mask id="jaws" maskUnits="userSpaceOnUse" x="-700" y="-300" width="1400" height="600">
    <rect x="-700" y="-300" width="1400" height="600" fill="#fff"/>
    ${jaw(350, 1)}${jaw(-350, -1)}
  </mask></defs>
  <g transform="translate(512 540) rotate(-38)" filter="url(#shadow)">
    <g mask="url(#jaws)" fill="url(#chrome)" stroke="#3f464c" stroke-width="12" stroke-linejoin="round">
      <rect x="-350" y="-44" width="700" height="88" rx="40"/>
      ${end(350)}${end(-350)}
    </g>
    <rect x="-270" y="-18" width="540" height="14" rx="7" fill="#fff" opacity="0.55"/>
  </g>`;
}

/** Голова енота в кепке (формы drawRaccoonHead), центр (cx, cy), k — масштаб единиц рисунка. */
export function head(cx = 512, cy = 560, k = 5, color = true): string {
  const c = (v: string) => (color ? v : '#fff');
  const ears = [-1, 1]
    .map(
      (s) => `<path d="M ${s * 22} -38 L ${s * 46} -64 L ${s * 50} -22 Z" fill="${c(FUR)}"/>` +
        (color ? `<path d="M ${s * 28} -36 L ${s * 44} -54 L ${s * 45} -28 Z" fill="${MASK}"/>` : ''),
    )
    .join('');
  const face = color
    ? `<ellipse cx="0" cy="26" rx="30" ry="22" fill="${FUR_LIGHT}"/>
      <ellipse cx="-20" cy="-16" rx="14" ry="6" transform="rotate(-14 -20 -16)" fill="${FUR_LIGHT}"/>
      <ellipse cx="20" cy="-16" rx="14" ry="6" transform="rotate(14 20 -16)" fill="${FUR_LIGHT}"/>
      <path d="M -54 4 C -46 -12 -22 -10 -8 4 Q 0 8 8 4 C 22 -10 46 -12 54 4 C 44 22 18 20 6 12 Q 0 10 -6 12 C -18 20 -44 22 -54 4 Z" fill="${MASK}"/>
      ${[-1, 1]
        .map(
          (s) => `<ellipse cx="${s * 22}" cy="4" rx="9.5" ry="10.5" fill="#fffaf0"/>
        <circle cx="${s * 22 + 1}" cy="6" r="6.2" fill="#1a1210"/>
        <circle cx="${s * 22 + 3}" cy="3" r="2.3" fill="#fff"/>`,
        )
        .join('')}
      <ellipse cx="0" cy="22" rx="8.5" ry="6.5" fill="#1a1210"/>
      <path d="M 0 28 L 0 33 M -12 32 Q -6 40 0 33 Q 6 40 12 32" fill="none" stroke="#1a1210" stroke-width="3.2" stroke-linecap="round"/>`
    : '';
  const cap = `<path d="M -40 -28 C -38 -62 38 -62 40 -28 Z" fill="${c(CAP)}"/>
    <path d="M -42 -30 Q -70 -28 -74 -18 Q -56 -20 -36 -24 Z" fill="${c(CAP_DARK)}"/>
    <rect x="-40" y="-32" width="80" height="6" fill="${c(CAP_DARK)}"/>
    ${color ? '<circle cx="0" cy="-56" r="4" fill="#e06455"/><path d="M -30 -40 Q -16 -54 4 -54" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="4" stroke-linecap="round"/>' : ''}`;
  return `<g transform="translate(${cx} ${cy}) scale(${k})" ${color ? 'filter="url(#shadow)"' : ''} stroke-linejoin="round">
    ${ears}
    <path d="M 0 -46 C 40 -46 54 -20 56 6 L 62 18 L 48 22 C 40 42 20 50 0 50 C -20 50 -40 42 -48 22 L -62 18 L -56 6 C -54 -20 -40 -46 0 -46 Z" fill="${c(FUR)}"/>
    ${face}
    ${cap}
  </g>`;
}

export const vignette = `<rect x="0" y="0" width="${S}" height="${S}" fill="url(#vignette)"/>`;

/** Масштаб содержимого вокруг точки (cx, cy) — для слоёв адаптивной иконки и заставки. */
export const scaled = (k: number, body: string, cx = 512, cy = 512) =>
  `<g transform="translate(${cx} ${cy}) scale(${k}) translate(${-cx} ${-cy})">${body}</g>`;

export const doc = (body: string, size = S, extraDefs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${S} ${S}"><defs>${defs}${extraDefs}</defs>${body}</svg>`;
