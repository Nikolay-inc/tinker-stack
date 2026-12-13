// Размеры и цвета. Игра рисуется в виртуальном холсте 1080×1920 и масштабируется под экран.
// Палитра — тёплая мастерская: тёмное дерево, латунь, бумажный бланк заказа.

export const W = 1080;
export const H = 1920;

/** Заголовки, кнопки, цифры — «гаражный» шрифт Russo One (лежит в бандле, см. main.ts). */
export const FONT = '"Russo One", "Trebuchet MS", "Avenir Next", "Segoe UI", system-ui, sans-serif';
/** Мелкий поясняющий текст — системный шрифт, он читабельнее на маленьком размере. */
export const FONT_BODY = '"Trebuchet MS", "Avenir Next", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
export const MONO = 'Menlo, Consolas, "Roboto Mono", monospace';

export const C = {
  wallTop: 0x4a3122,
  wallBottom: 0x22150d,
  plankLine: 0x2c1c12,
  peg: 0x1c110a,
  wood: 0x9a6233,
  woodLight: 0xc88a4e,
  woodDark: 0x5e3a1c,
  shelfBack: 0x2f1f14,
  shelfInner: 0x3a2618,
  brass: 0xe0aa45,
  brassDark: 0x9c6e22,
  paper: 0xf6e7c6,
  paperEdge: 0xd9c296,
  ink: '#4a2f1d',
  inkDim: '#8a6a4d',
  button: 0x6b4426,
  buttonEdge: 0x3e2614,
  buttonTop: 0x8a5a33,
  primary: 0xff9f43,
  primaryDark: 0xc96a14,
  good: 0x5fcf7a,
  bad: 0xff6b5b,
  select: 0xffd66b,
  text: '#fff4dc',
  textDim: '#e0c49c',
  star: 0xffcf4a,
  starEmpty: 0x5a3e2a,
  panel: 0x3a2618,
  panelEdge: 0x7a5232,
};

/** Цвета деталей: основной, светлый (блик), тёмный (обводка/тень). */
export const PIECE_COLORS: Record<string, { base: string; light: string; dark: string; hex: number }> = {
  r: { base: '#e8513c', light: '#ff9d84', dark: '#8f2618', hex: 0xe8513c },
  b: { base: '#3b8fe6', light: '#9fd0ff', dark: '#1a4c8c', hex: 0x3b8fe6 },
  y: { base: '#f7c531', light: '#fff0a6', dark: '#a8780a', hex: 0xf7c531 },
  g: { base: '#46bf63', light: '#a8f0b4', dark: '#1d6e32', hex: 0x46bf63 },
  p: { base: '#a066e3', light: '#dcc0ff', dark: '#57289a', hex: 0xa066e3 },
  /** Смазка (этап 10.1): стальная деталь без краски, на ней — капля масла. */
  o: { base: '#9aa1a8', light: '#eef1f4', dark: '#40464c', hex: 0xd9a21b },
};

export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
