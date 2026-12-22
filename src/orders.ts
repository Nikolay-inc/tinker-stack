// Заказы клиентов поверх сохранения (этап 9.4, по образцу questState/modes Glowtrail): открыты ли, контекст (что игрок
// видел), события игры → прогресс, получение награды, ступень репутации. Правила — src/core/orders.ts.

import { earn, localDay } from './core/economy';
import { applyOrderEvent, claimOrder, ensureOrders, ordersReady, type Order, type OrderContext, type OrderEvent } from './core/orders';
import { isHidden, isRusty } from './core/pieces';
import type { Level } from './core/types';
import { reputation, repLevelBolts } from './core/workshop';
import { REP_TIERS } from './core/workshopData';
import { LEVELS } from './levels/index';
import { SaveService } from './save/SaveService';
import { shiftUnlocked } from './shift';
import { tutorialDone } from './tutorial';

const today = () => localDay(new Date());

/** Заказы открываются после обучения. */
export const ordersUnlocked = () => tutorialDone();

const mech = (l: Level) => ({
  rust: l.shelves.some((s) => s.some(isRusty)),
  box: l.shelves.some((s) => s.some(isHidden)),
  lock: !!l.locks?.some((n) => n > 0),
  queue: (l.queue?.length ?? 0) > 0,
});

function context(): OrderContext {
  const p = SaveService.load().progress;
  const passed = LEVELS.filter((l) => (p.stars[l.id] ?? 0) > 0);
  const seen = (f: (l: Level) => boolean) => passed.some(f);
  return {
    magnet: seen((l) => l.magnet),
    shift: shiftUnlocked(),
    rust: seen((l) => mech(l).rust),
    box: seen((l) => mech(l).box),
    lock: seen((l) => mech(l).lock),
    queue: seen((l) => mech(l).queue),
    improvable: passed.some((l) => (p.stars[l.id] ?? 0) < 3),
  };
}

/** Заказы на сегодня (новый день — новые заказы). */
export function ordersNow() {
  const s0 = SaveService.load().economy.orders;
  const s = ensureOrders(s0, today(), context());
  if (s !== s0) SaveService.update((d) => void (d.economy.orders = s));
  return s;
}

/** Событие игры: прогресс заказов; возвращает только что выполненные. */
export function orderEvent(ev: OrderEvent): Order[] {
  if (!ordersUnlocked()) return [];
  const s = ordersNow();
  const r = applyOrderEvent(s, ev);
  if (r.state !== s) SaveService.update((d) => void (d.economy.orders = r.state));
  return r.completed;
}

/** Победа на уровне — событие с механиками уровня. */
export function orderWin(level: Level, stars: number, improved: boolean, hint: boolean): Order[] {
  return orderEvent({ type: 'win', stars, improved, hint, ...mech(level) });
}

export const ordersReadyCount = () => (ordersUnlocked() ? ordersReady(ordersNow()) : 0);

/** Забрать награду заказа: валюта, очки репутации, событие лога. */
export function claimOrderNow(id: string): { reward: Order['reward']; points: number } | null {
  const res = claimOrder(ordersNow(), id);
  if (!res) return null;
  SaveService.update((d) => {
    let e = { ...d.economy, orders: res.state };
    if ('coins' in res.reward) e = earn(e, 'coins', res.reward.coins);
    else e = earn(e, 'bolts', res.reward.bolts);
    d.economy = e;
    const q = [...d.economy.orders.daily, ...(d.economy.orders.weekly ? [d.economy.orders.weekly] : [])].find((x) => x.id === id);
    d.log.push({ t: new Date().toISOString(), ev: 'order_claim', id: q?.kind, coins: 'coins' in res.reward ? res.reward.coins : undefined, bolts: 'bolts' in res.reward ? res.reward.bolts : undefined });
  });
  return res;
}

/** Репутация с очками заказов; less — какой она была на столько очков раньше (шапка, пока «+1» летит к звезде). */
export function repNow(less = 0) {
  const e = SaveService.load().economy;
  return reputation(e.workshop, e.orders.points - less);
}

export interface RepUp {
  level: number;
  /** Болты за новые уровни и, если выросло звание, за ступень. */
  bolts: number;
  /** Новое звание (индекс REP_TIERS) или null — прежнее. */
  tier: number | null;
}

/** Репутация доросла до уровня, о котором игрок ещё не знает (и отметить, что узнал), — или null. */
export function takeRepUp(): RepUp | null {
  const rep = repNow();
  const { orders: o, workshop: w } = SaveService.load().economy;
  // Старое сохранение: уровни до 1.1.0 игрок уже видел; о новой ступени (tierSeen) сообщаем, как раньше.
  const from = o.levelSeen ?? rep.level;
  const tierUp = rep.tier > o.tierSeen;
  if (o.levelSeen === rep.level && !tierUp) return null;
  if (rep.level > from || tierUp || o.levelSeen === null)
    SaveService.update((d) => void (d.economy.orders = { ...d.economy.orders, levelSeen: Math.max(from, rep.level), tierSeen: Math.max(o.tierSeen, rep.tier) }));
  if (rep.level <= from && !tierUp) return null;
  const tiers = REP_TIERS.slice(o.tierSeen + 1, rep.tier + 1).reduce((n, x) => n + x.bolts, 0);
  return { level: rep.level, bolts: Math.max(0, repLevelBolts(w, rep.level) - repLevelBolts(w, from)) + tiers, tier: tierUp ? rep.tier : null };
}
