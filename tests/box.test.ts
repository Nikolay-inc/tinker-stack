import { describe, expect, it } from 'vitest';
import { boxFair, boxWorlds, hasBoxes } from '../src/core/box';
import { apply, initialState, keyTargets } from '../src/core/game';
import { parseLevel, validateLevel, type LevelJson } from '../src/core/level';
import { colorOf, isHidden, parsePiece, pieceName, rankOf, reveal } from '../src/core/pieces';
import { solve } from '../src/core/solver';
import { RULE_CARDS } from '../src/rules';

const lv = (json: Partial<LevelJson> & Pick<LevelJson, 'shelves' | 'order'>) => parseLevel(1, { name: 't', moves: null, magnet: false, ...json });

describe('ящик с сюрпризом: кодирование', () => {
  it('«r1?» — скрытая деталь, цвет и уровень те же, запись обратимая', () => {
    const p = parsePiece('b2?');
    expect(isHidden(p)).toBe(true);
    expect(colorOf(p)).toBe('b');
    expect(rankOf(p)).toBe(2);
    expect(pieceName(p)).toBe('b2?');
    expect(reveal(p)).toBe(parsePiece('b2'));
    expect(isHidden(parsePiece('b2!'))).toBe(false);
  });

  it('верхняя деталь полки не может быть в ящике', () => {
    expect(validateLevel(lv({ shelves: [['r1', 'b1?'], ['r1', 'r1', 'r1'], ['b1', 'b1', 'b1'], []], order: { r2: 1, b2: 1 } })).some((e) => e.includes('ящике'))).toBe(true);
  });
});

describe('ящик с сюрпризом: правила', () => {
  const L = lv({ shelves: [['b1?', 'b1?', 'r1'], ['r1', 'r1', 'r1'], ['b1', 'b1'], []], order: { r2: 1, b2: 1 } });

  it('верхний ящик открывается, когда над ним освободилось место; нижний — ещё нет', () => {
    const r = apply(initialState(L), { kind: 'move', from: 0, to: 1 })!;
    expect(r.fx.opened).toEqual([{ shelf: 0, index: 1 }]);
    expect(isHidden(r.state.shelves[0][0])).toBe(true);
    expect(isHidden(r.state.shelves[0][1])).toBe(false);
  });

  it('скрытая деталь не сливается, пока ящик закрыт', () => {
    // На полке ящик (там синяя гайка) и три синие сверху: слияния нет — ящик закрыт.
    const M = lv({ shelves: [['b1?', 'b1', 'b1'], ['r1', 'b1'], ['r1', 'r1', 'r1'], []], order: { b2: 1, r2: 1 } });
    const r = apply(initialState(M), { kind: 'move', from: 1, to: 0 })!;
    expect(r.fx.merge).toBeNull();
    expect(r.state.shelves[0].length).toBe(4);
  });

  it('ключ снимает крышку верхнего ящика полки', () => {
    const s = initialState(L, { boosters: { keys: 1 } });
    expect(keyTargets(s)).toEqual([0]);
    const r = apply(s, { kind: 'key', shelf: 0 })!;
    expect(r.fx.unrust).toEqual({ shelf: 0, index: 1, kind: 'box' });
    expect(isHidden(r.state.shelves[0][1])).toBe(false);
    expect(r.state.keys).toBe(0);
  });

  it('решатель знает про ящики', () => {
    const r = solve(initialState(L), { magnet: false });
    expect(r.solvable).toBe(true);
  });

  it('карточка правил: настоящие ходы, ящик открывается, заказ собран', () => {
    const ph = RULE_CARDS.box.phases[0];
    let s = initialState(lv({ shelves: ph.shelves, order: ph.order }));
    let opened = 0;
    for (const st of ph.steps) {
      if (!('move' in st)) continue;
      const r = apply(s, { kind: 'move', from: st.move[0], to: st.move[1] })!;
      opened += r.fx.opened?.length ?? 0;
      s = r.state;
    }
    expect(opened).toBe(1);
    expect(s.need.every((n) => n === 0)).toBe(true);
  });
});

describe('ящик с сюрпризом: без угадывания (boxFair)', () => {
  // В ящиках на полках 0 и 1 — красная и синяя гайки, какая где — не видно. Нужна красная шестерёнка:
  // открыть ящик (1 ход) и положить к красной три красные (1 ход). С лимитом 2 надо угадать полку, с лимитом 3 — нет.
  const L = lv({
    shelves: [['r1?', 'y1'], ['b1?', 'g1'], ['r1', 'r1', 'r1'], ['b1', 'b1', 'b1'], ['y1', 'y1', 'y1'], ['g1', 'g1', 'g1'], []],
    order: { r2: 1 },
  });

  it('раскладки: настоящая и перестановки того же набора', () => {
    expect(hasBoxes(L)).toBe(true);
    expect(boxWorlds(initialState(L)).length).toBe(2);
  });

  it('с лимитом 2 — нужно угадывать, с лимитом 3 — нет', () => {
    expect(solve(initialState(L), { magnet: false }).minMoves).toBe(2);
    expect(boxFair(L, { limit: 2 }).ok).toBe(false);
    expect(boxFair(L, { limit: 3 }).ok).toBe(true);
  });
});
