import { describe, expect, it } from 'vitest';
import { apply, initialState, mergeOf, moveCount, magnetCount } from '../src/core/game';
import { parseLevel, validateLevel } from '../src/core/level';
import { fits, grease, isGrease, parsePiece, pieceName } from '../src/core/pieces';
import { solve } from '../src/core/solver';
import { remixLevel } from '../src/core/dailyLevel';

const lv = (shelves: string[][], order: Record<string, number>) => parseLevel(99, { name: 't', shelves, order, moves: null, magnet: true });

describe('смазка (этап 10.1)', () => {
  it('кодирование: o1/o2, без цвета и колеса', () => {
    expect(isGrease(parsePiece('o1'))).toBe(true);
    expect(pieceName(grease(2))).toBe('o2');
    expect(() => parsePiece('o3')).toThrow();
    expect(isGrease(parsePiece('p1'))).toBe(false);
  });

  it('куда можно положить: смазку — на деталь её уровня, на смазку — такую же, как под ней', () => {
    const [r1, b1, r2, o1] = ['r1', 'b1', 'r2', 'o1'].map(parsePiece);
    expect(fits(r1, o1)).toBe(true);
    expect(fits(o1, b1)).toBe(true);
    expect(fits(r1 + o1, r1)).toBe(true);
    expect(fits(r1 + o1, b1)).toBe(false);
    expect(fits(r2 + o1, b1)).toBe(true);
    expect(fits(r2, o1)).toBe(false);
    expect(fits(o1, o1)).toBe(false);
  });

  it('слияние: одна смазка заменяет деталь, две — нет', () => {
    const p = (s: string) => s.split(' ').map(parsePiece).join('');
    expect(mergeOf(p('r1 r1 o1 r1'))?.result).toBe(parsePiece('r2'));
    expect(mergeOf(p('r1 r1 o1 r1'))?.grease).toBe(true);
    expect(mergeOf(p('r1 o1 r1 o1'))).toBeNull();
    expect(mergeOf(p('r2 r2 o1 r2'))).toBeNull();
    expect(mergeOf(p('b1 r1 o1 r1'))).toBeNull();
  });

  it('ход: смазка летит в заказ через слияние, магнит её не тянет', () => {
    const level = lv([['r1', 'r1', 'r1'], ['o1'], ['b1', 'b1'], ['b1', 'b1'], []], { r2: 1 });
    expect(validateLevel(level)).toEqual([]);
    const s = initialState(level);
    expect(moveCount(s, 1, 0)).toBe(1);
    const r = apply(s, { kind: 'move', from: 1, to: 0 })!;
    expect(r.fx.merge?.grease).toBe(true);
    expect(r.fx.delivered).not.toBeNull();
    expect(magnetCount(initialState(lv([['o1'], ['r1', 'r1', 'r1'], []], { r2: 1 })), 0)).toBe(0);
  });

  it('баланс: смазка считается деталью нужного цвета; лишняя — ошибка', () => {
    expect(validateLevel(lv([['r1', 'r1'], ['r1', 'o1'], []], { r2: 1 }))).toEqual([]);
    expect(validateLevel(lv([['r1', 'r1'], ['r1', 'r1', 'o1'], []], { r2: 1 })).length).toBeGreaterThan(0);
  });

  it('решатель понимает смазку', () => {
    const level = lv([['r1', 'b1', 'r1'], ['b1', 'o1', 'b1'], ['r1'], ['r1'], []], { r2: 1, b2: 1 });
    expect(validateLevel(level)).toEqual([]);
    expect(solve(initialState(level), { magnet: false }).solvable).toBe(true);
  });

  it('заказ дня не перекрашивает смазку', () => {
    const level = lv([['r1', 'r1'], ['r1', 'o1'], []], { r2: 1 });
    const m = remixLevel(level, 3);
    expect(m.shelves.flat().filter(isGrease).length).toBe(1);
    expect(validateLevel(m)).toEqual([]);
  });
});
