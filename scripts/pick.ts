// npm run pick — подбирает уровни мира из кандидатов генератора (generated/*.json) под план (src/levels/curve.ts):
// полки, цвета, позиции заказа, запас ходов, механики, новинка уровня знакомства, безопасное начало, цель по минимуму
// ходов, плавный рост сложности. Пишет src/levels/<мир>/NN.json (название-заготовка из плана) и сразу считает
// облегчение (как npm run ease). Обучающие уровни 1–10 и места, чьи механики ещё не реализованы, пропускает.
//
//   npm run pick                     — «Гараж»: подобрать места без JSON
//   npm run pick -- --world scrapyard — «Свалка» (31–60), --world factory — «Завод» (61–90)
//   npm run pick -- --dry            — только показать, что выбрано бы
//   npm run pick -- --only 14,20     — только эти места (существующие файлы перезаписываются)
//
// После записи: добавить названия level.<номер> в src/i18n/*.json, затем npm run verify и npm run i18n-check.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fmtPaths } from '../src/core/difficulty';
import { easeSteps, minMovesOf } from '../src/core/ease';
import { layoutKey, orderText, type Candidate } from '../src/core/generator';
import { formatLevelJson, parseLevel, type LevelJson } from '../src/core/level';
import { pieceName } from '../src/core/pieces';
import { CURVE } from '../src/levels/curve';
import { misfit, missingMechanics, score } from '../src/levels/pickRules';
import { WORLDS } from '../src/levels/worlds';

const dry = process.argv.includes('--dry');
const argOf = (name: string) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : undefined);
const only = argOf('only') ? new Set(argOf('only')!.split(',').map(Number)) : null;
const world = WORLDS.find((w) => w.id === (argOf('world') ?? 'garage'));
if (!world) throw new Error(`Нет мира «${argOf('world')}» (есть: ${WORLDS.map((w) => w.id).join(', ')})`);

if (!existsSync('generated')) throw new Error('Нет папки generated/ — сначала npm run gen');
const pool: Candidate[] = [];
const seen = new Set<string>();
const files = readdirSync('generated').filter((f) => f.endsWith('.json'));
for (const f of files) {
  const { candidates } = JSON.parse(readFileSync(`generated/${f}`, 'utf8')) as { candidates: Candidate[] };
  for (const c of candidates) {
    const key = layoutKey(c.level);
    if (seen.has(key)) continue;
    seen.add(key);
    pool.push(c);
  }
}
console.log(`Кандидатов: ${pool.length} из ${files.length} файлов\n`);

const fileOf = (num: number) => `src/levels/${world.id}/${String(num - world.first + 1).padStart(2, '0')}.json`;
const readLevel = (num: number) => (existsSync(fileOf(num)) ? (JSON.parse(readFileSync(fileOf(num), 'utf8')) as LevelJson) : null);
// Раскладки уже стоящих уровней — чтобы не взять ту же дважды.
const used = new Set<string>();
for (const slot of CURVE) {
  const j = slot.num >= world.first && slot.num < world.first + world.count ? readLevel(slot.num) : null;
  if (j && !(only?.has(slot.num) ?? false)) used.add(layoutKey({ moves: j.moves, stars: j.stars ?? null, magnet: j.magnet ?? true, order: j.order, shelves: j.shelves, locks: j.locks, queue: j.queue, paint: j.paint, narrow: j.narrow }));
}

const rows: string[] = [];
const written: number[] = [];
// Минимум ходов предыдущего уровня (по стоящему JSON или только что выбранного): рост не больше MAX_STEP.
const levelFile = (num: number) => {
  const w = WORLDS.find((x) => num >= x.first && num < x.first + x.count)!;
  return `src/levels/${w.id}/${String(num - w.first + 1).padStart(2, '0')}.json`;
};
const minOf = (num: number): number | null => {
  if (num < 1 || !existsSync(levelFile(num))) return null;
  return minMovesOf(parseLevel(num, JSON.parse(readFileSync(levelFile(num), 'utf8')) as LevelJson));
};
let prevMin: number | null = minOf(world.first - 1);

for (const slot of CURVE.slice(world.first - 1, world.first - 1 + world.count)) {
  const existing = readLevel(slot.num);
  const want = only ? only.has(slot.num) : !existing;
  if (!want) {
    // Стоящий уровень (или пустое место): точка отсчёта для следующего.
    prevMin = existing ? minOf(slot.num) : null;
    continue;
  }
  if (slot.role === 'tutorial') {
    rows.push(`${String(slot.num).padStart(2)}. обучение — не трогаем`);
    continue;
  }
  const missing = missingMechanics(slot);
  if (missing.length) {
    rows.push(`${String(slot.num).padStart(2)}. ${slot.name}: механика ${missing.join(', ')} ещё не реализована — пропуск`);
    prevMin = null;
    continue;
  }
  const why = new Map<string, number>();
  const ranked = pool
    .filter((c) => {
      if (used.has(layoutKey(c.level))) return false;
      const r = misfit(slot, c, prevMin);
      if (r) why.set(r, (why.get(r) ?? 0) + 1);
      return !r;
    })
    .sort((a, b) => score(slot, a) - score(slot, b));
  const best = ranked[0];
  if (!best) {
    const top = [...why.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ×${v}`).join(', ');
    rows.push(`${String(slot.num).padStart(2)}. ${slot.name}: нет подходящих кандидатов (${top || 'пусто'}) — npm run gen -- --slot ${slot.num}`);
    prevMin = null;
    continue;
  }
  used.add(layoutKey(best.level));
  const json: LevelJson = { name: slot.name, moves: best.level.moves, stars: best.level.stars, tutorial: null, magnet: best.level.magnet, intro: slot.intro, order: best.level.order, shelves: best.level.shelves, ...(best.level.locks ? { locks: best.level.locks } : {}), ...(best.level.queue ? { queue: best.level.queue } : {}), ...(best.level.paint ? { paint: best.level.paint } : {}), ...(best.level.narrow ? { narrow: best.level.narrow } : {}) };
  const level = parseLevel(slot.num, json);
  json.ease = easeSteps(level, false).map((e) => ({ shelves: e.shelves.map((s) => s.map(pieceName)), moves: e.moves, minMoves: e.minMoves }));
  const m = best.metrics;
  rows.push(
    `${String(slot.num).padStart(2)}. ${slot.name.padEnd(22)} мин. ${m.minMoves} (цель ${slot.target}), полок ${json.shelves.length}, заказ ${orderText(json.order)}, лимит ${json.moves ?? '∞'}, решений ${fmtPaths(m.paths)}, старт ${m.goodFirst}/${m.firstMoves}, безопасно ${m.safeMoves}, облегчение ${json.ease.map((e) => e.minMoves).join('→')}  ← ${best.id}`,
  );
  prevMin = m.minMoves;
  if (!dry) {
    mkdirSync(dirname(fileOf(slot.num)), { recursive: true });
    writeFileSync(fileOf(slot.num), formatLevelJson(json) + '\n');
    written.push(slot.num);
  }
}

console.log(rows.join('\n'));
if (dry) console.log('\n--dry: файлы не записаны');
else if (written.length) {
  console.log(`\nЗаписано: ${written.map(fileOf).join(', ')}`);
  console.log(`Дальше: названия level.${written.join(', level.')} в src/i18n/ru.json, en.json, uk.json, затем npm run verify и npm run i18n-check.`);
} else console.log('\nНичего не записано.');
