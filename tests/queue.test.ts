import { describe, expect, it } from 'vitest';
import { apply, hasQueue, initialState, isWon, orderProgress } from '../src/core/game';
import { parseLevel, validateLevel, type LevelJson } from '../src/core/level';
import { parsePiece } from '../src/core/pieces';
import { solve, stateKey } from '../src/core/solver';
import { noveltyOf } from '../src/teach';
import { slotOf } from '../src/levels/curve';
import { formsRange, lockRange, mixMisfit } from '../src/levels/pickRules';
import { levelByNum } from '../src/levels';

const lv = (json: Partial<LevelJson> & Pick<LevelJson, 'shelves' | 'order'>) => parseLevel(1, { name: 't', moves: null, magnet: false, ...json });

// Первый бланк — синяя шестерёнка, второй — красная.
const SH = [['r1', 'r1', 'r1'], ['r1', 'b1'], ['b1', 'b1', 'b1'], []];
const Q = lv({ shelves: SH, order: { b2: 1 }, queue: [{ r2: 1 }] });

describe('очередь заказов: данные', () => {
  it('очередь читается из JSON, уровень проходит проверку', () => {
    expect(Q.queue).toEqual([[{ piece: parsePiece('r2'), count: 1 }]]);
    expect(validateLevel(Q)).toEqual([]);
    expect(lv({ shelves: SH, order: { b2: 1, r2: 1 } }).queue).toBeUndefined();
  });

  it('количества считаются по всем бланкам; повтор позиции и деталь из заказа на старте — ошибки', () => {
    expect(validateLevel(lv({ shelves: SH, order: { b2: 1 } })).some((e) => e.includes('цвет r'))).toBe(false);
    expect(validateLevel(lv({ shelves: SH, order: { b2: 1 }, queue: [{ b2: 1 }] })).some((e) => e.includes('повторяются'))).toBe(true);
    const withStart = lv({ shelves: [['r2', 'b1', 'b1'], ['b1', 'b1'], []], order: { b2: 1 }, queue: [{ r2: 1 }] });
    expect(validateLevel(withStart).some((e) => e.includes('деталь из заказа'))).toBe(true);
    expect(validateLevel(lv({ shelves: SH, order: { b2: 1 }, queue: [{ r2: 1 }, {}] })).some((e) => e.includes('пустой бланк'))).toBe(true);
  });

  it('новинка «queue» — на первом уровне с очередью', () => {
    const plain = lv({ shelves: SH, order: { b2: 1, r2: 1 } });
    expect(noveltyOf(Q, [plain])).toContain('queue');
    expect(noveltyOf(Q, [plain, Q])).not.toContain('queue');
  });
});

describe('очередь заказов: правила', () => {
  it('сначала текущий бланк, потом открывается следующий', () => {
    const s0 = initialState(Q);
    expect(hasQueue(s0)).toBe(true);
    expect(s0.orderPieces).toEqual([parsePiece('b2')]);
    const r1 = apply(s0, { kind: 'move', from: 1, to: 2 })!;
    expect(r1.fx.delivered?.orderIndex).toBe(0);
    expect(r1.fx.form).toEqual({ index: 1, pulled: [] });
    expect(r1.state.form).toBe(1);
    expect(r1.state.orderPieces).toEqual([parsePiece('r2')]);
    expect(isWon(r1.state)).toBe(false);
    expect(orderProgress(Q, r1.state)).toEqual({ done: 1, total: 2 });
    const r2 = apply(r1.state, { kind: 'move', from: 1, to: 0 })!;
    expect(r2.fx.delivered).not.toBeNull();
    expect(isWon(r2.state)).toBe(true);
  });

  it('деталь для следующего бланка ждёт на полке и улетает, когда он открылся', () => {
    let s = initialState(Q);
    s = apply(s, { kind: 'move', from: 1, to: 3 })!.state; // синюю гайку — на пустую полку
    const r = apply(s, { kind: 'move', from: 1, to: 0 })!; // красная шестерёнка собрана раньше времени
    expect(r.fx.merge?.result).toBe(parsePiece('r2'));
    expect(r.fx.delivered).toBeNull();
    expect(r.state.shelves[0]).toBe(parsePiece('r2'));
    const w = apply(r.state, { kind: 'move', from: 3, to: 2 })!; // синяя шестерёнка — первый бланк собран
    expect(w.fx.form).toEqual({ index: 1, pulled: [{ shelf: 0, index: 0, piece: parsePiece('r2'), orderIndex: 0 }] });
    expect(w.state.shelves[0]).toBe('');
    expect(isWon(w.state)).toBe(true);
  });
});

describe('очередь заказов: решатель', () => {
  it('решает уровень с очередью', () => {
    const r = solve(initialState(Q), { magnet: false });
    expect(r.solvable).toBe(true);
    expect(r.minMoves).toBe(2);
  });

  it('один и тот же набор деталей на разных бланках — разные положения', () => {
    const s = initialState(Q);
    expect(stateKey({ ...s, form: 1 })).not.toBe(stateKey(s));
  });
});

describe('очередь заказов: план и подбор', () => {
  it('бланков: знакомство и лёгкие — 2, сложный и испытание — 3', () => {
    expect(formsRange(slotOf(51)!)).toEqual([2, 2]);
    expect(formsRange(slotOf(55)!)).toEqual([2, 3]);
    expect(formsRange(slotOf(59)!)).toEqual([3, 3]);
    expect(formsRange(slotOf(60)!)).toEqual([3, 3]);
    expect(formsRange(slotOf(50)!)).toEqual([1, 1]);
  });

  it('смешивание в конце мира: испытание — все механики «Свалки», остальные — хотя бы одна', () => {
    expect(mixMisfit(slotOf(57)!, ['magnet', 'queue'])).toBeNull();
    expect(mixMisfit(slotOf(58)!, ['magnet', 'queue'])).not.toBeNull();
    expect(mixMisfit(slotOf(58)!, ['magnet', 'queue', 'box'])).toBeNull();
    expect(mixMisfit(slotOf(60)!, ['magnet', 'queue', 'box'])).not.toBeNull();
    expect(mixMisfit(slotOf(60)!, ['magnet', 'queue', 'box', 'lock'])).toBeNull();
    // Замок в смешивании — на 1 колесо.
    expect(lockRange(slotOf(60)!)).toEqual([1, 1]);
  });

  it('уровни 51–60 — с очередью, 59 и 60 — по три бланка', () => {
    for (let n = 51; n <= 60; n++) {
      const level = levelByNum(n);
      expect(level, `уровень ${n}`).toBeTruthy();
      expect(level!.queue?.length, `уровень ${n}`).toBeGreaterThan(0);
    }
    expect(levelByNum(59)!.queue!.length + 1).toBe(3);
    expect(levelByNum(60)!.queue!.length + 1).toBe(3);
  });
});
