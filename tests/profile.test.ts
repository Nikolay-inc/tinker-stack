import { beforeEach, describe, expect, it } from 'vitest';
import { AVATARS, isAvatarUnlocked } from '../src/core/avatars';
import { mergeSaves, toCloudPayload } from '../src/cloud/merge';
import { buildFeedback } from '../src/feedback';
import { ASK_NAME_AFTER_LEVEL, nextPlayDay, sanitizeName, setAvatar, setName, shouldAskName, skipName } from '../src/profile';
import { emptySave, memoryBackend, migrate, SAVE_VERSION, SaveService } from '../src/save/SaveService';

beforeEach(() => SaveService.setBackend(memoryBackend()));

describe('профиль (этап 9.1)', () => {
  it('имя: пробелы и управляющие символы убираются, длина до 16, пустое — null', () => {
    expect(sanitizeName('  Коля   Енотов ')).toBe('Коля Енотов');
    expect(sanitizeName('a\u0007b')).toBe('ab');
    expect(sanitizeName('   ')).toBeNull();
    expect(sanitizeName('x'.repeat(40))).toHaveLength(16);
  });

  it('имя спрашиваем один раз, после уровня 3; пропуск тоже считается', () => {
    expect(ASK_NAME_AFTER_LEVEL).toBe(3);
    expect(shouldAskName(2)).toBe(false);
    expect(shouldAskName(3)).toBe(true);
    skipName();
    expect(shouldAskName(4)).toBe(false);
    setName('  Механик Вася ');
    expect(SaveService.load().profile.name).toBe('Механик Вася');
  });

  it('аватар: первые 4 открыты сразу, остальные — за звёзды', () => {
    expect(AVATARS.filter((a) => isAvatarUnlocked(a.id, 0))).toHaveLength(4);
    expect(setAvatar(2)).toBe(true);
    expect(SaveService.load().profile.avatar).toBe(2);
    expect(setAvatar(5)).toBe(false);
    expect(setAvatar(99)).toBe(false);
  });

  it('серия дней: вчера играл — +1, сегодня уже отмечен — без изменений, пропуск — с 1', () => {
    const p0 = { dayStreak: 0, bestDayStreak: 0, lastPlayDay: '' };
    const p1 = nextPlayDay(p0, '2026-12-01');
    expect(p1).toEqual({ dayStreak: 1, bestDayStreak: 1, lastPlayDay: '2026-12-01' });
    const p2 = nextPlayDay(p1, '2026-12-02');
    expect(p2.dayStreak).toBe(2);
    expect(nextPlayDay(p2, '2026-12-02')).toEqual(p2);
    const p3 = nextPlayDay(p2, '2026-12-05');
    expect(p3).toEqual({ dayStreak: 1, bestDayStreak: 2, lastPlayDay: '2026-12-05' });
    // Через границу месяца и года.
    expect(nextPlayDay({ dayStreak: 3, bestDayStreak: 3, lastPlayDay: '2026-12-31' }, '2027-01-01').dayStreak).toBe(4);
  });

  it('миграция v6 → v7: имя, аватар, серия и громкость — по умолчанию, прогресс цел', () => {
    const old = { version: 6, profile: { playerId: '11111111-2222-4333-8444-555555555555', createdAt: '2026-01-01', hintsUsed: 2, accountAsked: true, tipsSeen: ['tabs'] }, progress: { unlocked: 5, stars: { 1: 3 }, attempts: {}, lossStreak: {}, skipped: {}, muted: true, language: 'en' }, economy: {}, log: [] };
    const d = migrate(old);
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.profile).toMatchObject({ playerId: '11111111-2222-4333-8444-555555555555', name: null, nameAsked: false, avatar: 0, dayStreak: 0, lastPlayDay: '' });
    expect(d.progress).toMatchObject({ unlocked: 5, muted: true, musicOn: true, musicVolume: 0.6, sfxVolume: 1, language: 'en' });
    // Мусор отбрасывается.
    const bad = migrate({ ...old, version: 7, profile: { ...old.profile, avatar: -1, name: 5, lastPlayDay: 'вчера' }, progress: { ...old.progress, sfxVolume: 7 } });
    expect(bad.profile).toMatchObject({ avatar: 0, name: null, lastPlayDay: '' });
    expect(bad.progress.sfxVolume).toBe(1);
  });

  it('слияние с облаком: имя с устройства, если выбрано здесь; серия — по более позднему дню; громкость — с устройства', () => {
    const local = emptySave();
    local.profile = { ...local.profile, name: null, nameAsked: false, avatar: 0, dayStreak: 1, bestDayStreak: 1, lastPlayDay: '2026-12-10' };
    local.progress.sfxVolume = 0.3;
    const cloud = emptySave();
    cloud.profile = { ...cloud.profile, name: 'Облако', nameAsked: true, avatar: 3, dayStreak: 5, bestDayStreak: 9, lastPlayDay: '2026-12-09' };
    cloud.progress.sfxVolume = 0.9;
    const m = mergeSaves(local, toCloudPayload(cloud));
    expect(m.profile).toMatchObject({ name: 'Облако', nameAsked: true, avatar: 3, dayStreak: 1, bestDayStreak: 9, lastPlayDay: '2026-12-10' });
    expect(m.progress.sfxVolume).toBe(0.3);
    local.profile = { ...local.profile, name: 'Тут', nameAsked: true, avatar: 1 };
    expect(mergeSaves(local, toCloudPayload(cloud)).profile).toMatchObject({ name: 'Тут', avatar: 1 });
  });

  it('письмо в поддержку: версия, ID, начало статистики; длинная — обрезана', () => {
    const fb = buildFeedback('help@example.com', 'x'.repeat(3000), { version: '0.1.0', build: 12, playerId: 'abc', device: 'UA' });
    expect(fb.url.startsWith('mailto:help@example.com?subject=')).toBe(true);
    expect(fb.body).toContain('abc');
    expect(fb.full.length).toBeGreaterThan(fb.body.length);
    expect(fb.body.length).toBeLessThan(2000);
  });
});
