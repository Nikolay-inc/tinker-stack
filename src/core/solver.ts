// Решатель: поиск в ширину по состояниям (0-1 BFS — магнит ходом не считается).
// Полки одинаковые, поэтому состояние хэшируется по отсортированным полкам: перестановки полок
// считаются одним состоянием — это сокращает перебор в разы.

import { apply, isMeaningful, isWon, magnetTargets } from './game';
import type { Action, State } from './types';

export interface SolveOptions {
  /** Разрешить магнит (если он ещё не использован). */
  magnet?: boolean;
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
  return s.shelves.slice().sort().join('|') + '#' + s.need.join(',') + (s.magnetUsed ? 'm' : '');
}

export function solve(start: State, opts: SolveOptions = {}): SolveResult {
  const useMagnet = opts.magnet ?? true;
  const maxMoves = opts.maxMoves ?? Infinity;
  const maxStates = opts.maxStates ?? 3_000_000;
  const root: State = useMagnet ? start : { ...start, magnetUsed: true };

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

    if (!s.magnetUsed) for (const shelf of magnetTargets(s)) relax({ kind: 'magnet', shelf }, 0);
    for (let from = 0; from < s.shelves.length; from++) {
      if (!s.shelves[from]) continue;
      for (let to = 0; to < s.shelves.length; to++) if (isMeaningful(s, from, to)) relax({ kind: 'move', from, to }, 1);
    }
  }
  return { solvable: false, minMoves: -1, path: [], states: states.length, capped };
}

export type Hint = { kind: 'action'; action: Action; minMoves: number } | { kind: 'none' };

/**
 * Следующий верный ход из текущего положения. Сначала ищем без магнита (магнит — ресурс
 * игрока, подсказка не тратит его зря), и только если без него не успеть — с магнитом.
 */
export function hint(s: State, remaining: number | null, maxStates = 400_000): Hint {
  const maxMoves = remaining ?? Infinity;
  const plain = solve(s, { magnet: false, maxMoves, maxStates });
  if (plain.solvable && plain.path.length) return { kind: 'action', action: plain.path[0], minMoves: plain.minMoves };
  if (!s.magnetUsed) {
    const withMagnet = solve(s, { magnet: true, maxMoves, maxStates });
    if (withMagnet.solvable && withMagnet.path.length) return { kind: 'action', action: withMagnet.path[0], minMoves: withMagnet.minMoves };
  }
  return { kind: 'none' };
}

/** Решаемо ли положение в оставшиеся ходы. */
export function solvableFrom(s: State, remaining: number | null, maxStates = 400_000): boolean {
  const r = solve(s, { magnet: true, maxMoves: remaining ?? Infinity, maxStates });
  return r.solvable || r.capped; // при упоре в лимит не пугаем игрока ложным «тупиком»
}

/** Не считаем дальше: число решений бывает астрономическим. */
const PATHS_CAP = 1e12;

/**
 * Ширина решений: сколько разных кратчайших последовательностей ходов (без магнита) ведут к победе.
 * Поиск в ширину по слоям с подсчётом путей; перестановки полок — одно состояние, как в solve.
 */
export function countShortest(start: State, maxStates = 1_500_000): { minMoves: number; paths: number; capped: boolean } {
  const root: State = { ...start, magnetUsed: true };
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
  const root: State = { ...s, magnetUsed: true };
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
