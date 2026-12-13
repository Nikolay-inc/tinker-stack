// Профиль игрока поверх SaveService (этап 9.1, по образцу profile.ts Glowtrail): имя, аватар, серия дней
// и сводка для вкладки «Профиль».

import { AVATARS, isAvatarUnlocked } from './core/avatars';
import { localDay } from './core/economy';
import { t } from './i18n';
import { SaveService, type Profile, type Progress } from './save/SaveService';

/** Имя по умолчанию («Механик») — по языку интерфейса. */
export const defaultName = () => t('default_name');
export const NAME_MAX = 16;
/** После победы на каком уровне спрашиваем имя. */
export const ASK_NAME_AFTER_LEVEL = 3;

export function getProfile(): Profile {
  return SaveService.load().profile;
}

export function displayName(p: Profile = getProfile()): string {
  return p.name ?? defaultName();
}

/** Обрезает пробелы и управляющие символы, ограничивает длину. Пустое имя → null («Механик»). */
export function sanitizeName(raw: string): string | null {
  // eslint-disable-next-line no-control-regex
  const clean = [...raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
  return clean ? clean : null;
}

export function setName(raw: string) {
  SaveService.update((d) => {
    d.profile.name = sanitizeName(raw);
    d.profile.nameAsked = true;
  });
}

export function skipName() {
  SaveService.update((d) => {
    d.profile.nameAsked = true;
  });
}

export function totalStars(progress: Progress = SaveService.load().progress): number {
  return Object.values(progress.stars).reduce((s, n) => s + (n ?? 0), 0);
}

export function levelsPassed(progress: Progress = SaveService.load().progress): number {
  return Object.values(progress.stars).filter((n) => n > 0).length;
}

/** Редкие еноты, полученные не за звёзды (календарь). */
export const ownedSkins = (): number[] => SaveService.load().economy.skins;

/** Выбрать аватар; закрытый (не хватает звёзд, редкий не получен) — нельзя. */
export function setAvatar(id: number): boolean {
  if (!AVATARS.some((a) => a.id === id) || !isAvatarUnlocked(id, totalStars(), ownedSkins())) return false;
  SaveService.update((d) => {
    d.profile.avatar = id;
  });
  return true;
}

/** Нужно ли спросить имя после победы на этом уровне. */
export function shouldAskName(levelId: number, p: Profile = getProfile()): boolean {
  return !p.nameAsked && levelId >= ASK_NAME_AFTER_LEVEL;
}

function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** Следующий профиль после дня игры: вчера играл — серия +1, сегодня уже отмечен — без изменений, пропуск — с 1. */
export function nextPlayDay(p: Pick<Profile, 'dayStreak' | 'bestDayStreak' | 'lastPlayDay'>, today: string) {
  if (p.lastPlayDay === today) return { ...p };
  const gap = p.lastPlayDay ? daysBetween(p.lastPlayDay, today) : Infinity;
  const dayStreak = gap === 1 ? p.dayStreak + 1 : 1;
  return { dayStreak, bestDayStreak: Math.max(p.bestDayStreak, dayStreak), lastPlayDay: today };
}

/** Отметить день игры (при запуске). */
export function recordPlayDay(now: Date = new Date()): Profile {
  return SaveService.update((d) => {
    Object.assign(d.profile, nextPlayDay(d.profile, localDay(now)));
  }).profile;
}
