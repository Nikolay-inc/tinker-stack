import { describe, expect, it } from 'vitest';
import {
  apply,
  initialState,
  isDeadEnd,
  isMeaningful,
  isWon,
  magnetCount,
  moveCount,
  outOfMoves,
  starsFor,
  starThresholds,
  topGroup,
} from '../src/core/game';
import { parseLevel, type LevelJson } from '../src/core/level';
import { parsePiece } from '../src/core/pieces';

const lv = (json: Partial<LevelJson> & Pick<LevelJson, 'shelves' | 'order'>) =>
  parseLevel(1, { name: 't', moves: null, magnet: true, ...json });
const P = (s: string) => s.split(' ').map(parsePiece).join('');

describe('правила перекладывания', () => {
  it('верхняя группа одинаковых деталей', () => {
    expect(topGroup(P('b1 r1 r1'))).toEqual({ piece: parsePiece('r1'), count: 2 });
    expect(topGroup('')).toBeNull();
  });

  it('кладём на пустую полку или на такую же деталь, сколько влезет', () => {
    const s = initialState(lv({ shelves: [['r1', 'r1', 'r1'], ['b1', 'b1', 'r1'], ['b1'], []], order: { r2: 1 } }));
    expect(moveCount(s, 0, 3)).toBe(3); // на пустую — вся группа
    expect(moveCount(s, 0, 1)).toBe(1); // на такую же — сколько есть места
    expect(moveCount(s, 0, 2)).toBe(0); // сверху другая деталь
    expect(moveCount(s, 3, 0)).toBe(0); // с пустой полки брать нечего
    const r = apply(s, { kind: 'move', from: 0, to: 1 })!;
    expect(r.state.shelves[0]).toBe(P('r1 r1'));
    expect(r.state.shelves[1]).toBe(P('b1 b1 r1 r1'));
    expect(r.state.moves).toBe(1);
    expect(r.fx.moved).toHaveLength(1);
  });

  it('перенос однородной полки целиком на пустую — не осмысленный ход', () => {
    const s = initialState(lv({ shelves: [['r1', 'r1'], ['b1', 'r1'], []], order: { r2: 1 } }));
    expect(isMeaningful(s, 0, 2)).toBe(false);
    expect(isMeaningful(s, 1, 2)).toBe(true);
  });

  it('4 одинаковые детали сливаются в следующий уровень', () => {
    const s = initialState(lv({ shelves: [['r1', 'r1', 'r1'], ['b1', 'r1'], ['b1', 'b1', 'b1']], order: { y2: 1 } }));
    const r = apply(s, { kind: 'move', from: 1, to: 0 })!;
    expect(r.fx.merge).toEqual({ shelf: 0, piece: parsePiece('r1'), result: parsePiece('r2') });
    expect(r.state.shelves[0]).toBe(P('r2'));
    expect(r.fx.delivered).toBeNull();
  });

  it('деталь из заказа после слияния улетает в заказ', () => {
    const s = initialState(lv({ shelves: [['r1', 'r1', 'r1'], ['b1', 'r1'], []], order: { r2: 1 } }));
    const r = apply(s, { kind: 'move', from: 1, to: 0 })!;
    expect(r.fx.delivered).toEqual({ shelf: 0, piece: parsePiece('r2'), orderIndex: 0 });
    expect(r.state.shelves[0]).toBe('');
    expect(r.state.need).toEqual([0]);
    expect(isWon(r.state)).toBe(true);
  });

  it('цепочка: 4 квадрата → звезда', () => {
    const s = initialState(lv({ shelves: [['r2', 'r2', 'r2'], ['r2'], []], order: { r3: 1 } }));
    const r = apply(s, { kind: 'move', from: 1, to: 0 })!;
    expect(r.fx.merge?.result).toBe(parsePiece('r3'));
    expect(isWon(r.state)).toBe(true);
  });

  it('звёзды не сливаются', () => {
    const s = initialState(lv({ shelves: [['y3', 'y3', 'y3'], ['y3'], []], order: { r2: 1 } }));
    const r = apply(s, { kind: 'move', from: 1, to: 0 })!;
    expect(r.fx.merge).toBeNull();
    expect(r.state.shelves[0]).toBe(P('y3 y3 y3 y3'));
  });
});

describe('магнит', () => {
  const base = () =>
    initialState(lv({ shelves: [['r1'], ['b1', 'r1'], ['b1', 'r1', 'r1'], ['g1', 'r1'], ['b1', 'b1']], order: { r2: 1 } }));

  it('притягивает до 3 деталей того же вида с верхушек и не тратит ход', () => {
    const s = base();
    expect(magnetCount(s, 0)).toBe(3);
    const r = apply(s, { kind: 'magnet', shelf: 0 })!;
    expect(r.state.moves).toBe(0);
    expect(r.state.magnetUsed).toBe(true);
    expect(r.fx.moved).toHaveLength(3);
    expect(r.fx.delivered?.orderIndex).toBe(0); // 1 + 3 = 4 круга → квадрат → в заказ
    expect(isWon(r.state)).toBe(true);
  });

  it('ограничен местом на полке', () => {
    const s = base();
    expect(magnetCount(s, 2)).toBe(1); // на полке 3 детали — место под одну
    const r = apply(s, { kind: 'magnet', shelf: 2 })!;
    expect(r.state.shelves[2]).toBe(P('b1 r1 r1 r1'));
    expect(r.state.shelves[0]).toBe(''); // взял с первой подходящей полки
  });

  it('нельзя на пустую полку, второй раз — нельзя', () => {
    const s = initialState(lv({ shelves: [['r1'], ['r1'], []], order: { r2: 1 } }));
    expect(magnetCount(s, 2)).toBe(0);
    const r = apply(s, { kind: 'magnet', shelf: 0 })!;
    expect(magnetCount(r.state, 0)).toBe(0);
    expect(apply(r.state, { kind: 'magnet', shelf: 0 })).toBeNull();
  });

  it('недоступен на уровнях без магнита', () => {
    const s = initialState(lv({ shelves: [['r1'], ['r1'], []], order: { r2: 1 }, magnet: false }));
    expect(magnetCount(s, 0)).toBe(0);
  });
});

describe('поражение и звёзды', () => {
  it('тупик: нет осмысленных ходов и магнита', () => {
    const level = lv({ shelves: [['r1', 'b1', 'r1', 'b1'], ['b1', 'r1', 'b1', 'r1'], ['y1', 'y1', 'y1', 'b1']], order: { r2: 1 }, magnet: false });
    expect(isDeadEnd(initialState(level))).toBe(true);
    const withShelf = initialState(level, { extraShelves: 1 });
    expect(withShelf.shelves).toHaveLength(4);
    expect(isDeadEnd(withShelf)).toBe(false);
  });

  it('ходы кончились только при лимите', () => {
    const s = { ...initialState(lv({ shelves: [['r1'], ['r1'], []], order: { r2: 1 } })), moves: 10 };
    expect(outOfMoves(s, 10)).toBe(true);
    expect(outOfMoves(s, 11)).toBe(false);
    expect(outOfMoves(s, null)).toBe(false);
  });

  it('пороги: 3 — от запаса − 1, 2 — от половины', () => {
    expect(starThresholds(6)).toEqual({ two: 3, three: 5 });
    expect(starThresholds(4)).toEqual({ two: 2, three: 3 });
  });

  it('звёзды с лимитом — по оставшимся ходам', () => {
    const level = parseLevel(5, { name: 't', shelves: [['r1'], []], order: { r2: 1 }, moves: 13, stars: { two: 3, three: 5 } });
    expect(starsFor(level, { moves: 7, limit: 13, undos: 9 })).toBe(3);
    expect(starsFor(level, { moves: 8, limit: 13, undos: 0 })).toBe(3);
    expect(starsFor(level, { moves: 9, limit: 13, undos: 0 })).toBe(2);
    expect(starsFor(level, { moves: 11, limit: 13, undos: 0 })).toBe(1);
    expect(starsFor(level, { moves: 15, limit: 13, undos: 0 })).toBe(1); // после «+5 ходов»
  });

  it('звёзды без лимита — по отменам', () => {
    const level = lv({ shelves: [['r1'], []], order: { r2: 1 } });
    expect(starsFor(level, { moves: 30, limit: null, undos: 0 })).toBe(3);
    expect(starsFor(level, { moves: 30, limit: null, undos: 2 })).toBe(2);
    expect(starsFor(level, { moves: 30, limit: null, undos: 3 })).toBe(1);
  });
});
