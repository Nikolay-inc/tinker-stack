// Мастерская поверх сохранения: читает состояние, проводит покупки через чистые функции src/core/workshop.ts,
// сохраняет и пишет событие workshop в лог. Сцены и окна мастерской зовут только эти функции.

import { balance, buyUpgrade, upgradePrice } from './core/economy';
import {
  buildCarStage,
  buyRoad,
  buyStep,
  earnChallenge,
  flipBuilding,
  freeTuning,
  openDistricts,
  tuningCandidates,
  tuningsPending,
  type BuyError,
  type Workshop,
} from './core/workshop';
import { flipDecor, moveDecor, placeDecor, storeDecor, type PlaceError } from './core/decor';
import type { DistrictId, UpgradeId } from './core/workshopData';
import { SaveService, type LogEvent } from './save/SaveService';

export interface WorkshopView {
  w: Workshop;
  open: DistrictId[];
  coins: number;
  bolts: number;
}

export function workshopNow(): WorkshopView {
  const d = SaveService.load();
  return { w: d.economy.workshop, open: openDistricts(d.progress), coins: balance(d.economy, 'coins'), bolts: balance(d.economy, 'bolts', d.progress.stars) };
}

function commit(w: Workshop, ev: Omit<LogEvent, 't' | 'ev'> | null) {
  SaveService.update((d) => {
    d.economy.workshop = w;
    if (ev) d.log.push({ t: new Date().toISOString(), ev: 'workshop', ...ev });
  });
}

/** Следующая ступень постройки за болты. */
export function buyBuilding(id: string): { step: number; bolts: number } | BuyError {
  const v = workshopNow();
  const r = buyStep(v.w, id, v.bolts, v.open);
  if (typeof r === 'string') return r;
  commit(r.workshop, { what: 'building', id, step: r.step, price: r.bolts, currency: 'bolts' });
  return { step: r.step, bolts: r.bolts };
}

/** Следующий участок дороги за монеты. */
export function buyRoadStep(d: DistrictId): { coins: number; i: number; step: number } | BuyError {
  const v = workshopNow();
  const r = buyRoad(v.w, d, v.coins, v.open);
  if (typeof r === 'string') return r;
  commit(r.workshop, { what: 'road', id: `${d}:${r.i}`, step: r.step, price: r.coins, currency: 'coins' });
  return { coins: r.coins, i: r.i, step: r.step };
}

/** Премиум-украшения игрока (владение — покупки стора). */
export const premiumDecor = (): readonly string[] => SaveService.load().economy.shop.decor;

/** Поставить украшение на место (нет на складе — купить); replace — вместо того, что там стоит. */
export function setDecor(d: DistrictId, slot: number, id: string, replace = false): { bought: { currency: 'coins' | 'bolts'; amount: number } | null } | PlaceError {
  const v = workshopNow();
  const r = placeDecor(v.w.decor, d, slot, id, { coins: v.coins, bolts: v.bolts, premium: premiumDecor() }, v.open, replace);
  if (typeof r === 'string') return r;
  commit({ ...v.w, decor: r.decor }, { what: 'decor', id: `${d}:${slot}:${id}`, ...(r.bought ? { price: r.bought.amount, currency: r.bought.currency } : {}) });
  return { bought: r.bought };
}

/** Переставить украшение на другое свободное место района. */
export function relocateDecor(d: DistrictId, from: number, to: number): boolean {
  const w = workshopNow().w;
  const r = moveDecor(w.decor, d, from, to);
  if (typeof r === 'string') return false;
  commit({ ...w, decor: r }, null);
  return true;
}

/** Убрать украшение на склад. */
export function removeDecor(d: DistrictId, slot: number) {
  const w = workshopNow().w;
  commit({ ...w, decor: storeDecor(w.decor, d, slot) }, null);
}

/** Развернуть украшение на месте в другую сторону. */
export function turnDecor(d: DistrictId, slot: number): boolean {
  const w = workshopNow().w;
  const r = flipDecor(w.decor, d, slot);
  if (!r) return false;
  commit({ ...w, decor: r }, null);
  return true;
}

/** Развернуть постройку в другую сторону. */
export const turnBuilding = (id: string) => commit(flipBuilding(workshopNow().w, id), null);

/** Собрать следующий этап машины мечты. */
export function buildCar(d: DistrictId): number | 'locked' | 'done' | 'notYet' {
  const v = workshopNow();
  const r = buildCarStage(v.w, d, v.open);
  if (typeof r === 'string') return r;
  commit(r, { what: 'car', id: d, step: r.car[d] });
  return r.car[d];
}

/** Награда испытания (один раз): шаг дороги сразу и ожидающий тюнинг. null — уже выдана. */
export function grantChallenge(levelId: string): { road: string | null; coins: number } | null {
  const v = workshopNow();
  const r = earnChallenge(v.w, levelId, v.open);
  if (!r) return null;
  SaveService.update((d) => {
    d.economy.workshop = r.workshop;
    if (r.coins) d.economy.coinsEarned += r.coins;
    d.log.push({ t: new Date().toISOString(), ev: 'workshop', what: 'challenge', id: levelId, coins: r.coins || undefined });
  });
  return { road: r.road, coins: r.coins };
}

/** Подарок испытания: ждёт ли бесплатный тюнинг и кому его можно отдать. */
export function tuningGift(): { pending: number; candidates: string[] } {
  const v = workshopNow();
  return { pending: tuningsPending(v.w).length, candidates: tuningCandidates(v.w, v.open) };
}

export function claimTuning(id: string): boolean {
  const r = freeTuning(workshopNow().w, id);
  if (typeof r === 'string') return false;
  commit(r, { what: 'tuning', id, step: 3 });
  return true;
}

/** Прокачка бустера в окне «Инструменты» за монеты (событие лога upgrade: id, новый уровень, цена). */
export function buyTool(id: UpgradeId): { level: number; coins: number } | 'maxed' | 'notEnoughCoins' {
  const e = SaveService.load().economy;
  const price = upgradePrice(e, id);
  const r = buyUpgrade(e, id);
  if (typeof r === 'string') return r;
  SaveService.update((d) => {
    d.economy = r;
    d.log.push({ t: new Date().toISOString(), ev: 'upgrade', id, step: r.upgrades[id], price: price ?? 0, currency: 'coins' });
  });
  return { level: r.upgrades[id], coins: price ?? 0 };
}
