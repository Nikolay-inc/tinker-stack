import { describe, expect, it } from 'vitest';
import { apply, initialState, isMeaningful, landed, magnetCount, moveCount } from '../src/core/game';
import { parseLevel, validateLevel, type LevelJson } from '../src/core/level';
import { paintAs, parsePiece } from '../src/core/pieces';
import { solve, stateKey } from '../src/core/solver';
import { remixLevel } from '../src/core/dailyLevel';
import { COLORS } from '../src/core/types';

const lv = (shelves: string[][], order: Record<string, number>, paint: string[], extra: Partial<LevelJson> = {}) =>
  parseLevel(99, { name: 't', shelves, order, moves: null, magnet: true, paint, ...extra });
const P = parsePiece;
const R = COLORS.indexOf('r');

describe('покрасочная камера (этап 10.2)', () => {
  it('перекраска: уровень тот же, смазка и помехи не красятся', () => {
    expect(paintAs(P('b1'), R)).toBe(P('r1'));
    expect(paintAs(P('g2'), R)).toBe(P('r2'));
    expect(paintAs(P('o1'), R)).toBe(P('o1'));
    expect(paintAs(P('b1!'), R)).toBe(P('b1!'));
    expect(paintAs(P('b1'), -1)).toBe(P('b1'));
  });

  it('пустая камера перекрашивает группу; в занятую кладут только детали её цвета', () => {
    const level = lv([['r1', 'r1', 'r1'], ['g1', 'b1'], ['b1', 'b1'], ['g1', 'g1', 'g1'], []], { r2: 1 }, ['', '', '', '', 'r']);
    expect(validateLevel(level)).toEqual([]);
    const s = initialState(level);
    expect(landed(s, 4, P('b1'))).toBe(P('r1'));
    const r = apply(s, { kind: 'move', from: 1, to: 4 })!;
    expect(r.fx.painted).toEqual({ shelf: 4, indices: [0], from: P('b1'), to: P('r1') });
    expect(r.state.shelves[4]).toBe(P('r1'));
    // Камера занята красной гайкой: зелёную туда нельзя (не перекрасится), красные — можно, и четвёрка сливается.
    expect(moveCount(r.state, 1, 4)).toBe(0);
    expect(landed(r.state, 4, P('g1'))).toBe(P('g1'));
    const m = apply(r.state, { kind: 'move', from: 0, to: 4 })!;
    expect(m.fx.painted).toBeFalsy();
    expect(m.fx.merge?.result).toBe(P('r2'));
    expect(m.state.need).toEqual([0]);
  });

  it('перенос однородной полки на пустую камеру — осмысленный ход (меняет цвет)', () => {
    const level = lv([['b1', 'b1'], ['r1', 'r1'], ['g1', 'g1', 'g1', 'g1'].slice(0, 3), [], []], { r2: 1 }, ['', '', '', 'r', '']);
    const s = initialState(level);
    expect(isMeaningful(s, 0, 3)).toBe(true);
    expect(isMeaningful(s, 0, 4)).toBe(false);
  });

  it('магнит тянет только такие же детали — на камеру с её цветом', () => {
    const level = lv([['r1'], ['b1', 'r1'], ['r1'], ['b1', 'b1', 'b1'], []], { r2: 1 }, ['r', '', '', '', '']);
    const s = initialState(level);
    expect(magnetCount(s, 0)).toBe(2);
  });

  it('проверка уровня: на камере только её цвет, баланс добирается покраской', () => {
    const bad = lv([['b1'], ['r1', 'r1'], ['b1', 'b1', 'b1'], []], { r2: 1 }, ['r', '', '', '']);
    expect(validateLevel(bad).some((e) => e.includes('камере детали не её цвета'))).toBe(true);
    // Красных гаек 3 — четвёртую даст синяя через камеру.
    const ok = lv([['r1', 'r1', 'r1'], ['b1', 'b1', 'b1', 'b1'].slice(0, 3), ['b1', 'b1'], [], []], { r2: 1 }, ['', '', '', 'r', '']);
    expect(validateLevel(ok)).toEqual([]);
    // Без камеры тот же набор не сходится.
    expect(validateLevel({ ...ok, paint: undefined }).length).toBeGreaterThan(0);
    // Синих не хватает — камеры синего нет.
    const short = lv([['r1', 'r1', 'r1', 'r1'].slice(0, 3), ['b1'], [], []], { r2: 1, b2: 1 }, ['', '', 'r', '']);
    expect(validateLevel(short).some((e) => e.includes('цвет b'))).toBe(true);
  });

  it('решатель красит и различает камеру в ключе', () => {
    const level = lv([['r1', 'r1', 'r1'], ['g1', 'b1'], ['b1', 'g1'], ['g1', 'g1'], [], []], { r2: 1 }, ['', '', '', '', 'r', '']);
    expect(validateLevel(level)).toEqual([]);
    const r = solve(initialState(level), { magnet: false });
    expect(r.solvable).toBe(true);
    let s = initialState(level);
    let painted = false;
    for (const a of r.path) {
      const x = apply(s, a)!;
      if (x.fx.painted) painted = true;
      s = x.state;
    }
    expect(painted).toBe(true);
    const a = initialState(level);
    const b = { ...a, paint: a.paint.map((c, i) => (i === 4 ? -1 : i === 5 ? R : c)) };
    expect(stateKey(a)).toBe(stateKey(b)); // пустые полки: камера на любой из двух — одно и то же
    const c = { ...a, shelves: a.shelves.map((sh, i) => (i === 4 ? P('g1') : i === 3 ? P('g1') : sh)) };
    const d = { ...c, paint: a.paint.map((x, i) => (i === 4 ? -1 : i === 5 ? R : x)) };
    expect(stateKey(c)).not.toBe(stateKey(d));
  });

  it('заказ дня: камера едет со своей полкой и перекрашивается той же таблицей', () => {
    const level = lv([['r1', 'r1', 'r1'], ['b1', 'b1', 'b1'], ['b1', 'b1'], [], []], { r2: 1 }, ['', '', '', 'r', '']);
    const m = remixLevel(level, 7);
    const s = solve(initialState(m), { magnet: false });
    const s0 = solve(initialState(level), { magnet: false });
    expect(s.minMoves).toBe(s0.minMoves);
    const booth = m.paint!.findIndex((c) => c >= 0);
    expect(m.shelves[booth]).toEqual([]);
    expect(COLORS[m.paint![booth]]).toBe(m.order[0].piece === P('r2') ? 'r' : COLORS[Math.floor((m.order[0].piece.charCodeAt(0) - 97) / 3)]);
  });
});
