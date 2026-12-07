// Где на стене висят перфопанель, календарь и часы (этап 5А.4–5А.5). Чистая функция без Phaser, с тестом.
// Декор стоит рядом с полем (слева — перфопанель, справа — календарь и часы), не крупнее своего размера,
// при нехватке места сжимается, а если и сжатый не влезает или задевает интерфейс — прячется.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Размеры декора в масштабе 1 (как на поле 1080×1920). */
export const DECOR_SIZE = {
  peg: { w: 160, h: 600 },
  cal: { w: 180, h: 270 },
  clock: { w: 140, h: 140 },
} as const;

export type DecorId = keyof typeof DECOR_SIZE;

export interface DecorSpot {
  id: DecorId;
  /** Верхний левый угол и масштаб. */
  x: number;
  y: number;
  scale: number;
  visible: boolean;
}

/** Меньше этого масштаба декор не сжимаем — прячем. */
export const DECOR_MIN_SCALE = 0.55;
const MARGIN = 14;

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * view — видимая область (координаты поля), field — занятая полем полоса по x (стеллаж с выдвинутой группой,
 * контент экрана), avoid — прямоугольники интерфейса (шапка, бланк, кнопки, вкладки), top — где начинается декор.
 */
export function decorLayout(view: Rect, field: { left: number; right: number }, avoid: Rect[], top = 560): DecorSpot[] {
  const out: DecorSpot[] = [];
  const place = (id: DecorId, room: { from: number; to: number }, y: number, alignRight: boolean): DecorSpot => {
    const size = DECOR_SIZE[id];
    const space = room.to - room.from;
    const scale = Math.min(1, space / size.w);
    const w = size.w * scale;
    const x = alignRight ? room.to - w : room.from;
    const r: Rect = { x, y, w, h: size.h * scale };
    const visible = scale >= DECOR_MIN_SCALE && r.y + r.h <= view.y + view.h - MARGIN && !avoid.some((a) => overlaps(a, r));
    return { id, x, y, scale, visible };
  };
  // Слева — перфопанель, прижата к полю.
  out.push(place('peg', { from: view.x + MARGIN, to: field.left - MARGIN }, top, true));
  // Справа — календарь, под ним часы, прижаты к полю.
  const right = { from: field.right + MARGIN, to: view.x + view.w - MARGIN };
  const cal = place('cal', right, top, false);
  out.push(cal);
  const calH = DECOR_SIZE.cal.h * cal.scale;
  // Часы висят под календарём и без него не показываются.
  const clock = place('clock', { from: right.from, to: Math.min(right.to, right.from + DECOR_SIZE.cal.w * cal.scale) }, top + calH + 120 * cal.scale, false);
  out.push({ ...clock, visible: clock.visible && cal.visible });
  return out;
}
