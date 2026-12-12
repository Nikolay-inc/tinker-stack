// «Ящик с сюрпризом» (этап 8.1): проверка, что уровень не требует угадывания (как fogFair в Glowtrail).
//
// Игрок не видит деталей в ящиках, но может знать их набор (его выдают заказ и счёт деталей: 4 → 1).
// «Осторожный игрок» на каждом шаге делает только такой ход, после которого уровень ещё выигрывается в лимит
// при ЛЮБОЙ раскладке скрытых деталей по ящикам (перестановки того же набора). Уровень честный, если такой ход
// находится на каждом шаге, пока ящики не открылись (дальше игра без тайн). Иначе — где-то пришлось бы угадывать.

import { apply, initialState, isWon, meaningfulMoves } from './game';
import { hide, isHidden, reveal } from './pieces';
import { solve, winnableWithin } from './solver';
import type { Action, Level, State } from './types';

export interface BoxReport {
  /** Решение находится без угадывания. */
  ok: boolean;
  /** Сколько ходов сделал осторожный игрок, пока ящики не открылись. */
  steps: number;
  /** На каком ходу безопасного хода не нашлось (если не ok). */
  stuckAt?: number;
  /** Сколько раскладок ящиков проверялось на первом шаге. */
  worlds: number;
}

/** Сколько раскладок скрытых деталей проверяем на шаге (все перестановки, если их не больше; иначе — выборка). */
export const BOX_WORLDS = 12;

/** Есть ли на уровне ящики. */
export const hasBoxes = (level: Level): boolean => level.shelves.some((s) => s.some(isHidden));

/** Места скрытых деталей в положении: полка и номер снизу. */
function hiddenSlots(s: State): { shelf: number; index: number }[] {
  const out: { shelf: number; index: number }[] = [];
  s.shelves.forEach((sh, shelf) => [...sh].forEach((p, index) => isHidden(p) && out.push({ shelf, index })));
  return out;
}

/** Все различные перестановки набора (до cap штук; детерминированно — в лексикографическом порядке). */
function permutations(items: string[], cap: number): string[][] {
  const sorted = items.slice().sort();
  const out: string[][] = [];
  const used = sorted.map(() => false);
  const cur: string[] = [];
  const go = () => {
    if (out.length >= cap) return;
    if (cur.length === sorted.length) {
      out.push(cur.slice());
      return;
    }
    for (let i = 0; i < sorted.length; i++) {
      if (used[i] || (i > 0 && sorted[i] === sorted[i - 1] && !used[i - 1])) continue;
      used[i] = true;
      cur.push(sorted[i]);
      go();
      cur.pop();
      used[i] = false;
    }
  };
  go();
  return out;
}

/** Раскладки ящиков, которые игрок не может отличить от настоящей: настоящая и перестановки её набора. */
export function boxWorlds(s: State, cap = BOX_WORLDS): State[] {
  const slots = hiddenSlots(s);
  if (!slots.length) return [s];
  const real = slots.map((h) => reveal(s.shelves[h.shelf][h.index]));
  const perms = permutations(real, cap * 4);
  // Перестановок много — берём равномерно по списку (детерминированно), настоящую — всегда.
  const pick = perms.length <= cap ? perms : Array.from({ length: cap }, (_, i) => perms[Math.floor((i * perms.length) / cap)]);
  const out: State[] = [s];
  const seen = new Set([real.join('')]);
  for (const p of pick) {
    if (seen.has(p.join(''))) continue;
    seen.add(p.join(''));
    const shelves = s.shelves.map((sh) => [...sh]);
    slots.forEach((h, k) => (shelves[h.shelf][h.index] = hide(p[k])));
    out.push({ ...s, shelves: shelves.map((sh) => sh.join('')) });
  }
  return out;
}

/** Ход безопасен: после него уровень выигрывается за rem − 1 ходов в каждой из раскладок. */
function safeEverywhere(worlds: State[], a: Action, rem: number, known: Map<string, number>, maxStates: number): boolean {
  return worlds.every((w) => {
    const r = apply(w, a);
    return !!r && (isWon(r.state) || (rem > 1 && winnableWithin(r.state, rem - 1, known, maxStates)));
  });
}

/**
 * Проверка «без угадывания». limit — лимит ходов (по умолчанию лимит уровня; без лимита — минимум + 5).
 * Ходы — только перекладывания (без магнита и бустеров): так проверка строже.
 */
export function boxFair(level: Level, opts: { limit?: number; known?: Map<string, number>; maxStates?: number } = {}): BoxReport {
  const known = opts.known ?? new Map<string, number>();
  const maxStates = opts.maxStates ?? 1_500_000;
  let s: State = { ...initialState(level), magnets: 0, keys: 0, spare: [] };
  const first = boxWorlds(s).length;
  if (!hasBoxes(level)) return { ok: true, steps: 0, worlds: 1 };
  let rem = opts.limit ?? level.moves ?? Infinity;
  if (rem === Infinity) {
    const r = solve(s, { magnet: false, maxStates });
    if (!r.solvable) return { ok: false, steps: 0, stuckAt: 1, worlds: first };
    rem = r.minMoves + 5;
  }
  for (let step = 0; rem > 0; step++) {
    if (isWon(s) || !hiddenSlots(s).length) return { ok: winnableWithin(s, rem, known, maxStates) || isWon(s), steps: step, worlds: first };
    const worlds = boxWorlds(s);
    // Сначала — ход настоящего кратчайшего решения (обычно он и безопасен), потом остальные.
    const best = solve(s, { magnet: false, maxMoves: rem, maxStates, known }).path[0];
    const moves = meaningfulMoves(s);
    if (best) moves.sort((a, b) => Number(same(b, best)) - Number(same(a, best)));
    const safe = moves.find((a) => safeEverywhere(worlds, a, rem, known, maxStates));
    if (!safe) return { ok: false, steps: step, stuckAt: step + 1, worlds: first };
    s = apply(s, safe)!.state;
    rem--;
    if (isWon(s)) return { ok: true, steps: step + 1, worlds: first };
  }
  return { ok: false, steps: 0, stuckAt: 0, worlds: first };
}

const same = (a: Action, b: Action) => a.kind === 'move' && b.kind === 'move' && a.from === b.from && a.to === b.to;
