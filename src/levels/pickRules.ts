// Правила подбора уровня из кандидатов генератора под место плана (npm run pick). Чистые функции с тестом.

import type { Candidate } from '../core/generator';
import { parsePiece, rankOf } from '../core/pieces';
import { MAX_STEP, MIN_FIRST_MOVES, type Mechanic, type Slot } from './curve';

/** Механики, которые уже есть в игре (остальные из плана появятся на этапах 5–10). */
export const IMPLEMENTED: Mechanic[] = ['magnet', 'rust', 'box', 'lock', 'queue', 'grease', 'paint', 'narrow'];

/** Чего не хватает механик места — уровень под него пока не подобрать. */
export function missingMechanics(slot: Slot): Mechanic[] {
  return slot.needs.filter((m) => !IMPLEMENTED.includes(m));
}

const inRange = (v: number, r: [number, number]) => v >= r[0] && v <= r[1];

/**
 * Перебор решателя у подбираемого уровня (кратчайшее решение без магнита) — не больше, чем у уровней «Свалки»
 * (до ~94 тыс.): со смазкой (этап 10.1) бывают раскладки в разы тяжелее, подсказка на телефоне думала бы секунды.
 */
export const PICK_MAX_STATES = 100_000;

/** Сколько бланков в очереди на месте плана (этап 8.3): знакомство, лёгкие и передышка — 2, средние — 2–3, сложный и испытание — 3. */
export function formsRange(slot: Slot): [number, number] {
  if (!slot.needs.includes('queue') && !slot.allows.includes('queue')) return [1, 1];
  if (slot.intro.length || slot.role === 'easy' || slot.role === 'breather') return [2, 2];
  return slot.role === 'harder' || slot.role === 'challenge' ? [3, 3] : [2, 3];
}

/**
 * Смешивание механик в конце мира (58–60, 88–90; разрешённые механики места — `allows`):
 * на испытании — все разрешённые, на остальных — хотя бы одна. Иначе — что не так.
 */
export function mixMisfit(slot: Slot, used: Mechanic[]): string | null {
  const extra = slot.allows.filter((m) => IMPLEMENTED.includes(m));
  if (!extra.length) return null;
  const present = extra.filter((m) => used.includes(m));
  if (slot.role === 'challenge') return present.length === extra.length ? null : `испытание смешивает ${extra.join(' + ')}`;
  return present.length ? null : `нет смешивания (${extra.join(' / ')})`;
}

/** На сколько колёс замок на месте плана (этап 8.2): знакомство, лёгкие и передышка — 1, средние — 1–2, сложный и испытание — 2. */
export function lockRange(slot: Slot): [number, number] {
  if (!slot.needs.includes('lock') && !slot.allows.includes('lock')) return [0, 0];
  // Замок в смешивании (58–60, 88–90) — на 1 колесо: он там не главная механика.
  if (!slot.needs.includes('lock')) return [1, 1];
  if (slot.intro.length || slot.role === 'easy' || slot.role === 'breather') return [1, 1];
  return slot.role === 'harder' || slot.role === 'challenge' ? [2, 2] : [1, 2];
}

/** Сколько смазок на месте плана (этап 10.1): знакомство, лёгкие и передышка — 1, остальные — 1–2; в смешивании — 1. */
export function greaseRange(slot: Slot): [number, number] {
  if (!slot.needs.includes('grease') && !slot.allows.includes('grease')) return [0, 0];
  if (!slot.needs.includes('grease') || slot.intro.length || slot.role === 'easy' || slot.role === 'breather') return [1, 1];
  return [1, 2];
}

/** Сколько покрасочных камер на месте плана (этап 10.2): знакомство, лёгкие, передышка и смешивание — 1, остальные — 1–2. */
export function paintRange(slot: Slot): [number, number] {
  if (!slot.needs.includes('paint') && !slot.allows.includes('paint')) return [0, 0];
  if (!slot.needs.includes('paint') || slot.intro.length || slot.role === 'easy' || slot.role === 'breather') return [1, 1];
  return [1, 2];
}

/** Сколько узких полок на месте плана (этап 10.3): знакомство, лёгкие и передышка — 1, остальные — 1–2. */
export function narrowRange(slot: Slot): [number, number] {
  if (!slot.needs.includes('narrow') && !slot.allows.includes('narrow')) return [0, 0];
  if (!slot.needs.includes('narrow') || slot.intro.length || slot.role === 'easy' || slot.role === 'breather') return [1, 1];
  return [1, 2];
}

/** Сколько гаек цвета камеры перекрасить в другие цвета (генератор): знакомство и лёгкие — 2–3, остальные — 3–5. */
export function repaintRange(slot: Slot): [number, number] {
  if (slot.intro.length || slot.role === 'easy' || slot.role === 'breather') return [2, 3];
  return [3, 5];
}

/** Сколько деталей в ящиках на месте плана (этап 8.1): знакомство — 2, лёгкие и передышка — 2–3, остальные — 3–5. */
export function boxRange(slot: Slot): [number, number] {
  if (!slot.needs.includes('box') && !slot.allows.includes('box')) return [0, 0];
  if (slot.intro.length) return [2, 2];
  return slot.role === 'easy' || slot.role === 'breather' ? [2, 3] : [3, 5];
}

/**
 * Почему кандидат не подходит месту (null — подходит). prevMin — минимум ходов предыдущего уровня, если он есть:
 * минимум растёт не больше чем на MAX_STEP (кроме испытаний).
 */
export function misfit(slot: Slot, c: Candidate, prevMin: number | null): string | null {
  const lv = c.level;
  const m = c.metrics;
  const shelves = lv.shelves.length;
  const colors = new Set(lv.shelves.flat().map((p) => p[0]).filter((c) => c !== 'o')).size;
  // С очередью (этап 8.3) — позиции всех бланков: генератор делит на бланки общий набор.
  const codes = [lv.order, ...(lv.queue ?? [])].flatMap((o) => Object.keys(o));
  const positions = codes.length;
  const wheel = codes.some((p) => rankOf(parsePiece(p)) === 3);
  if (!inRange(shelves, slot.shelves)) return 'полки';
  if (!inRange(colors, slot.colors)) return 'цвета';
  if (!inRange(positions, slot.positions)) return 'позиции';
  if (wheel && !slot.rank3) return 'колесо';
  if (lv.magnet !== slot.needs.includes('magnet')) return 'магнит';
  const rusty = lv.shelves.flat().some((p) => p.endsWith('!'));
  if (slot.needs.includes('rust') && !rusty) return 'нет ржавчины';
  if (rusty && !slot.needs.includes('rust') && !slot.allows.includes('rust')) return 'ржавчина раньше времени';
  const boxed = lv.shelves.flat().some((p) => p.endsWith('?'));
  if (slot.needs.includes('box') && !boxed) return 'нет ящиков';
  if (boxed && !slot.needs.includes('box') && !slot.allows.includes('box')) return 'ящики раньше времени';
  const boxes = lv.shelves.flat().filter((p) => p.endsWith('?')).length;
  if (slot.needs.includes('box') && !inRange(boxes, boxRange(slot))) return 'число ящиков';
  const locked = (lv.locks ?? []).filter((n) => n > 0);
  if (slot.needs.includes('lock') && !locked.length) return 'нет замка';
  if (locked.length && !slot.needs.includes('lock') && !slot.allows.includes('lock')) return 'замок раньше времени';
  if (slot.needs.includes('lock') && !inRange(Math.max(...locked), lockRange(slot))) return 'число колёс на замке';
  const forms = 1 + (lv.queue?.length ?? 0);
  if (slot.needs.includes('queue') && forms < 2) return 'нет очереди';
  if (forms > 1 && !slot.needs.includes('queue') && !slot.allows.includes('queue')) return 'очередь раньше времени';
  if (slot.needs.includes('queue') && !inRange(forms, formsRange(slot))) return 'число бланков';
  const greases = lv.shelves.flat().filter((p) => p[0] === 'o').length;
  if (slot.needs.includes('grease') && !greases) return 'нет смазки';
  if (greases && !slot.needs.includes('grease') && !slot.allows.includes('grease')) return 'смазка раньше времени';
  if (slot.needs.includes('grease') && !inRange(greases, greaseRange(slot))) return 'число смазок';
  if (slot.intro.includes('grease') && !lv.shelves.some((s) => s.length && s[s.length - 1][0] === 'o')) return 'капля не сверху (знакомство)';
  const booths = (lv.paint ?? []).filter((c) => c).length;
  if (slot.needs.includes('paint') && !booths) return 'нет камеры';
  if (booths && !slot.needs.includes('paint') && !slot.allows.includes('paint')) return 'камера раньше времени';
  if (slot.needs.includes('paint') && !inRange(booths, paintRange(slot))) return 'число камер';
  const narrows = (lv.narrow ?? []).filter((n) => n).length;
  if (slot.needs.includes('narrow') && !narrows) return 'нет узкой полки';
  if (narrows && !slot.needs.includes('narrow') && !slot.allows.includes('narrow')) return 'узкая полка раньше времени';
  if (slot.needs.includes('narrow') && !inRange(narrows, narrowRange(slot))) return 'число узких полок';
  const used: Mechanic[] = [...(narrows ? ['narrow' as const] : []), ...(booths ? ['paint' as const] : []), ...(greases ? ['grease' as const] : []), ...(rusty ? ['rust' as const] : []), ...(boxed ? ['box' as const] : []), ...(locked.length ? ['lock' as const] : []), ...(forms > 1 ? ['queue' as const] : [])];
  if (mixMisfit(slot, used)) return 'смешивание';
  if ((lv.moves === null) !== (slot.reserve === null)) return 'лимит';
  if (lv.moves !== null && slot.reserve && !inRange(lv.moves - m.minMoves, slot.reserve)) return 'запас';
  if (slot.intro.includes('shelf') && shelves !== slot.shelves[1]) return 'полки (знакомство)';
  if (slot.intro.includes('color') && colors !== slot.colors[1]) return 'цвета (знакомство)';
  if (slot.intro.includes('positions') && positions !== slot.positions[1]) return 'позиции (знакомство)';
  if (slot.intro.includes('chain') && !wheel) return 'колесо (знакомство)';
  if (m.states > PICK_MAX_STATES) return 'тяжёлый перебор';
  if (m.safeMoves < slot.safe) return 'безопасное начало';
  if (m.firstMoves < MIN_FIRST_MOVES) return 'ходов на старте';
  if (prevMin !== null && slot.role !== 'challenge' && m.minMoves > prevMin + MAX_STEP) return 'скачок сложности';
  return null;
}

/**
 * Чем меньше, тем лучше: отклонение минимума ходов от цели плана; лёгким и передышкам — шире выбор решений
 * и меньше «плохих» первых ходов, испытаниям и «сложнее» — уже.
 */
export function score(slot: Slot, c: Candidate): number {
  const m = c.metrics;
  const width = Math.log10(Math.max(1, m.paths));
  const spoil = m.firstMoves ? 1 - m.goodFirst / m.firstMoves : 1;
  const easy = slot.role === 'easy' || slot.role === 'breather' || slot.intro.length > 0;
  const hard = slot.role === 'harder' || slot.role === 'challenge';
  return Math.abs(m.minMoves - slot.target) + (easy ? -0.3 * width + 2 * spoil : hard ? 0.2 * width : 0);
}
