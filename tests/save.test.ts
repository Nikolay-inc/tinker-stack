import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localStorageBackend, memoryBackend, migrate, SAVE_KEY, SAVE_VERSION, SaveService, type SaveBackend } from '../src/save/SaveService';
import { logEvent, lossStreak, progressSummary, recordLoss, recordSkip, recordWin, startAttempt, statsText, summarize } from '../src/storage';
import { setLocale, t } from '../src/i18n';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('SaveService', () => {
  let mem: ReturnType<typeof memoryBackend>;
  beforeEach(() => {
    mem = memoryBackend();
    SaveService.setBackend(mem);
  });

  it('новый игрок: версия, UUID и сразу сохранение', () => {
    const d = SaveService.load();
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.profile.playerId).toMatch(UUID);
    expect(JSON.parse(mem.dump()[SAVE_KEY]).profile.playerId).toBe(d.profile.playerId);
  });

  it('playerId постоянный между загрузками и после сброса', () => {
    const id = SaveService.load().profile.playerId;
    SaveService.setBackend(mem); // «перезапуск» — кэш сброшен, читаем из хранилища
    expect(SaveService.load().profile.playerId).toBe(id);
    startAttempt(1);
    SaveService.reset();
    expect(SaveService.load().profile.playerId).toBe(id);
    expect(SaveService.load().progress.attempts).toEqual({});
  });

  it('битые данные не роняют игру', () => {
    SaveService.setBackend(memoryBackend({ [SAVE_KEY]: '{oops' }));
    expect(SaveService.load().progress.unlocked).toBe(1);
    expect(migrate({ version: 1, progress: { unlocked: 'x', stars: [] }, log: [{ nope: 1 }, { ev: 'win', t: 'x' }] }).log).toHaveLength(1);
  });

  it('хранилище бросает исключения (приватный режим) — игра работает в памяти', () => {
    const broken: SaveBackend = {
      read: () => {
        throw new Error('SecurityError');
      },
      write: () => {
        throw new Error('QuotaExceededError');
      },
      remove: () => {
        throw new Error('SecurityError');
      },
    };
    // Обёртка localStorageBackend ловит исключения сама; проверяем её на «сломанном» localStorage.
    const ls = globalThis.localStorage;
    vi.stubGlobal('localStorage', { getItem: broken.read, setItem: broken.write, removeItem: broken.remove });
    expect(localStorageBackend.read('x')).toBeNull();
    expect(() => localStorageBackend.write('x', '1')).not.toThrow();
    expect(() => localStorageBackend.remove('x')).not.toThrow();
    SaveService.setBackend(localStorageBackend);
    expect(() => startAttempt(3)).not.toThrow();
    expect(SaveService.load().progress.attempts[3]).toBe(1);
    vi.stubGlobal('localStorage', ls);
  });

  it('без localStorage вообще (node) — тоже без ошибок', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(localStorageBackend.read('x')).toBeNull();
    expect(() => localStorageBackend.write('x', '1')).not.toThrow();
  });

  afterEach(() => vi.unstubAllGlobals());
});

describe('прогресс и лог', () => {
  beforeEach(() => SaveService.setBackend(memoryBackend()));

  it('попытки, победа, серия поражений, пропуск', () => {
    expect(startAttempt(2)).toBe(1);
    expect(startAttempt(2)).toBe(2);
    expect(recordLoss(2)).toBe(1);
    expect(recordLoss(2)).toBe(2);
    expect(lossStreak(2)).toBe(2);
    recordWin(2, 2, 10);
    expect(lossStreak(2)).toBe(0);
    const p = SaveService.load().progress;
    expect(p.unlocked).toBe(3);
    expect(p.stars[2]).toBe(2);
    recordSkip(3, 10);
    expect(SaveService.load().progress.unlocked).toBe(4);
    expect(SaveService.load().progress.skipped[3]).toBe(true);
  });

  it('сводка и текст для «Скопировать»', () => {
    logEvent({ ev: 'session' });
    startAttempt(1);
    logEvent({ ev: 'hint_used', level: 1 });
    logEvent({ ev: 'lose', level: 1, attempt: 1, ms: 30000, moves: 9, limit: 9, reason: 'moves', streak: 1 });
    startAttempt(1);
    logEvent({ ev: 'win', level: 1, attempt: 2, ms: 45000, moves: 7, stars: 3, undos: 1 });
    recordWin(1, 3, 10);
    const [row] = summarize(SaveService.load().log, 10);
    expect(row).toMatchObject({ attempts: 2, wins: 1, losses: 1, hints: 1, bestStars: 3, firstWinAttempt: 2, timeMs: 75000 });
    expect(SaveService.load().profile.hintsUsed).toBe(1);
    const txt = statsText(10, 'test-agent');
    expect(txt).toContain('Пройдено уровней: 1 из 10');
    expect(txt).toContain(SaveService.load().profile.playerId);
    expect(txt).toContain('попытка 2');
    expect(txt).toMatch(/проигран ур1 #1 0:30 ходов 9\/9 ходы кончились серия 1/);
    expect(txt).toMatch(/пройден ур1 #2 0:45 3★ ходов 7 отмен 1/);
  });

  it('сводка — из прогресса: пустой лог и 9 пройденных уровней дают «Пройдено: 9 из N»', () => {
    SaveService.update((d) => {
      d.log = [];
      for (let i = 1; i <= 9; i++) d.progress.stars[i] = i % 3 === 0 ? 2 : 3;
      d.progress.skipped[10] = true;
    });
    const p = SaveService.load().progress;
    const sum = progressSummary(p, 30);
    expect(sum).toEqual({ passed: 9, stars: 24, maxStars: 90, skipped: 1 });
    setLocale('ru');
    expect(t('stats_passed', { n: sum.passed, total: 30 })).toBe('Пройдено: 9 из 30');
    expect(statsText(30, 'test')).toContain('Пройдено уровней: 9 из 30');
    const rows = summarize([], 30, p);
    expect(rows[0]).toMatchObject({ bestStars: 3, attempts: 0 });
    expect(rows[9].skipped).toBe(true);
  });
});
