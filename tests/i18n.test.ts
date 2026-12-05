import { afterEach, describe, expect, it } from 'vitest';
import { allKeys, format, pseudo, setLocale, systemLang, table, tk, type Lang } from '../src/i18n';
import { LEVELS } from '../src/levels/index';

describe('i18n: шаблоны, множественное число, числа', () => {
  afterEach(() => setLocale('ru'));

  it('множественное число по Intl.PluralRules для ru / uk / en', () => {
    setLocale('ru');
    expect(tk('moves_label', { n: 1 })).toBe('ход');
    expect(tk('moves_label', { n: 3 })).toBe('хода');
    expect(tk('moves_label', { n: 11 })).toBe('ходов');
    expect(tk('moves_label', { n: 21 })).toBe('ход');
    expect(tk('extra_moves', { n: 5 })).toBe('5 ходов');
    setLocale('en');
    expect(tk('moves_label', { n: 1 })).toBe('move');
    expect(tk('moves_label', { n: 2 })).toBe('moves');
    setLocale('uk');
    expect(tk('extra_moves', { n: 3 })).toBe('3 ходи');
  });

  it('точная форма =1 и подстановки', () => {
    setLocale('ru');
    expect(tk('hint_undo', { n: 1 })).toBe('Отмени последний ход');
    expect(tk('hint_undo', { n: 2 })).toBe('Отмени 2 хода');
    expect(tk('level_title', { n: 7 })).toBe('Уровень 7');
    setLocale('en');
    expect(tk('hint_undo', { n: 3 })).toBe('Undo 3 moves');
    expect(tk('almost_progress', { done: 1, total: 3 })).toBe('Collected 1 of 3');
  });

  it('числа — по языку, значки валют остаются', () => {
    setLocale('en');
    expect(format('{n} {coin}', { n: 12345 })).toBe('12,345 {coin}');
    expect(format('{n} {bolt}', { n: 7 })).toBe('7 {bolt}');
    setLocale('ru');
    expect(format('{n}', { n: 12345 }).replace(/\s/g, ' ')).toBe('12 345');
  });

  it('псевдо-язык: длиннее на 40%, акценты, скобки, значки не трогает', () => {
    const p = pseudo('Restore {coin}');
    expect(p.startsWith('[') && p.endsWith(']')).toBe(true);
    expect(p).toContain('{coin}');
    expect(p).toMatch(/Ŕéšţóŕé/);
    expect(p.length).toBeGreaterThanOrEqual(Math.floor('Restore '.length * 1.4));
  });

  it('язык системы: uk, ru (и be/kk), остальное — en', () => {
    expect(systemLang(['uk-UA'])).toBe('uk');
    expect(systemLang(['be-BY'])).toBe('ru');
    expect(systemLang(['de-DE', 'ru'])).toBe('ru');
    expect(systemLang(['pl-PL'])).toBe('en');
  });

  it('все ключи во всех языках, у каждого уровня есть название', () => {
    for (const lang of ['en', 'uk'] as Lang[]) expect(Object.keys(table(lang)).sort()).toEqual([...allKeys()].sort());
    for (const lang of ['ru', 'en', 'uk'] as Lang[]) for (const l of LEVELS) expect(table(lang)[`level.${l.id}`], `${lang}: level.${l.id}`).toBeTruthy();
  });
});
