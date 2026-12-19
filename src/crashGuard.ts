// Защита от цикла перезагрузок (сборка 62, iOS). Если система выгружает страницу (WebView) при входе на экран —
// например, не хватило памяти, — приложение загружается заново, сохранение ведёт на тот же экран, и игрок застревает
// в кругу «загрузка → чёрный экран → загрузка». Поэтому перед тяжёлым экраном пишем отметку «вхожу в X», а когда
// экран спокойно проработал несколько секунд, — стираем. Отметка осталась при запуске — прошлый запуск умер
// на этом экране: ведём игрока на безопасный экран (уровень), со второго раза подряд — ещё и графика в коде
// (без картинок памяти нужно в разы меньше).

export const GUARD_KEY = 'tinker-stack.guard';
/** Сколько экран должен проработать, чтобы считаться «вошли благополучно». */
export const SETTLE_MS = 4000;
/** Отметка старше — не считается падением (приложение могли свернуть и выгрузить позже). */
export const STALE_MS = 60_000;

export interface GuardRecord {
  /** Экран, в который вошли и ещё не отметили «всё хорошо», или null. */
  entering: string | null;
  /** Когда вошли (мс). */
  at: number;
  /** Сколько раз подряд падали на каждом экране. */
  crashes: Record<string, number>;
}

export interface BootPlan {
  /** На каком экране упал прошлый запуск (null — не падал). */
  crashedIn: string | null;
  /** Сколько раз подряд на нём падали. */
  count: number;
  /** Не вести на этот экран сразу — открыть уровень. */
  safeStart: boolean;
  /** Отключить картинки на этот запуск. */
  codeArt: boolean;
}

export const emptyRecord = (): GuardRecord => ({ entering: null, at: 0, crashes: {} });

export function parseRecord(raw: string | null): GuardRecord {
  if (!raw) return emptyRecord();
  try {
    const r = JSON.parse(raw) as Partial<GuardRecord>;
    const crashes: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.crashes ?? {})) if (typeof v === 'number' && v > 0) crashes[k] = Math.floor(v);
    return { entering: typeof r.entering === 'string' ? r.entering : null, at: Number(r.at) || 0, crashes };
  } catch {
    return emptyRecord();
  }
}

/** Запуск: что делать по отметке прошлого запуска. Возвращает и новую запись (отметка снята, счётчик учтён). */
export function planBoot(rec: GuardRecord, now: number): { plan: BootPlan; next: GuardRecord } {
  const crashedIn = rec.entering && now - rec.at >= 0 && now - rec.at < STALE_MS ? rec.entering : null;
  const crashes = { ...rec.crashes };
  if (crashedIn) crashes[crashedIn] = (crashes[crashedIn] ?? 0) + 1;
  const count = crashedIn ? crashes[crashedIn] : 0;
  // Без картинок — со второго падения подряд на том же экране (один раз могли просто закрыть приложение).
  const codeArt = !!crashedIn && count >= 2;
  const safeStart = !!crashedIn && crashedIn !== 'Game';
  return { plan: { crashedIn, count, safeStart, codeArt }, next: { entering: null, at: 0, crashes } };
}

/** Вход в экран: отметка «вхожу». */
export const enterScene = (rec: GuardRecord, key: string, now: number): GuardRecord => ({ ...rec, entering: key, at: now });

/** Экран проработал SETTLE_MS: отметку снять, счётчик падений этого экрана — обнулить. */
export function settleScene(rec: GuardRecord, key: string): GuardRecord {
  if (rec.entering !== key && !rec.crashes[key]) return rec;
  const crashes = { ...rec.crashes };
  delete crashes[key];
  return { entering: rec.entering === key ? null : rec.entering, at: rec.entering === key ? 0 : rec.at, crashes };
}

// ---------------------------------------------------------------------------
// Поверх localStorage (в приложении — хранилище WebView: пишется сразу, Preferences асинхронны и не успеют).

function read(): GuardRecord {
  try {
    return parseRecord(localStorage.getItem(GUARD_KEY));
  } catch {
    return emptyRecord();
  }
}

function write(rec: GuardRecord) {
  try {
    localStorage.setItem(GUARD_KEY, JSON.stringify(rec));
  } catch {
    // Без хранилища защита не работает — игра идёт как обычно.
  }
}

/** При запуске: план и снятая отметка. */
export function bootGuard(now = Date.now()): BootPlan {
  const { plan, next } = planBoot(read(), now);
  write(next);
  return plan;
}

export const markEnter = (key: string, now = Date.now()) => write(enterScene(read(), key, now));
export const markSettled = (key: string) => write(settleScene(read(), key));
