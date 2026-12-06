// Правила игры: неизменяемое состояние, ходы, слияние, заказ, магнит, звёзды.

import { clean, isRusty, nextRank } from './pieces';
import { CAPACITY, MAGNET_PULL, MAX_RANK, MERGE_COUNT, type Action, type Effects, type Level, type State } from './types';

export interface StartOptions {
  /** Незаметное облегчение: добавить пустые полки. */
  extraShelves?: number;
}

export function initialState(level: Level, opts: StartOptions = {}): State {
  const shelves = level.shelves.map((s) => s.join(''));
  for (let i = 0; i < (opts.extraShelves ?? 0); i++) shelves.push('');
  return {
    shelves,
    need: level.order.map((o) => o.count),
    orderPieces: level.order.map((o) => o.piece),
    magnetUsed: !level.magnet,
    moves: 0,
  };
}

/**
 * Верхняя группа одинаковых деталей полки, которую можно взять. Ржавая деталь не берётся: группа — только чистые
 * детали над ней; ржавая сверху — взять нечего (null).
 */
export function topGroup(shelf: string): { piece: string; count: number } | null {
  if (!shelf) return null;
  const piece = shelf[shelf.length - 1];
  if (isRusty(piece)) return null;
  let count = 1;
  while (count < shelf.length && shelf[shelf.length - 1 - count] === piece) count++;
  return { piece, count };
}

/** Сколько деталей переложится с from на to (0 — ход невозможен). */
export function moveCount(s: State, from: number, to: number): number {
  if (from === to) return 0;
  const src = s.shelves[from];
  const dst = s.shelves[to];
  if (src === undefined || dst === undefined) return 0;
  const g = topGroup(src);
  if (!g) return 0;
  const space = CAPACITY - dst.length;
  if (space <= 0) return 0;
  // Положить можно на такую же деталь (ржавая снизу не мешает).
  if (dst && clean(dst[dst.length - 1]) !== g.piece) return 0;
  return Math.min(g.count, space);
}

/** Можно ли взять верхнюю группу с полки (есть ли куда её положить). */
export function canPick(s: State, from: number): boolean {
  return s.shelves.some((_, to) => moveCount(s, from, to) > 0);
}

export function legalMoves(s: State): Action[] {
  const out: Action[] = [];
  for (let from = 0; from < s.shelves.length; from++) {
    if (!s.shelves[from]) continue;
    for (let to = 0; to < s.shelves.length; to++) if (moveCount(s, from, to) > 0) out.push({ kind: 'move', from, to });
  }
  return out;
}

/**
 * Осмысленный ход: не перекладывает однородную полку целиком на пустую (это ничего не меняет).
 * Поражение «ходов нет» — когда не осталось ни одного осмысленного хода и магнит недоступен.
 */
export function isMeaningful(s: State, from: number, to: number): boolean {
  const n = moveCount(s, from, to);
  if (n === 0) return false;
  return !(s.shelves[to] === '' && n === s.shelves[from].length);
}

export function meaningfulMoves(s: State): Action[] {
  return legalMoves(s).filter((a) => a.kind === 'move' && isMeaningful(s, a.from, a.to));
}

/** Сколько деталей притянет магнит на полку (0 — нельзя). */
export function magnetCount(s: State, shelf: number): number {
  if (s.magnetUsed) return 0;
  const dst = s.shelves[shelf];
  if (!dst) return 0;
  const piece = clean(dst[dst.length - 1]);
  let quota = Math.min(MAGNET_PULL, CAPACITY - dst.length);
  let pulled = 0;
  for (let i = 0; i < s.shelves.length && quota > 0; i++) {
    if (i === shelf) continue;
    const g = topGroup(s.shelves[i]);
    if (!g || g.piece !== piece) continue;
    const n = Math.min(g.count, quota);
    pulled += n;
    quota -= n;
  }
  return pulled;
}

export function magnetTargets(s: State): number[] {
  return s.shelves.map((_, i) => i).filter((i) => magnetCount(s, i) > 0);
}

/** Слияние и доставка в заказ после того, как на полку что-то положили. */
function settle(shelves: string[], need: number[], orderPieces: string[], shelf: number, fx: Effects) {
  const sh = shelves[shelf];
  if (sh.length < MERGE_COUNT) return;
  const top = sh.slice(-MERGE_COUNT);
  const piece = clean(top[0]);
  // Ржавая деталь сливается наравне с чистыми.
  if (!top.split('').every((c) => clean(c) === piece)) return;
  const result = nextRank(piece);
  if (!result) return; // колёса не сливаются
  const rest = sh.slice(0, -MERGE_COUNT);
  // Слияние сбивает ржавчину со всех деталей этой полки (при вместимости 4 сливается вся полка — на будущее,
  // если появятся полки длиннее).
  const rusty = [...rest].map((c, i) => (isRusty(c) ? i : -1)).filter((i) => i >= 0);
  if (rusty.length) fx.rustOff = { shelf, indices: rusty };
  shelves[shelf] = clean(rest) + result;
  fx.merge = { shelf, piece, result };
  const oi = orderPieces.findIndex((p, i) => p === result && need[i] > 0);
  if (oi >= 0) {
    need[oi]--;
    shelves[shelf] = shelves[shelf].slice(0, -1);
    fx.delivered = { shelf, piece: result, orderIndex: oi };
  }
}

/** Применяет действие. null — действие невозможно. */
export function apply(s: State, a: Action): { state: State; fx: Effects } | null {
  const shelves = s.shelves.slice();
  const need = s.need.slice();
  const fx: Effects = { moved: [], merge: null, delivered: null, rustOff: null };
  if (a.kind === 'move') {
    const n = moveCount(s, a.from, a.to);
    if (n === 0) return null;
    const src = shelves[a.from];
    const dst = shelves[a.to];
    const piece = src[src.length - 1];
    for (let k = 0; k < n; k++) {
      fx.moved.push({ from: a.from, fromIndex: src.length - 1 - k, to: a.to, toIndex: dst.length + k, piece });
    }
    shelves[a.from] = src.slice(0, src.length - n);
    shelves[a.to] = dst + piece.repeat(n);
    settle(shelves, need, s.orderPieces, a.to, fx);
    return { state: { ...s, shelves, need, moves: s.moves + 1 }, fx };
  }
  const n = magnetCount(s, a.shelf);
  if (n === 0) return null;
  const dst = shelves[a.shelf];
  const piece = clean(dst[dst.length - 1]);
  let quota = n;
  let toIndex = dst.length;
  for (let i = 0; i < shelves.length && quota > 0; i++) {
    if (i === a.shelf) continue;
    const g = topGroup(shelves[i]);
    if (!g || g.piece !== piece) continue;
    const k = Math.min(g.count, quota);
    for (let j = 0; j < k; j++) fx.moved.push({ from: i, fromIndex: shelves[i].length - 1 - j, to: a.shelf, toIndex: toIndex++, piece });
    shelves[i] = shelves[i].slice(0, shelves[i].length - k);
    quota -= k;
  }
  shelves[a.shelf] = dst + piece.repeat(n);
  settle(shelves, need, s.orderPieces, a.shelf, fx);
  return { state: { ...s, shelves, need, magnetUsed: true }, fx };
}

export function isWon(s: State): boolean {
  return s.need.every((n) => n === 0);
}

/** Ходов нет: ни одного осмысленного хода, и магнит ничего не даст. */
export function isDeadEnd(s: State): boolean {
  return !isWon(s) && meaningfulMoves(s).length === 0 && magnetTargets(s).length === 0;
}

/** Ходы кончились (только для уровней с лимитом). */
export function outOfMoves(s: State, limit: number | null): boolean {
  return limit !== null && !isWon(s) && s.moves >= limit;
}

/** Сколько позиций заказа уже собрано (в штуках). */
export function orderProgress(level: Level, s: State): { done: number; total: number } {
  const total = level.order.reduce((a, o) => a + o.count, 0);
  return { done: total - s.need.reduce((a, n) => a + n, 0), total };
}

/**
 * Пороги звёзд для уровня с лимитом: maxLeftover = лимит − минимум ходов.
 * 3 звезды — осталось не меньше maxLeftover − 1, 2 — не меньше половины (вниз).
 */
export function starThresholds(maxLeftover: number): { two: number; three: number } {
  return { two: Math.floor(maxLeftover / 2), three: Math.max(0, maxLeftover - 1) };
}

/**
 * Звёзды за победу.
 * С лимитом — по оставшимся ходам (лимит с учётом незаметного облегчения, без «+5 ходов»).
 * Без лимита — по отменам: 0 → 3, 1–2 → 2, больше → 1.
 */
export function starsFor(level: Level, opts: { moves: number; limit: number | null; undos: number }): number {
  if (level.moves === null || !level.stars || opts.limit === null) {
    if (opts.undos === 0) return 3;
    return opts.undos <= 2 ? 2 : 1;
  }
  const left = opts.limit - opts.moves;
  if (left >= level.stars.three) return 3;
  if (left >= level.stars.two) return 2;
  return 1;
}

export { MAX_RANK };
