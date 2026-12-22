// npm run i18n-check — переводы под любой язык (статическая часть проверки Glowtrail):
//  1) все ключи есть во всех языках (ru, en, uk), лишних нет, подстановки {…} совпадают;
//  2) каждый ключ используется в коде (литералом или семейством `prefix.${id}`), нет неиспользуемых;
//  3) у данных есть тексты (названия уровней level.N и миров world.<id>);
//  4) в коде нет русского текста — новые тексты только через ключи (кроме отчётов для разработчика).
// Вёрстку на псевдо-языке смотреть руками: ?lang=qps (английский +40 %, акценты, [скобки]).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ru from '../src/i18n/ru.json';
import en from '../src/i18n/en.json';
import uk from '../src/i18n/uk.json';
import { LEVELS, WORLDS } from '../src/levels/index';

const errors: string[] = [];
const TABLES: Record<string, Record<string, string>> = { ru, en, uk };

/** Имена подстановок шаблона (с вложенными формами plural). */
function vars(s: string): string[] {
  const out: string[] = [];
  const match = (i: number) => {
    let d = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === '{') d++;
      else if (s[j] === '}' && --d === 0) return j;
    }
    return -1;
  };
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '{') continue;
    const end = match(i);
    if (end < 0) {
      out.push('<unbalanced>');
      break;
    }
    const body = s.slice(i + 1, end);
    const pl = /^\s*(\w+)\s*,\s*plural\s*,(.*)$/s.exec(body);
    if (pl) {
      out.push(pl[1]);
      const re = /(=?\w+)\s*\{/g;
      let m: RegExpExecArray | null;
      const forms = pl[2];
      while ((m = re.exec(forms))) {
        const open = m.index + m[0].length - 1;
        let d = 0;
        let close = -1;
        for (let j = open; j < forms.length; j++) {
          if (forms[j] === '{') d++;
          else if (forms[j] === '}' && --d === 0) {
            close = j;
            break;
          }
        }
        if (close < 0) break;
        out.push(...vars(forms.slice(open + 1, close)));
        re.lastIndex = close + 1;
      }
    } else if (/^\s*\w+\s*$/.test(body)) out.push(body.trim());
    i = end;
  }
  return [...new Set(out)].sort();
}

const keys = Object.keys(ru);
for (const [lang, tbl] of Object.entries(TABLES)) {
  if (lang === 'ru') continue;
  for (const k of keys) if (!(k in tbl)) errors.push(`${lang}: нет ключа ${k}`);
  for (const k of Object.keys(tbl)) if (!(k in ru)) errors.push(`${lang}: лишний ключ ${k}`);
  for (const k of keys) {
    if (!(k in tbl)) continue;
    const a = vars(ru[k as keyof typeof ru]).join(',');
    const b = vars(tbl[k]).join(',');
    if (a !== b) errors.push(`${lang}: ${k} — подстановки {${b}} вместо {${a}}`);
  }
  for (const [k, v] of Object.entries(tbl)) if (!v.trim()) errors.push(`${lang}: пустая строка ${k}`);
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.ts$/.test(f) ? [p] : [];
  });
}
const files = walk('src');
const code = files.map((f) => readFileSync(f, 'utf8')).join('\n');
const prefixes = [...code.matchAll(/`([a-z_.]+)\$\{/g)].map((m) => m[1]);
for (const k of keys) {
  const literal = code.includes(`'${k}'`) || code.includes(`"${k}"`) || code.includes(`\`${k}\``);
  if (!literal && !prefixes.some((p) => k.startsWith(p))) errors.push(`ключ не используется: ${k}`);
}

const need = [...LEVELS.map((l) => `level.${l.id}`), ...WORLDS.map((w) => `world.${w.id}`)];
for (const k of need) if (!(k in ru)) errors.push(`нет текста для данных: ${k}`);

// Русский текст в коде. Исключения — текст для разработчика: отчёт плейтеста (storage), проверки
// уровней (core/level, core/pieces, levels/worlds), подбор шрифта по образцу (main).
const ALLOW = /src\/(storage|core\/level|core\/pieces|levels\/worlds|levels\/curve|levels\/pickRules|core\/ease|core\/economyModel|editor\/editor|ui\/fxJobs|teach|main)\.ts$/;
for (const f of files) {
  if (ALLOW.test(f)) continue;
  readFileSync(f, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      const noComment = line.replace(/\/\/.*$/, '').replace(/\/\*.*$/, '').replace(/^\s*\*.*$/, '');
      if (/['"`][^'"`]*[А-Яа-яЁё]/.test(noComment)) errors.push(`русский текст в коде: ${f}:${i + 1}: ${line.trim().slice(0, 80)}`);
    });
}

console.log(`Ключей: ${keys.length} × ${Object.keys(TABLES).length} языка.`);
if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\nОшибок: ${errors.length}`);
  process.exit(1);
}
console.log('Переводы в порядке ✓');
