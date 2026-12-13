// «Смена из 14 заказов» поверх сохранения (этап 9.3, по образцу trail* из modes.ts Glowtrail): открыта ли смена,
// заказ дня (уровень своего мира, перекрашенный), статус для окна и награда за прохождение. Правила — чистые
// функции src/core/shift.ts и src/core/dailyLevel.ts.

import { remixLevel } from './core/dailyLevel';
import { earn, localDay } from './core/economy';
import { closedCount, completeShift, daysLeft, doneOn, MILESTONE_REWARD, MILESTONES, periodDays, periodStart, shiftNumber, SHIFT_COINS, type Milestone } from './core/shift';
import type { Level } from './core/types';
import { districtOpen } from './core/workshop';
import { LEVELS } from './levels/index';
import { isChallenge, worldOfNum, type WorldId } from './levels/worlds';
import { SaveService } from './save/SaveService';
import { TUTORIAL_LAST, tutorialDone } from './tutorial';

const today = () => localDay(new Date());

/** Смена открывается после обучения (пройден или пропущен уровень 10). */
export const shiftUnlocked = () => tutorialDone();

/** Заказ дня ещё не закрыт сегодня. */
export const shiftAvailable = () => shiftUnlocked() && !doneOn(SaveService.load().economy.shift, today());

/**
 * Откуда брать заказ дня: пройденные уровни (не обучение и не испытания) самого дальнего открытого мира, где игрок
 * уже что-то прошёл, — механики там ему знакомы.
 */
export function shiftPool(): Level[] {
  const p = SaveService.load().progress;
  const passed = (l: Level) => (p.stars[l.id] ?? 0) > 0 || !!p.skipped[l.id];
  const ok = LEVELS.filter((l) => l.id > TUTORIAL_LAST && !isChallenge(l.id) && passed(l));
  for (const w of ['factory', 'scrapyard', 'garage'] as const) {
    if (!districtOpen(w, p)) continue;
    const pool = ok.filter((l) => worldOfNum(l.id).id === w);
    if (pool.length) return pool;
  }
  return ok;
}

export interface ShiftPick {
  level: Level;
  world: WorldId;
  day: string;
  number: number;
}

/** Заказ дня: выбирается один раз в день и запоминается (игрок прошёл дальше — заказ тот же). */
export function shiftPick(): ShiftPick | null {
  const day = today();
  const s = SaveService.load().economy.shift;
  let id = s.pick?.day === day ? s.pick.levelId : null;
  let src = id !== null ? LEVELS.find((l) => l.id === id) : undefined;
  if (!src) {
    const pool = shiftPool();
    if (!pool.length) return null;
    src = pool[(shiftNumber(day) * 7919) % pool.length];
    id = src.id;
    const pick = { day, levelId: id };
    SaveService.update((d) => void (d.economy.shift = { ...d.economy.shift, pick }));
  }
  return { level: remixLevel(src, shiftNumber(day)), world: worldOfNum(src.id).id, day, number: shiftNumber(day) };
}

export interface ShiftStatus {
  days: { day: string; state: 'done' | 'today' | 'missed' | 'future' }[];
  closed: number;
  claimed: number[];
  doneToday: boolean;
  daysLeft: number;
}

export function shiftStatus(): ShiftStatus {
  const t = today();
  const s = SaveService.load().economy.shift;
  const start = periodStart(t);
  const days = periodDays(start).map((day) => ({ day, state: (doneOn(s, day) ? 'done' : day === t ? 'today' : day < t ? 'missed' : 'future') as ShiftStatus['days'][number]['state'] }));
  return { days, closed: closedCount(s, t), claimed: s.claims[start] ?? [], doneToday: doneOn(s, t), daysLeft: daysLeft(t) };
}

export interface ShiftReward {
  coins: number;
  hints: number;
  bolts: number;
  count: number;
  milestones: Milestone[];
}

/** Заказ дня собран: монеты и награды порогов — только за первое прохождение дня (повтор — null). */
export function shiftWin(world: WorldId, day = today()): ShiftReward | null {
  const res = completeShift(SaveService.load().economy.shift, day);
  if (!res) return null;
  const r: ShiftReward = { coins: SHIFT_COINS[world], hints: 0, bolts: 0, count: res.count, milestones: res.milestones };
  for (const m of res.milestones) {
    const g = MILESTONE_REWARD[m];
    r.coins += g.coins ?? 0;
    r.hints += g.hints ?? 0;
    r.bolts += g.bolts ?? 0;
  }
  SaveService.update((d) => {
    d.economy = earn({ ...d.economy, shift: res.state }, 'coins', r.coins);
    if (r.hints) d.economy.hints = { ...d.economy.hints, bank: d.economy.hints.bank + r.hints };
    if (r.bolts) d.economy.boltsBonus += r.bolts;
    d.log.push({ t: new Date().toISOString(), ev: 'shift_win', day: res.count, coins: r.coins, ...(r.bolts ? { bolts: r.bolts } : {}) });
  });
  return r;
}

export { MILESTONE_REWARD, MILESTONES, SHIFT_COINS };
