// Защита от цикла перезагрузок (сборка 62, iOS). Если система выгружает страницу (WebView) при входе на экран —
// например, не хватило памяти, — приложение загружается заново, сохранение ведёт на тот же экран, и игрок застревает
// в кругу «загрузка → чёрный экран → загрузка». Поэтому перед тяжёлым экраном пишем отметку «вхожу в X», а когда
// экран спокойно проработал несколько секунд, — стираем. Отметка осталась при запуске — прошлый запуск умер на этом
// экране. Игра всё равно открывается как обычно — трасса с картинками (мастерскую, магазин и прочее сама не открывает),
// кроме двух случаев (сборка 64): упала сама трасса — открываем текущий уровень; дважды подряд упала загрузка
// картинок — этот один запуск без картинок. Любой экран, спокойно проработавший SETTLE_MS, сбрасывает счётчики.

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
  /** Не открывать трассу — упала она: сразу текущий уровень. */
  safeStart: boolean;
  /** Этот запуск — без картинок: дважды подряд упала их загрузка. */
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
  // Падения подряд — только на одном экране: упали на другом — счёт заново.
  const count = crashedIn ? (rec.crashes[crashedIn] ?? 0) + 1 : 0;
  // Без картинок — только если падает сама загрузка картинок, со второго раза подряд (один раз могли просто закрыть
  // приложение) и на один запуск: следующий снова пробует картинки.
  const codeArt = crashedIn === 'Preload' && count >= 2;
  const crashes: Record<string, number> = crashedIn && !codeArt ? { [crashedIn]: count } : {};
  return { plan: { crashedIn, count, safeStart: crashedIn === 'Menu', codeArt }, next: { entering: null, at: 0, crashes } };
}

/** Вход в экран: отметка «вхожу». */
export const enterScene = (rec: GuardRecord, key: string, now: number): GuardRecord => ({ ...rec, entering: key, at: now });

/** Экран проработал SETTLE_MS — запуск удачный: отметку этого экрана снять, счётчики падений — обнулить. */
export function settleScene(rec: GuardRecord, key: string): GuardRecord {
  const mine = rec.entering === key;
  if (!mine && Object.keys(rec.crashes).length === 0) return rec;
  return { entering: mine ? null : rec.entering, at: mine ? 0 : rec.at, crashes: {} };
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
