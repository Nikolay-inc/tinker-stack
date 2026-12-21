// Прогресс, лог событий и сводка для экрана «Статистика» — поверх SaveService.

import { applyWin, localDay, type WinKind } from './core/economy';
import { SaveService, type LogEvent, type Progress } from './save/SaveService';

export type { EventType, LogEvent, Progress } from './save/SaveService';

export function loadProgress(): Progress {
  return SaveService.load().progress;
}

export function setMutedSaved(muted: boolean) {
  SaveService.update((d) => {
    d.progress.muted = muted;
  });
}

export function loadLog(): LogEvent[] {
  return SaveService.load().log;
}

export function logEvent(e: Omit<LogEvent, 't'>) {
  SaveService.update((d) => {
    d.log.push({ t: new Date().toISOString(), ...e });
    if (e.ev === 'hint_used') d.profile.hintsUsed++;
  });
}

export function resetAll() {
  SaveService.reset();
}

/** Отмечает начало попытки и возвращает её номер. */
export function startAttempt(level: number): number {
  let attempt = 0;
  SaveService.update((d) => {
    attempt = (d.progress.attempts[level] ?? 0) + 1;
    d.progress.attempts[level] = attempt;
  });
  logEvent({ ev: 'start', level, attempt });
  return attempt;
}

export interface Reward {
  coins: number;
  bolts: number;
  kind: WinKind;
}

/** Победа: звёзды, монеты и болты (src/core/economy.ts), открытие следующего уровня, сброс серии поражений. */
export function recordWin(level: number, stars: number, totalLevels: number): Reward {
  let reward: Reward = { coins: 0, bolts: 0, kind: 'replay' };
  SaveService.update((d) => {
    const p = d.progress;
    const r = applyWin(d.economy, String(level), stars, p.stars[level] ?? 0, localDay(new Date()));
    d.economy = r.economy;
    reward = { coins: r.coins, bolts: r.bolts, kind: r.kind };
    p.stars[level] = Math.max(p.stars[level] ?? 0, stars);
    p.unlocked = Math.min(totalLevels, Math.max(p.unlocked, level + 1));
    p.lossStreak[level] = 0;
  });
  return reward;
}

/** Поражение: увеличивает серию и возвращает её. */
export function recordLoss(level: number): number {
  let streak = 0;
  SaveService.update(({ progress: p }) => {
    streak = (p.lossStreak[level] ?? 0) + 1;
    p.lossStreak[level] = streak;
  });
  return streak;
}

export function lossStreak(level: number): number {
  return loadProgress().lossStreak[level] ?? 0;
}

/** Пропуск уровня: отмечаем и открываем следующий. Пропущенный уровень остаётся доступным. */
export function recordSkip(level: number, totalLevels: number) {
  SaveService.update(({ progress: p }) => {
    p.skipped[level] = true;
    p.unlocked = Math.min(totalLevels, Math.max(p.unlocked, level + 1));
  });
}

// ---------------------------------------------------------------------------
// Сводка

export interface LevelSummary {
  level: number;
  attempts: number;
  wins: number;
  losses: number;
  abandons: number;
  bestStars: number;
  /** Суммарное время на уровне, мс. */
  timeMs: number;
  /** С какой попытки впервые пройден. */
  firstWinAttempt: number | null;
  hints: number;
  magnets: number;
  extras: number;
  eased: number;
  skipped: boolean;
}

/**
 * Сводка прогресса — из progress, а не из лога (лог мог очиститься, обрезаться или прийти с другого устройства без
 * лога): пройдено (есть звёзды), звёзд всего, пропущено.
 */
export function progressSummary(p: Pick<Progress, 'stars' | 'skipped'>, levelCount: number): { passed: number; stars: number; maxStars: number; skipped: number } {
  let passed = 0;
  let stars = 0;
  let skipped = 0;
  for (let id = 1; id <= levelCount; id++) {
    const s = p.stars[id] ?? 0;
    if (s > 0) passed++;
    else if (p.skipped[id]) skipped++;
    stars += Math.min(3, s);
  }
  return { passed, stars, maxStars: levelCount * 3, skipped };
}

/**
 * По уровням: попытки, время, подсказки — из лога; лучшие звёзды и пропуск — из progress (если передан).
 */
export function summarize(log: LogEvent[], levelCount: number, progress?: Pick<Progress, 'stars' | 'skipped'>): LevelSummary[] {
  const rows: LevelSummary[] = [];
  for (let id = 1; id <= levelCount; id++) {
    const ev = log.filter((e) => e.level === id);
    const wins = ev.filter((e) => e.ev === 'win');
    rows.push({
      level: id,
      attempts: ev.filter((e) => e.ev === 'start').length,
      wins: wins.length,
      losses: ev.filter((e) => e.ev === 'lose').length,
      abandons: ev.filter((e) => e.ev === 'abandon').length,
      bestStars: progress ? (progress.stars[id] ?? 0) : Math.max(0, ...wins.map((e) => e.stars ?? 0)),
      timeMs: ev.reduce((s, e) => s + (e.ms ?? 0), 0),
      firstWinAttempt: wins.length ? (wins[0].attempt ?? null) : null,
      hints: ev.filter((e) => e.ev === 'hint_used').length,
      magnets: ev.filter((e) => e.ev === 'magnet_used').length,
      extras: ev.filter((e) => e.ev === 'extra_moves').length,
      eased: ev.filter((e) => e.ev === 'auto_ease').length,
      skipped: progress ? !!progress.skipped[id] && !(progress.stars[id] > 0) : ev.some((e) => e.ev === 'level_skipped'),
    });
  }
  return rows;
}

export const fmtTime = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const EV_RU: Record<LogEvent['ev'], string> = {
  session: 'запуск',
  start: 'начат',
  win: 'пройден',
  lose: 'проигран',
  abandon: 'брошен',
  hint_used: 'подсказка',
  magnet_used: 'магнит',
  extra_moves: '+5 ходов',
  auto_ease: 'облегчение',
  level_skipped: 'пропущен',
  signup: 'регистрация',
  login: 'вход',
  logout: 'выход',
  account_prompt: 'предложили аккаунт',
  move: 'ход',
  earn_hint_click: 'подсказка «где заработать»',
  auto_hint: 'рука сама показала ход',
  workshop: 'мастерская',
  upgrade: 'прокачка',
  key_used: 'ключ',
  spare_used: 'запасная полка',
  hint_bought: 'покупка подсказки',
  daily_reward: 'награда дня',
  shift_win: 'заказ дня',
  order_claim: 'заказ клиента',
  skin_buy: 'скин куплен',
  skin_equip: 'скин надет',
  skin_grant: 'скин получен',
  art_fallback: 'картинка не загрузилась — графика в коде',
  crash_recover: 'прошлый запуск упал',
  ad_offer_show: 'предложен ролик',
  ad_unavailable: 'ролика нет',
  ad_reward: 'досмотрел ролик',
  reward_claim: 'награда без ролика',
  ad_interstitial: 'межуровневая реклама',
  store_view: 'открыл покупки',
  store_unavailable: 'товаров в сторе нет',
  purchase_start: 'покупка начата',
  purchase_done: 'покупка',
  purchase_restored: 'покупка уже была',
  purchase_fail: 'покупка не прошла',
  restore: 'восстановление покупок',
  starter_offer: 'предложен стартовый набор',
  currency_earn: 'начислено',
  privacy_options: 'настройки рекламы',
};

export function eventLine(e: LogEvent): string {
  return [
    e.t,
    EV_RU[e.ev] ?? e.ev,
    e.level && `ур${e.level}`,
    e.attempt && `#${e.attempt}`,
    e.ms !== undefined && fmtTime(e.ms),
    e.stars !== undefined && `${e.stars}★`,
    e.moves !== undefined && `ходов ${e.moves}${e.limit ? `/${e.limit}` : ''}`,
    e.undos ? `отмен ${e.undos}` : '',
    e.reason && (e.reason === 'moves' ? 'ходы кончились' : 'ходов нет'),
    e.streak !== undefined && `серия ${e.streak}`,
    e.ease && (e.ease === 'shelf' ? '+1 полка' : e.ease === 'step1' || e.ease === 'step2' ? `шаг ${e.ease.slice(4)}, лимит +${e.added ?? 0}` : `+${e.added ?? 3} хода`),
    e.coins !== undefined && `+${e.coins} монет, +${e.bolts ?? 0} болтов`,
    e.method,
    e.ev === 'art_fallback' && e.id,
    e.ev === 'crash_recover' && `экран ${e.id}, раз подряд ${e.amount ?? 1}, графика ${e.value ?? ''}`,
    e.what && `${e.what} ${e.id ?? ''}${e.step !== undefined ? ` ступень ${e.step}` : ''}${e.price ? ` −${e.price} ${e.currency === 'coins' ? 'монет' : 'болтов'}` : ''}`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Текст, который игрок копирует и присылает после плейтеста. */
export function statsText(
  levelCount: number,
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '—',
  accountLabel = 'гость',
): string {
  const save = SaveService.load();
  const log = save.log;
  const rows = summarize(log, levelCount, save.progress);
  const sum = progressSummary(save.progress, levelCount);
  const totalMs = rows.reduce((s, r) => s + r.timeMs, 0);
  const sessions = log.filter((e) => e.ev === 'session').length;
  const lines = [
    'Tinker Stack — статистика',
    `Пройдено уровней: ${sum.passed} из ${levelCount} · звёзд ${sum.stars} из ${sum.maxStars} · пропущено ${sum.skipped}`,
    `Время в уровнях: ${fmtTime(totalMs)}, сессий: ${sessions}`,
    `Игрок: ID ${save.profile.playerId} · подсказок ${save.profile.hintsUsed} · ${accountLabel}`,
    `Первый запуск: ${log[0]?.t ?? '—'}`,
    `Устройство: ${userAgent}`,
    '',
    'Ур | попыток | побед | пораж. | бросил | звёзды | время | подск. | магнит | +5 | облегч. | 1-я победа',
    ...rows.map(
      (r) =>
        `${String(r.level).padStart(2)} | ${String(r.attempts).padStart(7)} | ${String(r.wins).padStart(5)} | ${String(r.losses).padStart(6)} | ${String(r.abandons).padStart(6)} | ${'★'.repeat(r.bestStars).padEnd(6)} | ${fmtTime(r.timeMs).padStart(5)} | ${String(r.hints).padStart(6)} | ${String(r.magnets).padStart(6)} | ${String(r.extras).padStart(2)} | ${String(r.eased).padStart(7)} | ${r.firstWinAttempt ? `попытка ${r.firstWinAttempt}` : r.skipped ? 'пропущен' : '—'}`,
    ),
    '',
    'Лог событий:',
    ...log.map(eventLine),
  ];
  return lines.join('\n');
}
