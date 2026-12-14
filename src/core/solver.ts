// Решатель: поиск в ширину по состояниям (0-1 BFS — магнит и ключ ходом не считаются, запасная полка — по ходу).
// Полки одинаковые, поэтому состояние хэшируется по отсортированным полкам: перестановки полок
// считаются одним состоянием — это сокращает перебор в разы.

import { apply, hasLocks, isMeaningful, isWon, keyTargets, magnetTargets, spareActions } from './game';
import type { Action, State } from './types';

export interface SolveOptions {
  /** Разрешить магнит (если заряды есть). */
  magnet?: boolean;
  /** Разрешить ключ и «отложить» на запасную полку (вернуть отложенное можно всегда). */
  tools?: boolean;
  /** Не искать дальше этого числа ходов. */
  maxMoves?: number;
  /** Ограничение перебора (защита от зависания в браузере). */
  maxStates?: number;
  /**
   * Уже известные положения: ключ → за сколько ходов (не больше) из него точно выигрывается. Дойдя до такого
   * положения в пределах maxMoves, поиск сразу отвечает «решается» (minMoves тогда — верхняя оценка).
   */
  known?: Map<string, number>;
}

export interface SolveResult {
  solvable: boolean;
  /** Минимум ходов до победы (магнит не считается). */
  minMoves: number;
  /** Оптимальная последовательность действий из исходного состояния. */
  path: Action[];
  /** Сколько состояний перебрано. */
  states: number;
  /** Перебор упёрся в maxStates — ответ «не решается» ненадёжен. */
  capped: boolean;
}

export function stateKey(s: State): string {
  const spare = s.spare.length ? '#s' + s.spare.slice().sort().join(',') : '';
  // Полки на замке не равны открытым: замок — часть ключа полки (этап 8.2).
  // Покрасочная камера (этап 10.2) — тоже свойство полки: её цвет входит в ключ полки.
  let shelves = hasLocks(s) ? s.shelves.map((sh, i) => (s.locks[i] ? `${sh}@${s.locks[i]}` : sh)) : s.shelves.slice();
  if (s.paint && s.paint.length) shelves = shelves.map((sh, i) => (s.paint[i] >= 0 ? `${sh}%${s.paint[i]}` : sh));
  // Узкая полка (этап 10.3) вмещает меньше — тоже свойство полки.
  if (s.narrow && s.narrow.length) shelves = shelves.map((sh, i) => (s.narrow[i] ? `${sh}^` : sh));
  return shelves.sort().join('|') + (s.form ? '#f' + s.form : '') + '#' + s.need.join(',') + '#m' + s.magnets + (s.keys ? '#k' + s.keys : '') + spare;
}

/** Положение без бустеров: магнит и ключи кончились, отложенное остаётся (его можно вернуть). */
export const withoutBoosters = (s: State): State => ({ ...s, magnets: 0, keys: 0 });

export function solve(start: State, opts: SolveOptions = {}): SolveResult {
  const useMagnet = opts.magnet ?? true;
  const tools = opts.tools ?? true;
  const maxMoves = opts.maxMoves ?? Infinity;
  const maxStates = opts.maxStates ?? 3_000_000;
  let root: State = useMagnet ? start : { ...start, magnets: 0 };
  if (!tools) root = { ...root, keys: 0 };

  const states: State[] = [root];
  const parent: number[] = [-1];
  const via: (Action | null)[] = [null];
  const dist: number[] = [0];
  const index = new Map<string, number>([[stateKey(root), 0]]);
  const expanded: boolean[] = [false];
  // Дек на массиве с двумя концами: 0-рёбра — в начало, 1-рёбра — в конец.
  let front: number[] = [0];
  let back: number[] = [];
  let capped = false;

  const result = (found: number): SolveResult => {
    const path: Action[] = [];
    for (let n = found; parent[n] !== -1; n = parent[n]) path.push(via[n]!);
    path.reverse();
    return { solvable: true, minMoves: dist[found], path, states: states.length, capped: false };
  };

  while (front.length || back.length) {
    if (!front.length) {
      front = back.reverse();
      back = [];
    }
    const n = front.pop()!;
    if (expanded[n]) continue;
    expanded[n] = true;
    const s = states[n];
    if (isWon(s)) return result(n);
    const d = dist[n];
    if (opts.known) {
      const k = opts.known.get(stateKey(s));
      if (k !== undefined && d + k <= maxMoves) return { ...result(n), minMoves: d + k };
    }

    const relax = (a: Action, cost: 0 | 1) => {
      const nd = d + cost;
      if (nd > maxMoves) return;
      const r = apply(s, a);
      if (!r) return;
      const key = stateKey(r.state);
      const known = index.get(key);
      if (known === undefined) {
        if (states.length >= maxStates) {
          capped = true;
          return;
        }
        const id = states.length;
        states.push(r.state);
        parent.push(n);
        via.push(a);
        dist.push(nd);
        expanded.push(false);
        index.set(key, id);
        (cost === 0 ? front : back).push(id);
      } else if (!expanded[known] && nd < dist[known]) {
        states[known] = r.state;
        parent[known] = n;
        via[known] = a;
        dist[known] = nd;
        (cost === 0 ? front : back).push(known);
      }
    };

    if (s.magnets > 0) for (const shelf of magnetTargets(s)) relax({ kind: 'magnet', shelf }, 0);
    for (const shelf of keyTargets(s)) relax({ kind: 'key', shelf }, 0);
    for (let from = 0; from < s.shelves.length; from++) {
      if (!s.shelves[from]) continue;
      for (let to = 0; to < s.shelves.length; to++) if (isMeaningful(s, from, to)) relax({ kind: 'move', from, to }, 1);
    }
    // Отложить — только когда свободной полки нет: иначе перенос на пустую полку стоит столько же, а перебор
    // с запасной полкой разрастается в разы. Вернуть отложенное можно всегда.
    if (s.spare.length) {
      const full = !s.shelves.includes('');
      for (const a of spareActions(s)) if (a.kind === 'unstash' || (tools && full)) relax(a, 1);
    }
  }
  return { solvable: false, minMoves: -1, path: [], states: states.length, capped };
}

export type Hint = { kind: 'action'; action: Action; minMoves: number } | { kind: 'none' };

/** Предел перебора подсказки с ключом и запасной полкой. */
export const TOOL_STATES = 60_000;

/**
 * Следующий верный ход из текущего положения. Бустеры — ресурс игрока, подсказка не тратит их зря: сначала ищем
 * без них, потом с ключом и запасной полкой, и только если без магнита не успеть — со всем.
 */
export function hint(s: State, remaining: number | null, maxStates = 400_000): Hint {
  const maxMoves = remaining ?? Infinity;
  const hasTools = s.keys > 0 || s.spare.some((g) => g === '');
  // Перебор с ключом и запасной полкой разрастается в разы — ему меньший предел (иначе подсказка думает секунды).
  const toolStates = Math.min(maxStates, TOOL_STATES);
  const tries: SolveOptions[] = [{ magnet: false, tools: false, maxStates }];
  if (hasTools) tries.push({ magnet: false, tools: true, maxStates: toolStates });
  if (s.magnets > 0) tries.push({ magnet: true, tools: hasTools, maxStates: hasTools ? toolStates : maxStates });
  for (const o of tries) {
    const r = solve(s, { ...o, maxMoves });
    if (r.solvable && r.path.length) return { kind: 'action', action: r.path[0], minMoves: r.minMoves };
  }
  return { kind: 'none' };
}

/** Решаемо ли положение в оставшиеся ходы. */
export function solvableFrom(s: State, remaining: number | null, maxStates = 400_000): boolean {
  const maxMoves = remaining ?? Infinity;
  // При упоре в лимит не пугаем игрока ложным «тупиком».
  const plain = solve(s, { magnet: true, tools: false, maxMoves, maxStates });
  if (plain.solvable || plain.capped) return true;
  if (s.keys <= 0 && !s.spare.includes('')) return false;
  const r = solve(s, { magnet: true, tools: true, maxMoves, maxStates: Math.min(maxStates, TOOL_STATES) });
  return r.solvable || r.capped;
}

/** Не считаем дальше: число решений бывает астрономическим. */
const PATHS_CAP = 1e12;

/**
 * Ширина решений: сколько разных кратчайших последовательностей ходов (без магнита) ведут к победе.
 * Поиск в ширину по слоям с подсчётом путей; перестановки полок — одно состояние, как в solve.
 */
export function countShortest(start: State, maxStates = 1_500_000): { minMoves: number; paths: number; capped: boolean } {
  const root: State = { ...start, magnets: 0, keys: 0, spare: [] };
  const rootKey = stateKey(root);
  let layer = new Map<string, { s: State; n: number }>([[rootKey, { s: root, n: 1 }]]);
  const seen = new Set([rootKey]);
  for (let depth = 0; layer.size; depth++) {
    let wins = 0;
    for (const { s, n } of layer.values()) if (isWon(s)) wins = Math.min(PATHS_CAP, wins + n);
    if (wins) return { minMoves: depth, paths: wins, capped: false };
    const next = new Map<string, { s: State; n: number }>();
    for (const { s, n } of layer.values()) {
      for (let from = 0; from < s.shelves.length; from++) {
        if (!s.shelves[from]) continue;
        for (let to = 0; to < s.shelves.length; to++) {
          if (!isMeaningful(s, from, to)) continue;
          const st = apply(s, { kind: 'move', from, to })!.state;
          const key = stateKey(st);
          const entry = next.get(key);
          if (entry) entry.n = Math.min(PATHS_CAP, entry.n + n);
          else if (!seen.has(key)) {
            seen.add(key);
            next.set(key, { s: st, n });
          }
        }
      }
    }
    if (seen.size > maxStates) return { minMoves: -1, paths: 0, capped: true };
    layer = next;
  }
  return { minMoves: -1, paths: 0, capped: false };
}

/**
 * Выигрывается ли положение за rem ходов (без магнита). known — общий кэш между вызовами: найденные решения
 * дописываются в него (каждое положение на пути — с оценкой ходов до победы), и следующие проверки
 * соседних положений обрываются, едва дойдя до уже известного.
 */
export function winnableWithin(s: State, rem: number, known: Map<string, number>, maxStates = 1_500_000): boolean {
  const root: State = { ...s, magnets: 0, keys: 0, spare: [] };
  const k0 = known.get(stateKey(root));
  if (k0 !== undefined && k0 <= rem) return true;
  const r = solve(root, { magnet: false, maxMoves: rem, maxStates, known });
  if (!r.solvable) return false;
  let cur = root;
  r.path.forEach((a, i) => {
    const key = stateKey(cur);
    const bound = r.minMoves - i;
    if ((known.get(key) ?? Infinity) > bound) known.set(key, bound);
    cur = apply(cur, a)!.state;
  });
  return true;
}
