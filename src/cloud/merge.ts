// Облачное сохранение и слияние с локальным. Без сети и Supabase — чистые функции, покрыты тестами.
// В облако уходят профиль и прогресс; лог событий остаётся на устройстве (это аналитика плейтеста).

import { mergeEconomy, normalizeEconomy, type Economy } from '../core/economy';
import { SAVE_VERSION, type Profile, type Progress, type SaveData } from '../save/SaveService';

export interface CloudPayload {
  version: number;
  profile: Profile;
  progress: Progress;
  /** Нет у облачных сохранений v1 — тогда экономика берётся с устройства. */
  economy?: Economy;
}

export function toCloudPayload(save: SaveData): CloudPayload {
  return { version: SAVE_VERSION, profile: { ...save.profile }, progress: { ...save.progress }, economy: JSON.parse(JSON.stringify(save.economy)) as Economy };
}

function maxRecord(a: Record<number, number>, b: Record<number, number>): Record<number, number> {
  const out: Record<number, number> = { ...a };
  for (const [k, v] of Object.entries(b)) out[Number(k)] = Math.max(out[Number(k)] ?? 0, v ?? 0);
  return out;
}

/**
 * Сливает облачное сохранение аккаунта с локальным (например, гость поиграл, потом вошёл).
 * Прогресс никогда не теряется: звёзды, открытые уровни и попытки — максимум из двух.
 * playerId — из облака: это постоянный идентификатор аккаунта.
 */
export function mergeSaves(local: SaveData, cloud: CloudPayload | null): SaveData {
  if (!cloud) return local;
  const lp = local.progress;
  const cp = cloud.progress;
  const skipped: Record<number, boolean> = { ...cp.skipped, ...lp.skipped };
  const stars = maxRecord(lp.stars, cp.stars);
  // Пройденный уровень больше не «пропущен».
  for (const id of Object.keys(skipped)) if (stars[Number(id)]) delete skipped[Number(id)];
  const progress: Progress = {
    unlocked: Math.max(lp.unlocked, cp.unlocked),
    stars,
    attempts: maxRecord(lp.attempts, cp.attempts),
    lossStreak: { ...lp.lossStreak }, // серия поражений — про текущую игру на этом устройстве
    skipped,
    muted: lp.muted, // звук — настройка устройства
    musicOn: lp.musicOn,
    musicVolume: lp.musicVolume,
    sfxVolume: lp.sfxVolume,
    language: lp.language, // язык — тоже
    vibration: lp.vibration,
  };
  const l = local.profile;
  const c = cloud.profile;
  const profile: Profile = {
    playerId: c.playerId || l.playerId,
    createdAt: c.createdAt < l.createdAt ? c.createdAt : l.createdAt,
    hintsUsed: Math.max(l.hintsUsed, c.hintsUsed),
    accountAsked: l.accountAsked || c.accountAsked,
    tipsSeen: [...new Set([...l.tipsSeen, ...(c.tipsSeen ?? [])])],
    // Имя и аватар — с устройства, если игрок их выбрал здесь, иначе из облака.
    name: l.name ?? c.name ?? null,
    nameAsked: l.nameAsked || !!c.nameAsked,
    avatar: l.nameAsked || c.avatar === undefined ? l.avatar : c.avatar,
    // Серия дней — по более позднему дню игры.
    ...((c.lastPlayDay ?? '') > l.lastPlayDay ? { dayStreak: c.dayStreak ?? 0, lastPlayDay: c.lastPlayDay ?? '' } : { dayStreak: l.dayStreak, lastPlayDay: l.lastPlayDay }),
    bestDayStreak: Math.max(l.bestDayStreak, c.bestDayStreak ?? 0),
  };
  // Валюты: счётчики «заработано / потрачено» — максимум; облако v1 без раздела — экономика с устройства.
  const economy = mergeEconomy(normalizeEconomy(local.economy), cloud.economy ? normalizeEconomy(cloud.economy) : null);
  return { ...local, profile, progress, economy };
}

/** Есть ли у гостя что терять (чтобы предложить войти и не потерять прогресс). */
export function hasProgress(save: SaveData): boolean {
  return Object.keys(save.progress.stars).length > 0;
}
