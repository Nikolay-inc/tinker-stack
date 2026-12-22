import { describe, expect, it } from 'vitest';
import { applyOrderEvent, claimOrder, dailyOrders, defaultOrders, ensureOrders, mergeOrders, normalizeOrders, ordersReady, weekOf, weeklyOrder, CLIENT_OF, type OrderContext } from '../src/core/orders';
import { defaultWorkshop, reputation, repTierOf } from '../src/core/workshop';
import { REP_TIERS, REPUTATION_BOLTS, REPUTATION_STEP } from '../src/core/workshopData';

const none: OrderContext = { magnet: false, shift: false, rust: false, box: false, lock: false, queue: false, improvable: false };
const all: OrderContext = { magnet: true, shift: true, rust: true, box: true, lock: true, queue: true, improvable: true };

describe('заказы клиентов', () => {
  it('3 заказа в день и большой на неделю, одинаковые для одного дня', () => {
    const a = dailyOrders('2026-12-14', all);
    expect(a).toHaveLength(3);
    expect(dailyOrders('2026-12-14', all)).toEqual(a);
    expect(a.map((q) => 'coins' in q.reward)).toEqual([true, false, false]);
    for (const q of a) expect(q.client).toBe(CLIENT_OF[q.kind]);
    expect(weeklyOrder(weekOf('2026-12-14'), all).big).toBe(true);
    expect(weekOf('2026-12-20')).toBe('2026-12-14');
  });

  it('только то, что игрок уже видел', () => {
    const banned = new Set(['magnet', 'shift', 'improve', 'rust', 'box', 'lock', 'queue']);
    for (let d = 1; d <= 28; d++) {
      const day = `2026-12-${String(d).padStart(2, '0')}`;
      for (const q of dailyOrders(day, none)) expect(banned.has(q.kind)).toBe(false);
    }
  });

  it('прогресс от событий, получение — один раз, очки репутации', () => {
    let s = ensureOrders(defaultOrders(), '2026-12-14', none);
    const gears = { ...s.daily[0], kind: 'gears' as const, target: 2, id: 'g' };
    s = { ...s, daily: [gears, ...s.daily.slice(1)] };
    s = applyOrderEvent(s, { type: 'merge', rank: 3 }).state;
    expect(s.daily[0].progress).toBe(0);
    s = applyOrderEvent(s, { type: 'merge', rank: 2 }).state;
    const r = applyOrderEvent(s, { type: 'merge', rank: 2 });
    expect(r.completed.map((q) => q.id)).toEqual(['g']);
    s = r.state;
    expect(ordersReady(s)).toBe(1);
    const c = claimOrder(s, 'g')!;
    expect(c.reward).toEqual(gears.reward);
    expect(c.state.points).toBe(1);
    expect(claimOrder(c.state, 'g')).toBeNull();
    expect(ordersReady(c.state)).toBe(0);
  });

  it('нормализация и слияние устройств', () => {
    expect(normalizeOrders(null)).toEqual({ ...defaultOrders(), levelSeen: null });
    const base = ensureOrders(defaultOrders(), '2026-12-14', none);
    const a = { ...base, daily: base.daily.map((q, i) => (i === 0 ? { ...q, progress: q.target, claimed: true } : q)), points: 4 };
    const b = { ...base, daily: base.daily.map((q, i) => (i === 1 ? { ...q, progress: 1 } : q)), points: 6, tierSeen: 1 };
    const m = mergeOrders(a, b);
    expect(m.daily[0].claimed).toBe(true);
    expect(m.daily[1].progress).toBe(1);
    expect(m.points).toBe(6);
    expect(m.tierSeen).toBe(1);
    const later = ensureOrders(defaultOrders(), '2026-12-15', none);
    expect(mergeOrders(a, later).day).toBe('2026-12-15');
    expect(normalizeOrders(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });
});

describe('репутация мастерской', () => {
  it('очки заказов растят уровень, ступени дают болты', () => {
    const w = defaultWorkshop();
    expect(reputation(w).level).toBe(0);
    const at = REP_TIERS[1].level * REPUTATION_STEP;
    const r = reputation(w, at);
    expect(r.level).toBe(REP_TIERS[1].level);
    expect(r.tier).toBe(1);
    expect(r.bolts).toBe(REP_TIERS[1].level * REPUTATION_BOLTS + REP_TIERS[1].bolts);
    expect(reputation(w, at - 1).tier).toBe(0);
    expect(repTierOf(1000)).toBe(REP_TIERS.length - 1);
  });
});
