// Миры игры (по образцу Glowtrail): «Гараж» 1–30, «Свалка» 31–60, «Завод» 61–90.
// Уровни мира — JSON в папке мира (src/levels/<мир>/NN.json, NN — номер внутри мира 01…30).
// Номер уровня сквозной и постоянный: начало мира + NN − 1 («Уровень 47» = scrapyard/17.json);
// по нему хранится прогресс. Места без JSON — на карте закрытые кружки «Скоро».
// Новый уровень: положить JSON в папку мира, затем npm run verify. Название — ключ i18n `level.<номер>`.

import { parseLevel, type LevelJson } from '../core/level';
import type { Level } from '../core/types';

export type WorldId = 'garage' | 'scrapyard' | 'factory';

export interface World {
  id: WorldId;
  /** Сквозной номер первого уровня мира. */
  first: number;
  /** Сколько мест под уровни в мире. */
  count: number;
  /** Готовые уровни мира (с JSON), по номеру. */
  levels: Level[];
}

/** Уровней в мире; каждый десятый (10, 20, 30) — испытание. */
export const WORLD_SIZE = 30;
export const CHALLENGE_EVERY = 10;

interface WorldDef {
  id: WorldId;
  files: Record<string, LevelJson>;
}

// Миры по порядку. Название мира — ключ i18n `world.<id>`.
const WORLD_DEFS: WorldDef[] = [
  { id: 'garage', files: import.meta.glob<LevelJson>('./garage/*.json', { eager: true, import: 'default' }) },
  { id: 'scrapyard', files: import.meta.glob<LevelJson>('./scrapyard/*.json', { eager: true, import: 'default' }) },
  { id: 'factory', files: import.meta.glob<LevelJson>('./factory/*.json', { eager: true, import: 'default' }) },
];

function buildWorlds(): World[] {
  return WORLD_DEFS.map((d, wi) => {
    const first = wi * WORLD_SIZE + 1;
    const levels = Object.keys(d.files)
      .sort()
      .map((file) => {
        const n = Number(/(\d+)\.json$/.exec(file)?.[1]);
        if (!(n >= 1 && n <= WORLD_SIZE)) throw new Error(`Уровень ${d.id}/${file}: номер файла должен быть 01…${WORLD_SIZE}`);
        return parseLevel(first + n - 1, d.files[file]);
      });
    return { id: d.id, first, count: WORLD_SIZE, levels };
  });
}

export const WORLDS: World[] = buildWorlds();

/** Все готовые уровни всех миров по номеру. Игра идёт по ним подряд (индекс в этом списке — levelIndex). */
export const LEVELS: Level[] = WORLDS.flatMap((w) => w.levels).sort((a, b) => a.id - b.id);

/** Всего мест на трассе (90). */
export const TOTAL_SLOTS = WORLDS.length * WORLD_SIZE;

/** Место на трассе: номер, мир, готовый уровень (null — «Скоро»), испытание ли. */
export interface Slot {
  num: number;
  world: World;
  level: Level | null;
  challenge: boolean;
}

export function worldOfNum(num: number): World {
  return WORLDS[Math.min(WORLDS.length - 1, Math.max(0, Math.floor((num - 1) / WORLD_SIZE)))];
}

/** Номер уровня внутри своего мира (1…30). */
export function numberInWorld(num: number): number {
  return num - worldOfNum(num).first + 1;
}

/** Испытание — уровни 10, 20, 30 каждого мира: на карте кружок крупнее с гаечным ключом. */
export function isChallenge(num: number): boolean {
  return numberInWorld(num) % CHALLENGE_EVERY === 0;
}

export function levelByNum(num: number): Level | null {
  return LEVELS.find((l) => l.id === num) ?? null;
}

/** Все 90 мест трассы по порядку. */
export const SLOTS: Slot[] = Array.from({ length: TOTAL_SLOTS }, (_, i) => {
  const num = i + 1;
  return { num, world: worldOfNum(num), level: levelByNum(num), challenge: isChallenge(num) };
});
