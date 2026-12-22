import { beforeEach, describe, expect, it } from 'vitest';
import { applyWin, balance, boltsOfStars, coinsForWin, defaultEconomy, earn, improveReward, improveSuggestions, localDay, mergeEconomy, normalizeEconomy, replayCoinsNext, spend } from '../src/core/economy';
import { emptySave, memoryBackend, migrate, SAVE_KEY, SAVE_VERSION, SaveService } from '../src/save/SaveService';
import { defaultWorkshop } from '../src/core/workshop';
import { defaultShop } from '../src/core/shop';
import { defaultStyle } from '../src/core/skins';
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
    expect(e).toEqual({ coinsEarned: 10, coinsSpent: 10, boltsBonus: 0, boltsSpent: 0, paidStars: { '1': 3, '3': 2 }, replays: { day: '', counts: {} }, workshop: defaultWorkshop(), upgrades: { magnet: 0, shelf: 0, key: 0 }, hints: { bank: 3, freeDay: '', freeUsed: 0 }, daily: { lastDay: '', streak: 0 }, skins: [], shift: { done: [], claims: {}, pick: null }, orders: { day: '', daily: [], week: '', weekly: null, points: 0, tierSeen: 0, levelSeen: null }, shop: defaultShop(), style: defaultStyle() });
  });

  it('болты считаются из лучших звёзд (2 за звезду) плюс бонус минус потраченное', () => {
    const stars = { 1: 3, 2: 2, 3: 1 };
    expect(boltsOfStars(stars)).toBe(12);
    const e = { ...defaultEconomy(), boltsBonus: 5, boltsSpent: 4 };
    expect(balance(e, 'bolts', stars)).toBe(13);
    expect(spend(e, 'bolts', 14, stars)).toBeNull();
    expect(balance(spend(e, 'bolts', 13, stars)!, 'bolts', stars)).toBe(0);
    // Старое сохранение v2: счётчик boltsEarned становится бонусом.
    expect(normalizeEconomy({ boltsEarned: 7 }).boltsBonus).toBe(7);
  });

  it('mergeEconomy: счётчики — максимум, валюта не дублируется и не пропадает', () => {
    // Устройство A заработало 100 и потратило 30, облако (B) — заработало 80 и потратило 60.
    const a = { ...defaultEconomy(), coinsEarned: 100, coinsSpent: 30, boltsBonus: 2, paidStars: { '1': 3 }, replays: { day: '2026-12-06', counts: { '1': 2 } } };
    const b = { ...defaultEconomy(), coinsEarned: 80, coinsSpent: 60, boltsBonus: 5, boltsSpent: 1, paidStars: { '1': 1, '2': 2 }, replays: { day: '2026-12-06', counts: { '1': 1, '2': 1 } } };
    const m = mergeEconomy(a, b);
    expect(m).toEqual({ coinsEarned: 100, coinsSpent: 60, boltsBonus: 5, boltsSpent: 1, paidStars: { '1': 3, '2': 2 }, replays: { day: '2026-12-06', counts: { '1': 2, '2': 1 } }, workshop: defaultWorkshop(), upgrades: { magnet: 0, shelf: 0, key: 0 }, hints: { bank: 3, freeDay: '', freeUsed: 0 }, daily: { lastDay: '', streak: 0 }, skins: [], shift: { done: [], claims: {}, pick: null }, orders: { day: '', daily: [], week: '', weekly: null, points: 0, tierSeen: 0, levelSeen: 0 }, shop: defaultShop(), style: defaultStyle() });
    // Повторы другого дня: берём более поздний день целиком.
    expect(mergeEconomy(a, { ...b, replays: { day: '2026-12-05', counts: { '3': 3 } } }).replays).toEqual(a.replays);
    expect(mergeEconomy(m, m)).toEqual(m);
    expect(mergeEconomy(a, null)).toBe(a);
  });
});

describe('награда за победу', () => {
  const today = '2026-12-06';
  it('первое прохождение — 10 + 5 за звезду, переигровка — 5 за новую звезду', () => {
    expect(coinsForWin(undefined, 2)).toBe(20);
    expect(coinsForWin(2, 3)).toBe(5);
    let r = applyWin(defaultEconomy(), '7', 2, 0, today);
    expect([r.coins, r.bolts, r.kind]).toEqual([20, 4, 'first']);
    r = applyWin(r.economy, '7', 3, 2, today);
    expect([r.coins, r.bolts, r.kind]).toEqual([5, 2, 'better']);
    expect(r.economy.coinsEarned).toBe(25);
    expect(r.economy.paidStars['7']).toBe(3);
  });

  it('повтор без улучшения: 6 → 3 → 1 → 0 монет в день, на следующий день снова 6', () => {
    let e = applyWin(defaultEconomy(), '3', 3, 0, today).economy;
    const got: number[] = [];
    for (let i = 0; i < 5; i++) {
      const r = applyWin(e, '3', 2, 3, today);
      expect([r.bolts, r.kind]).toEqual([0, 'replay']);
      got.push(r.coins);
      e = r.economy;
    }
    expect(got).toEqual([6, 3, 1, 0, 0]);
    expect(replayCoinsNext(e, '3', '2026-12-07')).toBe(6);
    expect(replayCoinsNext(e, '4', today)).toBe(6);
  });

  it('где заработать: сначала уровни с наибольшей наградой до 3 звёзд, иначе — новый уровень', () => {
    const levels = [1, 2, 3, 4, 5];
    const p = { stars: { 1: 3, 2: 2, 3: 1 }, skipped: {}, unlocked: 4 };
    expect(improveSuggestions(levels, p, 2)).toEqual([
      { num: 3, coins: 10, bolts: 4, fresh: false },
      { num: 2, coins: 5, bolts: 2, fresh: false },
    ]);
    expect(improveSuggestions(levels, p, 3).at(-1)).toEqual({ num: 4, coins: 25, bolts: 6, fresh: true });
    // Пропущенный уровень — не «новый»; закрытый — тоже.
    expect(improveSuggestions(levels, { stars: { 1: 3 }, skipped: { 2: true }, unlocked: 3 }, 2)).toEqual([{ num: 3, coins: 25, bolts: 6, fresh: true }]);
  });

  it('сколько ещё можно получить за уровень; местный день', () => {
    expect(improveReward(1)).toEqual({ coins: 10, bolts: 4 });
    expect(improveReward(3)).toEqual({ coins: 0, bolts: 0 });
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('сохранение: миграция v1 → v3', () => {
  const v1 = {
    version: 1,
    profile: { playerId: 'player-0001-abcdef', createdAt: '2026-11-01T10:00:00.000Z', hintsUsed: 4, accountAsked: true },
    progress: { unlocked: 4, stars: { 1: 3, 2: 2, 3: 1 }, attempts: { 1: 2 }, lossStreak: {}, skipped: {}, muted: true },
    log: [{ t: 'x', ev: 'session' }],
  };

  it('прогресс и playerId сохраняются, экономика — с нуля, язык — системный', () => {
    const d = migrate(v1);
    expect(d.version).toBe(SAVE_VERSION);
    expect(SAVE_VERSION).toBe(15);
    expect(d.profile).toMatchObject({ playerId: 'player-0001-abcdef', hintsUsed: 4, accountAsked: true });
    expect(d.progress).toMatchObject({ unlocked: 4, stars: { 1: 3, 2: 2, 3: 1 }, muted: true, language: '' });
    expect(d.economy).toEqual(defaultEconomy());
    expect(d.log).toHaveLength(1);
  });

  it('SaveService сам переписывает старое сохранение в текущую версию', () => {
    const mem = memoryBackend({ [SAVE_KEY]: JSON.stringify(v1) });
    SaveService.setBackend(mem);
    expect(SaveService.load().economy).toEqual(defaultEconomy());
    const stored = JSON.parse(mem.dump()[SAVE_KEY]);
    expect(stored.version).toBe(SAVE_VERSION);
    expect(stored.economy).toEqual(defaultEconomy());
    expect(stored.profile.playerId).toBe('player-0001-abcdef');
  });

  it('v2 переводится в v3 (boltsEarned → boltsBonus), язык — только из известных', () => {
    const d = migrate({ ...emptySave(), version: 2, economy: { coinsEarned: 7, boltsEarned: 2 }, progress: { language: 'uk' } });
    expect(d.economy).toMatchObject({ coinsEarned: 7, boltsBonus: 2 });
    expect(d.progress.language).toBe('uk');
    expect(migrate({ version: 2, progress: { language: 'xx' } }).progress.language).toBe('');
  });
});

describe('слияние с облаком Supabase', () => {
  beforeEach(() => SaveService.setBackend(memoryBackend()));

  it('облако: валюты сливаются максимумом, язык и звук — с устройства', () => {
    const local = emptySave();
    local.economy = { ...defaultEconomy(), coinsEarned: 40, coinsSpent: 10 };
    local.progress.language = 'en';
    const cloudSave = emptySave();
    cloudSave.economy = { ...defaultEconomy(), coinsEarned: 25, coinsSpent: 20, boltsBonus: 3 };
    cloudSave.progress.language = 'uk';
    const m = mergeSaves(local, toCloudPayload(cloudSave));
    expect(m.economy).toMatchObject({ coinsEarned: 40, coinsSpent: 20, boltsBonus: 3 });
    expect(m.progress.language).toBe('en');
    expect(toCloudPayload(m).economy).toEqual(m.economy);
  });

  it('облако v1 без экономики — экономика с устройства, ничего не теряется', () => {
    const local = emptySave();
    local.economy = { ...defaultEconomy(), boltsBonus: 6, boltsSpent: 2 };
    const old: CloudPayload = { version: 1, profile: emptySave().profile, progress: emptySave().progress };
    expect(mergeSaves(local, old).economy).toEqual(local.economy);
  });
});

describe('прокачка бустеров', () => {
  it('покупка — по уровням, траты считаются из уровней, до конца прокачки', async () => {
    const { buyUpgrade, upgradePrice, upgradeValue, upgradesCoins, boostersOf, defaultEconomy, balance } = await import('../src/core/economy');
    let e = { ...defaultEconomy(), coinsEarned: 1000 };
    expect(boostersOf(e)).toEqual({ magnets: 1, spare: 0, keys: 0 });
    expect(upgradePrice(e, 'shelf')).toBe(120);
    const a = buyUpgrade(e, 'shelf');
    if (typeof a === 'string') throw new Error(a);
    e = a;
    expect(upgradeValue(e, 'shelf')).toBe(1);
    expect(balance(e, 'coins')).toBe(880);
    const b = buyUpgrade(e, 'shelf');
    if (typeof b === 'string') throw new Error(b);
    expect(buyUpgrade(b, 'shelf')).toBe('maxed');
    expect(upgradesCoins(b.upgrades)).toBe(470);
    expect(buyUpgrade({ ...defaultEconomy(), coinsEarned: 10 }, 'key')).toBe('notEnoughCoins');
  });

  it('слияние устройств: уровень — максимум, монеты не удваиваются', async () => {
    const { mergeEconomy, normalizeEconomy, balance } = await import('../src/core/economy');
    const a = normalizeEconomy({ coinsEarned: 1000, upgrades: { shelf: 1, magnet: 9 } });
    expect(a.upgrades).toEqual({ magnet: 2, shelf: 1, key: 0 });
    const b = normalizeEconomy({ coinsEarned: 1000, upgrades: { shelf: 2 } });
    const m = mergeEconomy(a, b);
    expect(m.upgrades).toEqual({ magnet: 2, shelf: 2, key: 0 });
    expect(balance(m, 'coins')).toBe(1000 - 120 - 350 - 150 - 380);
  });
});

describe('подсказки', () => {
  it('3 бесплатные в день, потом запас; новый день — снова 3; покупка за 30 монет', async () => {
    const { defaultEconomy, useHint, hintsAvailable, freeHintsLeft, buyHint, balance, HINT_PRICE } = await import('../src/core/economy');
    let e = defaultEconomy();
    const d1 = '2026-12-12';
    expect(hintsAvailable(e, d1)).toBe(6);
    const from: string[] = [];
    for (let i = 0; i < 6; i++) {
      const r = useHint(e, d1)!;
      from.push(r.from);
      e = r.e;
    }
    expect(from).toEqual(['free', 'free', 'free', 'bank', 'bank', 'bank']);
    expect(useHint(e, d1)).toBeNull();
    expect(freeHintsLeft(e, '2026-12-13')).toBe(3);
    expect(buyHint(e)).toBeNull(); // монет нет
    const rich = buyHint({ ...e, coinsEarned: 100 })!;
    expect(rich.hints.bank).toBe(1);
    expect(balance(rich, 'coins')).toBe(100 - HINT_PRICE);
  });

  it('старое сохранение получает запас 3; слияние — запас максимум, бесплатные — по более позднему дню', async () => {
    const { normalizeEconomy, mergeEconomy } = await import('../src/core/economy');
    expect(normalizeEconomy({ coinsEarned: 5 }).hints).toEqual({ bank: 3, freeDay: '', freeUsed: 0 });
    const a = normalizeEconomy({ hints: { bank: 1, freeDay: '2026-12-12', freeUsed: 3 } });
    const b = normalizeEconomy({ hints: { bank: 4, freeDay: '2026-12-11', freeUsed: 1 } });
    expect(mergeEconomy(a, b).hints).toEqual({ bank: 4, freeDay: '2026-12-12', freeUsed: 3 });
    const c = normalizeEconomy({ hints: { bank: 0, freeDay: '2026-12-12', freeUsed: 1 } });
    expect(mergeEconomy(c, a).hints.freeUsed).toBe(3);
  });
});
