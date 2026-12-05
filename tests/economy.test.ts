import { beforeEach, describe, expect, it } from 'vitest';
import { balance, defaultEconomy, earn, mergeEconomy, normalizeEconomy, spend } from '../src/core/economy';
import { emptySave, memoryBackend, migrate, SAVE_KEY, SAVE_VERSION, SaveService } from '../src/save/SaveService';
import { mergeSaves, toCloudPayload, type CloudPayload } from '../src/cloud/merge';

describe('экономика: монеты и болты', () => {
  it('начислить, потратить, баланс; не хватает — ничего не списано', () => {
    let e = earn(defaultEconomy(), 'coins', 50);
    e = earn(e, 'bolts', 3);
    expect(balance(e, 'coins')).toBe(50);
    expect(balance(e, 'bolts')).toBe(3);
    const after = spend(e, 'coins', 20)!;
    expect(balance(after, 'coins')).toBe(30);
    expect(after.coinsEarned).toBe(50);
    expect(spend(after, 'bolts', 4)).toBeNull();
    expect(earn(after, 'coins', -5)).toBe(after);
  });

  it('normalizeEconomy: мусор отбрасывается, потрачено не больше заработанного', () => {
    expect(normalizeEconomy(null)).toEqual(defaultEconomy());
    const e = normalizeEconomy({ coinsEarned: 10.7, coinsSpent: 99, boltsEarned: -3, boltsSpent: 'x', paidStars: { '1': 5, '2': 0, '3': 2 }, junk: 1 });
    expect(e).toEqual({ coinsEarned: 10, coinsSpent: 10, boltsEarned: 0, boltsSpent: 0, paidStars: { '1': 3, '3': 2 } });
  });

  it('mergeEconomy: счётчики — максимум, валюта не дублируется и не пропадает', () => {
    // Устройство A заработало 100 и потратило 30, облако (B) — заработало 80 и потратило 60.
    const a = { ...defaultEconomy(), coinsEarned: 100, coinsSpent: 30, boltsEarned: 2, paidStars: { '1': 3 } };
    const b = { ...defaultEconomy(), coinsEarned: 80, coinsSpent: 60, boltsEarned: 5, boltsSpent: 1, paidStars: { '1': 1, '2': 2 } };
    const m = mergeEconomy(a, b);
    expect(m).toEqual({ coinsEarned: 100, coinsSpent: 60, boltsEarned: 5, boltsSpent: 1, paidStars: { '1': 3, '2': 2 } });
    expect(mergeEconomy(m, m)).toEqual(m);
    expect(mergeEconomy(a, null)).toBe(a);
  });
});

describe('сохранение v2: миграция v1 → v2', () => {
  const v1 = {
    version: 1,
    profile: { playerId: 'player-0001-abcdef', createdAt: '2026-11-01T10:00:00.000Z', hintsUsed: 4, accountAsked: true },
    progress: { unlocked: 4, stars: { 1: 3, 2: 2, 3: 1 }, attempts: { 1: 2 }, lossStreak: {}, skipped: {}, muted: true },
    log: [{ t: 'x', ev: 'session' }],
  };

  it('прогресс и playerId сохраняются, экономика — с нуля, язык — системный', () => {
    const d = migrate(v1);
    expect(d.version).toBe(SAVE_VERSION);
    expect(SAVE_VERSION).toBe(2);
    expect(d.profile).toMatchObject({ playerId: 'player-0001-abcdef', hintsUsed: 4, accountAsked: true });
    expect(d.progress).toMatchObject({ unlocked: 4, stars: { 1: 3, 2: 2, 3: 1 }, muted: true, language: '' });
    expect(d.economy).toEqual(defaultEconomy());
    expect(d.log).toHaveLength(1);
  });

  it('SaveService сам переписывает старое сохранение в v2', () => {
    const mem = memoryBackend({ [SAVE_KEY]: JSON.stringify(v1) });
    SaveService.setBackend(mem);
    expect(SaveService.load().economy).toEqual(defaultEconomy());
    const stored = JSON.parse(mem.dump()[SAVE_KEY]);
    expect(stored.version).toBe(2);
    expect(stored.economy).toEqual(defaultEconomy());
    expect(stored.profile.playerId).toBe('player-0001-abcdef');
  });

  it('v2 читается как есть, язык — только из известных', () => {
    const d = migrate({ ...emptySave(), economy: { coinsEarned: 7, boltsEarned: 2 }, progress: { language: 'uk' } });
    expect(d.economy).toMatchObject({ coinsEarned: 7, boltsEarned: 2 });
    expect(d.progress.language).toBe('uk');
    expect(migrate({ version: 2, progress: { language: 'xx' } }).progress.language).toBe('');
  });
});

describe('слияние с облаком Supabase', () => {
  beforeEach(() => SaveService.setBackend(memoryBackend()));

  it('облако v2: валюты сливаются максимумом, язык и звук — с устройства', () => {
    const local = emptySave();
    local.economy = { ...defaultEconomy(), coinsEarned: 40, coinsSpent: 10 };
    local.progress.language = 'en';
    const cloudSave = emptySave();
    cloudSave.economy = { ...defaultEconomy(), coinsEarned: 25, coinsSpent: 20, boltsEarned: 3 };
    cloudSave.progress.language = 'uk';
    const m = mergeSaves(local, toCloudPayload(cloudSave));
    expect(m.economy).toMatchObject({ coinsEarned: 40, coinsSpent: 20, boltsEarned: 3 });
    expect(m.progress.language).toBe('en');
    expect(toCloudPayload(m).economy).toEqual(m.economy);
  });

  it('облако v1 без экономики — экономика с устройства, ничего не теряется', () => {
    const local = emptySave();
    local.economy = { ...defaultEconomy(), boltsEarned: 6, boltsSpent: 2 };
    const old: CloudPayload = { version: 1, profile: emptySave().profile, progress: emptySave().progress };
    expect(mergeSaves(local, old).economy).toEqual(local.economy);
  });
});
