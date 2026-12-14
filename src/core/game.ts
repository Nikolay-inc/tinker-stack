// Правила игры: неизменяемое состояние, ходы, слияние, заказ, магнит, звёзды.
// Ящик (этап 8.1): скрытые детали лежат под открытыми; верхняя открывается, как только оказывается сверху полки
// (openTop после каждого действия, которое что-то с полки забрало).

import { clean, fits, isGrease, isHidden, isObstacle, isRusty, nextRank, paintAs, rankOf, reveal } from './pieces';
import { CAPACITY, MAGNET_PULL, NARROW_CAPACITY, MAX_RANK, MERGE_COUNT, type Action, type Effects, type Level, type State } from './types';

export interface StartOptions {
  /** Незаметное облегчение: добавить пустые полки. */
  extraShelves?: number;
  /** Бустеры игрока (прокачка в мастерской): заряды магнита (если магнит на уровне есть), места запасной полки, ключи. */
  boosters?: Boosters;
}

export interface Boosters {
  magnets?: number;
  spare?: number;
  keys?: number;
}

export function initialState(level: Level, opts: StartOptions = {}): State {
  const shelves = level.shelves.map((s) => s.join(''));
  shelves.forEach((_, i) => openTop(shelves, i));
  for (let i = 0; i < (opts.extraShelves ?? 0); i++) shelves.push('');
  return {
    shelves,
    need: level.order.map((o) => o.count),
    orderPieces: level.order.map((o) => o.piece),
    magnets: level.magnet ? Math.max(1, opts.boosters?.magnets ?? 1) : 0,
    spare: Array.from({ length: Math.max(0, opts.boosters?.spare ?? 0) }, () => ''),
    keys: Math.max(0, opts.boosters?.keys ?? 0),
    moves: 0,
    // Без замков — пустой массив: горячий путь решателя (moveCount, stateKey) его почти не замечает.
    locks: level.locks?.some((n) => n > 0) ? shelves.map((_, i) => Math.max(0, level.locks?.[i] ?? 0)) : [],
    forms: level.queue?.length ? [level.order, ...level.queue] : [],
    form: 0,
    paint: level.paint?.some((c) => c >= 0) ? shelves.map((_, i) => level.paint?.[i] ?? -1) : [],
    narrow: level.narrow?.some(Boolean) ? shelves.map((_, i) => level.narrow?.[i] ?? false) : [],
  };
}

/** Сколько деталей вмещает полка: узкая (этап 10.3) — NARROW_CAPACITY, обычная — CAPACITY. */
export const capOf = (s: State, i: number): number => (s.narrow && s.narrow.length && s.narrow[i] ? NARROW_CAPACITY : CAPACITY);

/** Цвет покрасочной камеры полки (−1 — не камера). */
export const paintOf = (s: State, i: number): number => (s.paint && s.paint.length ? (s.paint[i] ?? -1) : -1);

/** Какой станет деталь piece, если положить её на полку to (камера перекрашивает, этап 10.2). */
export const landed = (s: State, to: number, piece: string): string => {
  const c = paintOf(s, to);
  // Красит только пустая камера: пока в ней что-то лежит, туда кладут лишь детали её цвета.
  return c < 0 || s.shelves[to] ? piece : paintAs(piece, c);
};

/** Есть ли у уровня очередь заказов (этап 8.3). */
export const hasQueue = (s: State): boolean => (s.forms?.length ?? 0) > 1;

/**
 * Текущий бланк собран — открывается следующий (этап 8.3): детали, которые ждали его на полках (сверху полки),
 * сами улетают в него. Бланк может собраться сразу — тогда открывается ещё следующий.
 */
function advanceForm(st: State, fx: Effects): State {
  if (!hasQueue(st)) return st;
  let s = st;
  while (s.form < s.forms.length - 1 && s.need.every((n) => n === 0)) {
    const form = s.form + 1;
    const items = s.forms[form];
    const need = items.map((o) => o.count);
    const orderPieces = items.map((o) => o.piece);
    const shelves = s.shelves.slice();
    const pulled: NonNullable<Effects['form']>['pulled'] = fx.form?.pulled ?? [];
    for (let i = 0; i < shelves.length; i++) {
      if (isLocked(s, i)) continue;
      let sh = shelves[i];
      for (;;) {
        const top = sh[sh.length - 1];
        const oi = top === undefined ? -1 : orderPieces.findIndex((p, k) => p === top && need[k] > 0);
        if (oi < 0) break;
        need[oi]--;
        pulled.push({ shelf: i, index: sh.length - 1, piece: top, orderIndex: oi });
        sh = sh.slice(0, -1);
      }
      if (sh !== shelves[i]) {
        shelves[i] = sh;
        openTop(shelves, i, fx);
      }
    }
    fx.form = { index: form, pulled };
    s = { ...s, shelves, need, orderPieces, form };
  }
  return s;
}

/** Полка на замке (этап 8.2): с неё ничего не взять и на неё ничего не положить, пока не собраны колёса. */
export function isLocked(s: State, i: number): boolean {
  const L = s.locks;
  return L !== undefined && L.length > 0 && L[i] > 0;
}
/** Есть ли в положении закрытые полки. */
export function hasLocks(s: State): boolean {
  const L = s.locks;
  if (L === undefined) return false;
  for (let i = 0; i < L.length; i++) if (L[i] > 0) return true;
  return false;
}

/** Есть ли на полке помеха, которую снимает ключ: ржавчина или крышка ящика (позже — замок). */
export const hasObstacle = (shelf: string) => [...shelf].some(isObstacle);
/** Есть ли в ящиках полки скрытые детали. */
export const hasHidden = (shelf: string) => [...shelf].some(isHidden);

/** Полки, на которых ключ может снять помеху (если ключи есть): ржавчина, крышка ящика, замок. */
export function keyTargets(s: State): number[] {
  if (s.keys <= 0) return [];
  return s.shelves.map((_, i) => i).filter((i) => isLocked(s, i) || hasObstacle(s.shelves[i]));
}

/** Есть ли в положении работа для ключа (без учёта зарядов) — показывать ли кнопку «Ключ». */
export const keyUseful = (s: State): boolean => s.shelves.some((sh, i) => isLocked(s, i) || hasObstacle(sh));

/** Верхняя деталь полки в ящике — открывается (крышка снята). Возвращает номер открытой детали или -1. */
function openTop(shelves: string[], i: number, fx?: Effects): number {
  const sh = shelves[i];
  if (!sh || !isHidden(sh[sh.length - 1])) return -1;
  shelves[i] = sh.slice(0, -1) + reveal(sh[sh.length - 1]);
  fx?.opened?.push({ shelf: i, index: sh.length - 1 });
  return sh.length - 1;
}

/** Можно ли отложить верхнюю группу полки from в место slot запасной полки. */
export function canStash(s: State, from: number, slot: number): boolean {
  return s.spare[slot] === '' && !isLocked(s, from) && !!topGroup(s.shelves[from] ?? '');
}

/** Сколько отложенных деталей из места slot встанет на полку to (0 — нельзя). */
export function unstashCount(s: State, slot: number, to: number): number {
  const g = s.spare[slot];
  const dst = s.shelves[to];
  if (!g || dst === undefined || isLocked(s, to)) return 0;
  const space = capOf(s, to) - dst.length;
  if (space <= 0) return 0;
  if (dst && !fits(dst, landed(s, to, g[0]))) return 0;
  return Math.min(isGrease(g[0]) ? 1 : g.length, space);
}

/** Все действия с запасной полкой из положения (для решателя и «ходов нет»). */
export function spareActions(s: State): Action[] {
  const out: Action[] = [];
  s.spare.forEach((g, slot) => {
    if (g) {
      for (let to = 0; to < s.shelves.length; to++) if (unstashCount(s, slot, to) > 0) out.push({ kind: 'unstash', slot, to });
    } else if (s.spare.indexOf('') === slot) {
      // Пустые места одинаковые — откладываем только в первое пустое.
      for (let from = 0; from < s.shelves.length; from++) if (canStash(s, from, slot)) out.push({ kind: 'stash', from, slot });
    }
  });
  return out;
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
  const L = s.locks;
  if (L !== undefined && L.length > 0 && (L[from] > 0 || L[to] > 0)) return 0;
  const g = topGroup(src);
  if (!g) return 0;
  const space = capOf(s, to) - dst.length;
  if (space <= 0) return 0;
  // Положить можно на такую же деталь (ржавая снизу не мешает); смазку — на деталь её уровня и наоборот (этап 10.1).
  if (dst && !fits(dst, landed(s, to, g.piece))) return 0;
  return Math.min(isGrease(g.piece) ? 1 : g.count, space);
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
  const src = s.shelves[from];
  // Перекраска в камере меняет детали — такой перенос осмысленный.
  if (landed(s, to, src[src.length - 1]) !== src[src.length - 1]) return true;
  return !(s.shelves[to] === '' && n === src.length);
}

export function meaningfulMoves(s: State): Action[] {
  return legalMoves(s).filter((a) => a.kind === 'move' && isMeaningful(s, a.from, a.to));
}

/** Сколько деталей притянет магнит на полку (0 — нельзя). */
export function magnetCount(s: State, shelf: number): number {
  if (s.magnets <= 0 || isLocked(s, shelf)) return 0;
  const dst = s.shelves[shelf];
  if (!dst) return 0;
  const piece = clean(dst[dst.length - 1]);
  // Смазку магнит не тянет и к смазке ничего не притягивает.
  if (isGrease(piece)) return 0;
  let quota = Math.min(MAGNET_PULL, capOf(s, shelf) - dst.length);
  let pulled = 0;
  for (let i = 0; i < s.shelves.length && quota > 0; i++) {
    if (i === shelf || isLocked(s, i)) continue;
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

/**
 * Что получится слиянием верхних четырёх деталей полки: деталь, из которой собрано, и результат; null — не сливаются.
 * Ржавая деталь сливается наравне с чистыми; одна смазка того же уровня заменяет любую деталь (этап 10.1).
 */
export function mergeOf(sh: string): { piece: string; result: string; grease: boolean } | null {
  if (sh.length < MERGE_COUNT) return null;
  let piece = '';
  let greased = 0;
  for (let i = sh.length - MERGE_COUNT; i < sh.length; i++) {
    const c = clean(sh[i]);
    if (isHidden(c)) return null;
    if (isGrease(c)) {
      greased++;
      continue;
    }
    if (piece && c !== piece) return null;
    piece = c;
  }
  if (!piece || greased > 1) return null;
  if (greased) {
    const g = sh.slice(-MERGE_COUNT).split('').find((c) => isGrease(c))!;
    if (rankOf(g) !== rankOf(piece)) return null;
  }
  const result = nextRank(piece);
  return result ? { piece, result, grease: greased > 0 } : null; // колёса не сливаются
}

/** Слияние и доставка в заказ после того, как на полку что-то положили. */
function settle(shelves: string[], need: number[], orderPieces: string[], shelf: number, fx: Effects, locks: number[]): number[] {
  const sh = shelves[shelf];
  const m = mergeOf(sh);
  if (!m) return locks;
  const { piece, result } = m;
  const rest = sh.slice(0, -MERGE_COUNT);
  // Слияние сбивает ржавчину со всех деталей этой полки (при вместимости 4 сливается вся полка — на будущее,
  // если появятся полки длиннее).
  const rusty = [...rest].map((c, i) => (isRusty(c) ? i : -1)).filter((i) => i >= 0);
  if (rusty.length) fx.rustOff = { shelf, indices: rusty };
  shelves[shelf] = clean(rest) + result;
  fx.merge = { shelf, piece, result, ...(m.grease ? { grease: true } : {}) };
  // Собрано колесо: каждый замок стал на одно колесо ближе к открытию (этап 8.2).
  if (rankOf(result) === MAX_RANK && locks.some((n) => n > 0)) {
    const down = locks.map((n, i) => (n > 0 ? i : -1)).filter((i) => i >= 0);
    locks = locks.map((n) => Math.max(0, n - 1));
    fx.locks = { shelves: down, opened: down.filter((i) => locks[i] === 0) };
  }
  const oi = orderPieces.findIndex((p, i) => p === result && need[i] > 0);
  if (oi >= 0) {
    need[oi]--;
    shelves[shelf] = shelves[shelf].slice(0, -1);
    fx.delivered = { shelf, piece: result, orderIndex: oi };
  }
  return locks;
}

/** Применяет действие. null — действие невозможно. */
export function apply(s: State, a: Action): { state: State; fx: Effects } | null {
  const shelves = s.shelves.slice();
  const need = s.need.slice();
  let locks = s.locks ?? [];
  const fx: Effects = { moved: [], merge: null, delivered: null, rustOff: null, spare: null, unrust: null, opened: [], locks: null, form: null };
  if (a.kind === 'key') {
    if (s.keys <= 0) return null;
    // Замок — самая верхняя помеха: ключ сначала открывает полку.
    if (isLocked(s, a.shelf)) {
      locks = locks.map((n, i) => (i === a.shelf ? 0 : n));
      fx.unrust = { shelf: a.shelf, index: -1, kind: 'lock' };
      return { state: { ...s, locks, keys: s.keys - 1 }, fx };
    }
    const sh = shelves[a.shelf] ?? '';
    // Ключ снимает верхнюю помеху полки: ржавчину или крышку ящика.
    let index = -1;
    for (let i = sh.length - 1; i >= 0; i--)
      if (isObstacle(sh[i])) {
        index = i;
        break;
      }
    if (index < 0) return null;
    const box = isHidden(sh[index]);
    shelves[a.shelf] = sh.slice(0, index) + (box ? reveal(sh[index]) : clean(sh[index])) + sh.slice(index + 1);
    fx.unrust = box ? { shelf: a.shelf, index, kind: 'box' } : { shelf: a.shelf, index };
    return { state: { ...s, shelves, keys: s.keys - 1 }, fx };
  }
  if (a.kind === 'stash') {
    if (!canStash(s, a.from, a.slot)) return null;
    const g = topGroup(shelves[a.from])!;
    const src = shelves[a.from];
    shelves[a.from] = src.slice(0, src.length - g.count);
    const spare = s.spare.slice();
    spare[a.slot] = g.piece.repeat(g.count);
    fx.spare = { dir: 'in', slot: a.slot, shelf: a.from, piece: g.piece, count: g.count, shelfIndex: src.length - g.count };
    openTop(shelves, a.from, fx);
    return { state: { ...s, shelves, spare, moves: s.moves + 1 }, fx };
  }
  if (a.kind === 'unstash') {
    const n = unstashCount(s, a.slot, a.to);
    if (n === 0) return null;
    const spare = s.spare.slice();
    const g = spare[a.slot];
    const dst = shelves[a.to];
    const put = landed(s, a.to, g[0]);
    shelves[a.to] = dst + put.repeat(n);
    spare[a.slot] = g.slice(n);
    fx.spare = { dir: 'out', slot: a.slot, shelf: a.to, piece: g[0], count: n, shelfIndex: dst.length };
    if (put !== g[0]) fx.painted = { shelf: a.to, indices: Array.from({ length: n }, (_, k) => dst.length + k), from: g[0], to: put };
    locks = settle(shelves, need, s.orderPieces, a.to, fx, locks);
    openTop(shelves, a.to, fx);
    return { state: advanceForm({ ...s, shelves, need, spare, locks, moves: s.moves + 1 }, fx), fx };
  }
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
    const put = landed(s, a.to, piece);
    shelves[a.to] = dst + put.repeat(n);
    if (put !== piece) fx.painted = { shelf: a.to, indices: Array.from({ length: n }, (_, k) => dst.length + k), from: piece, to: put };
    openTop(shelves, a.from, fx);
    locks = settle(shelves, need, s.orderPieces, a.to, fx, locks);
    openTop(shelves, a.to, fx);
    return { state: advanceForm({ ...s, shelves, need, locks, moves: s.moves + 1 }, fx), fx };
  }
  const n = magnetCount(s, a.shelf);
  if (n === 0) return null;
  const dst = shelves[a.shelf];
  const piece = clean(dst[dst.length - 1]);
  let quota = n;
  let toIndex = dst.length;
  for (let i = 0; i < shelves.length && quota > 0; i++) {
    if (i === a.shelf || isLocked(s, i)) continue;
    const g = topGroup(shelves[i]);
    if (!g || g.piece !== piece) continue;
    const k = Math.min(g.count, quota);
    for (let j = 0; j < k; j++) fx.moved.push({ from: i, fromIndex: shelves[i].length - 1 - j, to: a.shelf, toIndex: toIndex++, piece });
    shelves[i] = shelves[i].slice(0, shelves[i].length - k);
    openTop(shelves, i, fx);
    quota -= k;
  }
  shelves[a.shelf] = dst + piece.repeat(n);
  locks = settle(shelves, need, s.orderPieces, a.shelf, fx, locks);
  openTop(shelves, a.shelf, fx);
  return { state: advanceForm({ ...s, shelves, need, locks, magnets: s.magnets - 1 }, fx), fx };
}

export function isWon(s: State): boolean {
  return s.need.every((n) => n === 0);
}

/** Ходов нет: ни одного осмысленного хода, и ни магнит, ни ключ, ни запасная полка ничего не дадут. */
export function isDeadEnd(s: State): boolean {
  return !isWon(s) && meaningfulMoves(s).length === 0 && magnetTargets(s).length === 0 && keyTargets(s).length === 0 && spareActions(s).length === 0;
}

/** Ходы кончились (только для уровней с лимитом). */
export function outOfMoves(s: State, limit: number | null): boolean {
  return limit !== null && !isWon(s) && s.moves >= limit;
}

/** Сколько позиций заказа уже собрано (в штуках). */
export function orderProgress(level: Level, s: State): { done: number; total: number } {
  // С очередью (этап 8.3) — по всем бланкам: прошлые собраны целиком, следующие — ещё нет.
  const forms = hasQueue(s) ? s.forms : [level.order];
  const sum = (f: { count: number }[]) => f.reduce((a, o) => a + o.count, 0);
  const total = forms.reduce((a, f) => a + sum(f), 0);
  const before = forms.slice(0, s.form ?? 0).reduce((a, f) => a + sum(f), 0);
  const current = sum(forms[s.form ?? 0] ?? []);
  return { done: before + current - s.need.reduce((a, n) => a + n, 0), total };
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
