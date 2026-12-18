// Приложение Android (этапы 10А.2–10А.3): сохранение в Preferences, «Назад», вибрация, политика конфиденциальности.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { privacyUrl, SUPPORT_EMAIL, termsUrl } from '../src/feedback';
import { SITE_PAGES, sitePages } from '../scripts/sitePages';
import { LEGAL_URL } from '../src/platform';
import { backAction, openWindows, popBack, pushBack } from '../src/backNav';
import { haptics, isVibrationOn, setVibration, WEB_PATTERNS } from '../src/haptics';
import { createPreferencesBackend, type PrefsApi } from '../src/save/preferencesBackend';
import { memoryBackend, SAVE_KEY, SaveService } from '../src/save/SaveService';

/** Заглушка Preferences: «диск» — обычный объект. */
function fakePrefs(initial: Record<string, string> = {}) {
  const disk: Record<string, string> = { ...initial };
  const calls: string[] = [];
  const api: PrefsApi = {
    get: async ({ key }) => ({ value: key in disk ? disk[key] : null }),
    set: async ({ key, value }) => {
      calls.push(`set:${key}`);
      disk[key] = value;
    },
    remove: async ({ key }) => {
      calls.push(`remove:${key}`);
      delete disk[key];
    },
  };
  return { api, disk, calls };
}

const saveWith = (unlocked: number) => JSON.stringify({ version: 10, profile: {}, progress: { unlocked, stars: { 1: 3 } }, log: [] });

describe('Preferences — хранилище сохранения в приложении', () => {
  afterEach(() => SaveService.setBackend(memoryBackend()));

  it('при запуске читает сохранение с диска', async () => {
    const { api } = fakePrefs({ [SAVE_KEY]: saveWith(7) });
    SaveService.setBackend(await createPreferencesBackend(api));
    expect(SaveService.load().progress.unlocked).toBe(7);
    expect(SaveService.load().progress.stars).toEqual({ 1: 3 });
  });

  it('несколько изменений подряд — одна запись; flush пишет сразу', async () => {
    const { api, disk, calls } = fakePrefs({ [SAVE_KEY]: saveWith(2) });
    SaveService.setBackend(await createPreferencesBackend(api, { delayMs: 10_000 }));
    SaveService.load();
    calls.length = 0;
    SaveService.update((d) => void (d.progress.attempts[1] = 2));
    SaveService.update((d) => void (d.progress.attempts[1] = 3));
    expect(calls).toEqual([]); // ещё не записано
    await SaveService.flush();
    expect(calls).toEqual([`set:${SAVE_KEY}`]);
    expect(JSON.parse(disk[SAVE_KEY]).progress.attempts[1]).toBe(3);
  });

  it('записывает сама через задержку', async () => {
    vi.useFakeTimers();
    try {
      const { api, disk } = fakePrefs();
      SaveService.setBackend(await createPreferencesBackend(api, { delayMs: 400 }));
      SaveService.update((d) => void (d.progress.attempts[1] = 4));
      await vi.advanceTimersByTimeAsync(450);
      expect(JSON.parse(disk[SAVE_KEY]).progress.attempts[1]).toBe(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it('первый запуск приложения: переносит прогресс из localStorage WebView', async () => {
    const save = saveWith(9);
    const { api, disk } = fakePrefs();
    const legacy = { getItem: (k: string) => (k === SAVE_KEY ? save : null) };
    SaveService.setBackend(await createPreferencesBackend(api, { legacyLocalStorage: legacy }));
    expect(SaveService.load().progress.unlocked).toBe(9);
    expect(disk[SAVE_KEY]).toBeDefined();
  });

  it('если в Preferences уже есть сохранение — localStorage не трогаем', async () => {
    const { api } = fakePrefs({ [SAVE_KEY]: saveWith(2) });
    SaveService.setBackend(await createPreferencesBackend(api, { legacyLocalStorage: { getItem: () => saveWith(9) } }));
    expect(SaveService.load().progress.unlocked).toBe(2);
  });

  it('localStorage бросает — запуск не падает', async () => {
    const { api } = fakePrefs();
    const legacy = {
      getItem: () => {
        throw new Error('denied');
      },
    };
    SaveService.setBackend(await createPreferencesBackend(api, { legacyLocalStorage: legacy }));
    expect(SaveService.load().progress.unlocked).toBe(1);
  });
});

describe('«Назад» на Android', () => {
  it('окно → экран → трасса → «Выйти?»', () => {
    expect(backAction(['Menu'], 1, false)).toEqual({ kind: 'window' });
    expect(backAction(['Menu'], 0, true)).toEqual({ kind: 'html' });
    expect(backAction(['Game', 'Rules'], 0, false)).toEqual({ kind: 'rules' });
    expect(backAction(['Game'], 0, false)).toEqual({ kind: 'level' });
    expect(backAction(['Workshop'], 0, false)).toEqual({ kind: 'go', scene: 'Menu' });
    expect(backAction(['Shop'], 0, false)).toEqual({ kind: 'go', scene: 'Menu' });
    expect(backAction(['Profile'], 0, false)).toEqual({ kind: 'go', scene: 'Menu' });
    expect(backAction(['Stats'], 0, false)).toEqual({ kind: 'go', scene: 'Profile' });
    expect(backAction(['Menu'], 0, false)).toEqual({ kind: 'exit' });
    expect(backAction(['ScrapyardIntro'], 0, false)).toEqual({ kind: 'ignore' });
    expect(backAction(['FactoryIntro'], 0, false)).toEqual({ kind: 'ignore' });
    expect(backAction(['Boot'], 0, false)).toEqual({ kind: 'ignore' });
    expect(backAction(['Preload'], 0, false)).toEqual({ kind: 'ignore' });
  });

  it('окна закрываются сверху вниз, снятое окно не закрывается', () => {
    const closed: string[] = [];
    const offA = pushBack(() => closed.push('a'));
    const offB = pushBack(() => closed.push('b'));
    pushBack(() => closed.push('c'))();
    expect(openWindows()).toBe(2);
    expect(popBack()).toBe(true);
    expect(closed).toEqual(['b']);
    offB();
    offA();
    expect(openWindows()).toBe(0);
    expect(popBack()).toBe(false);
  });
});

describe('Вибрация', () => {
  let vibrate: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    SaveService.setBackend(memoryBackend());
    vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('по умолчанию включена; в браузере — шаблоны navigator.vibrate', () => {
    expect(isVibrationOn()).toBe(true);
    haptics.place();
    haptics.merge();
    haptics.error();
    haptics.win();
    expect(vibrate.mock.calls.map((c) => c[0])).toEqual([WEB_PATTERNS.place, WEB_PATTERNS.merge, WEB_PATTERNS.error, WEB_PATTERNS.win]);
  });

  it('выключатель: настройка сохраняется, вибрации больше нет', () => {
    setVibration(false);
    expect(SaveService.load().progress.vibration).toBe(false);
    haptics.place();
    haptics.win();
    expect(vibrate).not.toHaveBeenCalled();
    setVibration(true);
    expect(vibrate).toHaveBeenCalledTimes(1); // короткий отклик, что включилось
  });

  it('ход короче ошибки, ошибка короче победы', () => {
    const len = (p: number | number[]) => (Array.isArray(p) ? p.reduce((a, b) => a + b, 0) : p);
    expect(len(WEB_PATTERNS.place)).toBeLessThan(len(WEB_PATTERNS.error));
    expect(len(WEB_PATTERNS.error)).toBeLessThan(len(WEB_PATTERNS.win));
  });
});

describe('Политика конфиденциальности и поддержка (этап 10А.3)', () => {
  const html = readFileSync('site/privacy.html', 'utf8');

  it('на странице — почта поддержки игры, разделы RU и EN, удаление аккаунта', () => {
    expect(html).toContain(`mailto:${SUPPORT_EMAIL}`);
    expect(html).toContain('id="ru"');
    expect(html).toContain('id="en"');
    expect(html).toContain('id="delete"');
    expect(html).toMatch(/Удалить аккаунт/);
    expect(html).toMatch(/Delete account/);
  });

  it('реклама и покупки описаны (AdMob, RevenueCat, Google Play, согласие), аналитики и отчётов об ошибках нет', () => {
    for (const w of ['AdMob', 'RevenueCat', 'Настройки рекламы', 'Ad settings', 'рекламный ID', 'advertising ID', 'Аналитики и отчётов об ошибках нет', 'no analytics and no crash reporting']) expect(html).toContain(w);
    expect(html).not.toMatch(/нет рекламы, покупок|no ads, no purchases|Firebase|Sentry/);
  });

  it('в веб-версии политика открывается из своей сборки', () => {
    expect(privacyUrl()).toMatch(/privacy\.html$/);
  });
});

describe('Условия использования (страница terms.html)', () => {
  const html = readFileSync('site/terms.html', 'utf8');

  it('сборка кладёт privacy.html и terms.html рядом с игрой', () => {
    expect(SITE_PAGES).toEqual(expect.arrayContaining(['privacy', 'terms']));
    const files: { fileName: string; source: string }[] = [];
    const plugin = sitePages();
    (plugin.generateBundle as unknown as (this: unknown) => void).call({ emitFile: (f: { fileName: string; source: string }) => files.push(f) });
    const terms = files.find((f) => f.fileName === 'terms.html');
    expect(terms?.source).toContain(`mailto:${SUPPORT_EMAIL}`);
    expect(files.map((f) => f.fileName)).toContain('privacy.html');
  });

  it('три языка с якорями, разработчик, удаление аккаунта, ссылки на политику и обратно', () => {
    for (const id of ['id="ru"', 'id="en"', 'id="uk"', 'href="#ru"', 'href="#en"', 'href="#uk"']) expect(html).toContain(id);
    expect(html).toContain('Tinker Stack — условия использования');
    expect(html).toContain('Sever Games');
    expect(html).toContain('privacy.html#delete');
    expect(html).toMatch(/Удалить аккаунт/);
    expect(html).toMatch(/Delete account/);
    expect(html).toMatch(/Видалити акаунт/);
    expect(readFileSync('site/privacy.html', 'utf8')).toContain('terms.html');
    expect(html).not.toMatch(/Glowtrail|Lumo/);
  });

  it('товары и реклама — как в игре: «Без рекламы», «Стартовый набор», восстановление, AdMob', () => {
    for (const w of ['Без рекламы', 'Стартовый набор', 'Восстановить покупки', 'No Ads', 'Starter pack', 'Restore purchases', 'Без реклами', 'Стартовий набір', 'Відновити покупки', 'AdMob', '15']) expect(html).toContain(w);
  });

  it('адреса для магазинов — на сайте студии (LEGAL_URL), в чек-листе и текстах стора те же', () => {
    expect(LEGAL_URL).toBe('https://nikolay-inc.github.io/legal/tinker-stack/');
    const checklist = readFileSync('docs/release-checklist.md', 'utf8');
    expect(checklist).toContain(`${LEGAL_URL}terms.html`);
    expect(checklist).toContain(`${LEGAL_URL}privacy.html`);
    for (const lang of ['ru', 'en']) expect(readFileSync(`docs/store/${lang}.md`, 'utf8')).toContain(`${LEGAL_URL}terms.html`);
  });

  it('в веб-версии условия открываются из своей сборки', () => {
    expect(termsUrl()).toMatch(/terms\.html$/);
  });
});
