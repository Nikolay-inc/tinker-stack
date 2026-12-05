// npm run ease — заранее считает для каждого уровня облегчение при серии поражений (src/core/ease.ts) и пишет
// его в JSON уровня (поле ease): шаг 1 — после 2 поражений подряд, шаг 2 — после 4. Запускать после любого
// изменения уровня; npm run verify сверяет JSON с расчётом. Обучающие уровни (1–10) раскладку не меняют.
//   npm run ease -- --only 14,15 — только эти уровни.

import { readFileSync, writeFileSync } from 'node:fs';
import { easeSteps } from '../src/core/ease';
import { formatLevelJson, type LevelJson } from '../src/core/level';
import { pieceName } from '../src/core/pieces';
import { slotOf } from '../src/levels/curve';
import { WORLDS } from '../src/levels/worlds';

const onlyArg = process.argv.indexOf('--only');
const only = onlyArg >= 0 ? new Set(process.argv[onlyArg + 1].split(',').map(Number)) : null;

for (const world of WORLDS) {
  for (const level of world.levels) {
    if (only && !only.has(level.id)) continue;
    const file = `src/levels/${world.id}/${String(level.id - world.first + 1).padStart(2, '0')}.json`;
    const json = JSON.parse(readFileSync(file, 'utf8')) as LevelJson;
    const keep = slotOf(level.id)?.role === 'tutorial';
    const t0 = performance.now();
    const steps = easeSteps({ ...level, ease: undefined }, keep);
    json.ease = steps.map((e) => ({ shelves: e.shelves.map((s) => s.map(pieceName)), moves: e.moves, minMoves: e.minMoves }));
    writeFileSync(file, formatLevelJson(json) + '\n');
    const how = keep ? 'раскладка прежняя' : 'переложено';
    console.log(`${level.id}. ${level.name}: минимум ${steps.map((e) => e.minMoves).join(' → ')}, лимит ${steps.map((e) => e.moves ?? '∞').join(' / ')} (${how}, ${Math.round(performance.now() - t0)} мс)`);
  }
}
console.log('\nДальше: npm run verify');
