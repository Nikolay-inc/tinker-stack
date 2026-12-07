import { beforeEach, describe, expect, it } from 'vitest';
import { emptySave, memoryBackend, migrate, SaveService } from '../src/save/SaveService';
import { markAccountAsked, shouldAskForAccount } from '../src/cloud/prompt';
import { mergeSaves, toCloudPayload } from '../src/cloud/merge';

const won = () => {
  const d = emptySave();
  d.progress.stars = { 1: 3, 6: 2 };
  return d;
};

describe('предложение войти после победы на уровне 6', () => {
  beforeEach(() => SaveService.setBackend(memoryBackend()));

  it('до первой победы — не предлагаем', () => {
    expect(shouldAskForAccount(emptySave(), { signedIn: false, configured: true })).toBe(false);
  });

  it('после победы на уровне 6 гостю — предлагаем; после уровней 1–5 — ещё нет', () => {
    expect(shouldAskForAccount(won(), { signedIn: false, configured: true })).toBe(true);
    const early = emptySave();
    early.progress.stars = { 1: 3, 2: 3, 5: 1 };
    expect(shouldAskForAccount(early, { signedIn: false, configured: true })).toBe(false);
  });

  it('вошедшему игроку и без настроенного сервера — нет', () => {
    expect(shouldAskForAccount(won(), { signedIn: true, configured: true })).toBe(false);
    expect(shouldAskForAccount(won(), { signedIn: false, configured: false })).toBe(false);
  });

  it('один раз: после показа больше не предлагаем, событие в логе', () => {
    SaveService.update((d) => (d.progress.stars = { 6: 2 }));
    expect(shouldAskForAccount(SaveService.load(), { signedIn: false, configured: true })).toBe(true);
    markAccountAsked();
    const d = SaveService.load();
    expect(d.profile.accountAsked).toBe(true);
    expect(d.log.at(-1)?.ev).toBe('account_prompt');
    expect(shouldAskForAccount(d, { signedIn: false, configured: true })).toBe(false);
  });

  it('флаг читается из старых сохранений и не теряется при слиянии с облаком', () => {
    expect(migrate({ version: 1, profile: { playerId: 'p-123456789' } }).profile.accountAsked).toBe(false);
    const local = won();
    local.profile.accountAsked = true;
    expect(mergeSaves(local, toCloudPayload(emptySave())).profile.accountAsked).toBe(true);
  });
});
