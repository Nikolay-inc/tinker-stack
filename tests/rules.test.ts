import { describe, expect, it } from 'vitest';
import { apply, isWon } from '../src/core/game';
import { demoAction, demoState, openedRules, RULE_CARDS, RULE_LEVEL, RULE_ORDER } from '../src/rules';
import { table } from '../src/i18n';

describe('карточки правил', () => {
  it('демонстрация каждой карточки — настоящие ходы, в конце заказ собран', () => {
    for (const id of RULE_ORDER) {
      if (id === 'rust') continue; // ржавчина — этап 5.4
      for (const ph of RULE_CARDS[id].phases) {
        let s = demoState(ph);
        for (const step of ph.steps) {
          const r = apply(s, demoAction(step));
          if ('fail' in step) expect(r, `${id}: ход должен не получиться`).toBeNull();
          else {
            expect(r, `${id}: ход не прошёл`).not.toBeNull();
            s = r!.state;
          }
        }
        expect(isWon(s), id).toBe(true);
      }
    }
  });

  it('тексты есть на всех языках; «Как играть» — только дошедшие механики', () => {
    for (const lang of ['ru', 'en', 'uk'] as const) for (const id of RULE_ORDER) expect(table(lang)[`rule_${id}_text`], `${lang} ${id}`).toBeTruthy();
    expect(openedRules(1)).toEqual(['merge']);
    expect(openedRules(6)).toEqual(['merge', 'chain', 'magnet']);
    expect(RULE_LEVEL.magnet).toBe(6);
  });
});
