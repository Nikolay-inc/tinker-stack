// Новые цены болтов (1.1.0, сохранение v15): купленное до обновления — по прежним ценам, баланс не меняется.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { balance, mergeEconomy } from '../src/core/economy';
import { ALL_BUILDINGS, buyStep, defaultWorkshop, nextStep, normalizeWorkshop, repLevelBolts, workshopBolts } from '../src/core/workshop';
import { buildingBolts, buildingBoltsAt, DISTRICTS, OLD_BOLTS, REPUTATION_BOLTS } from '../src/core/workshopData';
import { migrate } from '../src/save/SaveService';

/** Варианты старых сохранений: как есть; 90 уровней на 3★ и очки заказов; ещё и все постройки на ★★★ (один тюнинг — подарок). */
function variant(raw: any, kind: 'asIs' | 'stars' | 'built', all: readonly string[]) {
  const r = structuredClone(raw);
  if (kind === 'asIs') return r;
  r.progress.stars = Object.fromEntries(Array.from({ length: 90 }, (_, i) => [i + 1, 3]));
  r.economy.orders = { day: '', daily: [], week: '', weekly: null, points: 23, tierSeen: 0 };
  if (kind === 'built') {
    r.economy.boltsBonus = 500;
    r.economy.workshop.buildings = Object.fromEntries(all.map((id) => [id, 3]));
    r.economy.workshop.challenges = { earned: ['10'], tuned: { '10': 'dyno' }, roads: {} };
  }
  return r;
}
const IDS = ALL_BUILDINGS.map((b) => b.id);
const load = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));

describe('перенос сохранений на новые цены болтов', () => {
  // Балансы посчитаны кодом версии 1.0.0 (сборка 68) на тех же сохранениях.
  it.each([
    ['save-v13-mid', 'asIs', 394, 2300],
    ['save-v13-mid', 'stars', 596, 2300],
    ['save-v13-mid', 'built', 537, 2300],
    ['save-v13-full', 'asIs', 430, 18355],
    ['save-v13-full', 'stars', 616, 18355],
    ['save-v13-full', 'built', 522, 18355],
  ] as const)('%s, %s: болтов %i и монет %i — столько же, сколько в 1.0.0', (name, kind, bolts, coins) => {
    const save = migrate(variant(load(name), kind, IDS));
    expect(balance(save.economy, 'bolts', save.progress.stars)).toBe(bolts);
    expect(balance(save.economy, 'coins')).toBe(coins);
    // Повторная загрузка ничего не меняет.
    const again = migrate(JSON.parse(JSON.stringify(save)));
    expect(again.economy).toEqual(save.economy);
  });

  it('ступень и уровень репутации после обновления — по новым ценам, прежние остаются по старым', () => {
    const w = normalizeWorkshop({ buildings: { workbench: 2, lift: 1 } }, 7);
    expect(w.old).toEqual({ steps: { workbench: 2, lift: 1 }, levels: 2 });
    expect(workshopBolts(w)).toBe(buildingBoltsAt(OLD_BOLTS, 'garage', 0, 2) + buildingBoltsAt(OLD_BOLTS, 'garage', 1, 1));
    const next = nextStep(w, 'lift')!;
    expect(next.bolts).toBe(buildingBolts('garage', 1, 2));
    const r = buyStep(w, 'lift', next.bolts, ['garage']);
    if (typeof r === 'string') throw new Error(r);
    expect(workshopBolts(r.workshop)).toBe(workshopBolts(w) + next.bolts);
    expect(repLevelBolts(w, 2)).toBe(2 * OLD_BOLTS.repBolts);
    expect(repLevelBolts(w, 5)).toBe(2 * OLD_BOLTS.repBolts + 3 * REPUTATION_BOLTS);
  });

  it('новый игрок — всё по новым ценам, в том числе после перезагрузки', () => {
    const w = { ...defaultWorkshop(), buildings: { workbench: 1, lift: 1 } };
    expect(workshopBolts(w)).toBe(buildingBolts('garage', 1, 1));
    expect(normalizeWorkshop(JSON.parse(JSON.stringify(w)))).toEqual(w);
    for (const d of DISTRICTS) expect(buildingBolts(d, 4, 3)).toBe(buildingBolts('garage', 4, 3));
  });

  it('слияние: новое устройство и старое облако — старые покупки не дорожают', () => {
    const cloud = migrate(variant(load('save-v13-mid'), 'stars', IDS));
    const fresh = migrate({ version: 15 });
    const m = mergeEconomy(fresh.economy, cloud.economy);
    expect(balance(m, 'bolts', cloud.progress.stars)).toBe(balance(cloud.economy, 'bolts', cloud.progress.stars));
  });
});
