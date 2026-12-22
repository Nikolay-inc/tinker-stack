// Рисованная графика (этап 10Б): картинки из public/art/ поверх графики в коде.
//
// Список файлов — `virtual:art-manifest` (scripts/artPlugin.ts): игра знает только то, что реально лежит в папке.
// Ключ текстуры — `art:` + путь без расширения («art:pieces/nut_red»), имена — папка/имя файла из public/art/README.md.
// Режим: `art` — картинки, `code` — прежняя графика в коде. `?art=code` включает её для сравнения; если хоть одна
// картинка не загрузилась — игра сама переходит на графику в коде и пишет в лог `art_fallback` (смешанного вида нет).
// Где картинки нет совсем (узкая полка, еноты 7–11) — всегда графика в коде.

import type Phaser from 'phaser';
import { UI_ART } from './uiSlice';
import { DECOR, decorName } from './trackArt';
import files from 'virtual:art-manifest';
import type { WorldId } from '../levels/worlds';
import { BUILDINGS, type DistrictId } from '../core/workshopData';
import { CLIENTS, type ClientId } from '../core/orders';
import { logEvent } from '../storage';

export interface ArtFile {
  /** Путь от public/art/ с расширением. */
  p: string;
  /** Размер, байт. */
  b: number;
}

export type ArtMode = 'art' | 'code';
/** Почему графика в коде: флаг в адресе, картинок нет, картинка не загрузилась. */
export type ArtReason = 'flag' | 'empty' | 'load_error' | 'crash';

const EXT = /\.(png|webp|jpe?g)$/i;

/** Имя картинки (папка/имя без расширения) по пути файла. */
export const artName = (path: string) => path.replace(EXT, '');
/** Ключ текстуры картинки. */
export const artKey = (name: string) => `art:${name}`;

// ── Имена картинок по папкам (public/art/README.md) ───────────────────────────────────────────────────────────

/** Цвет детали в имени файла. */
export const ART_COLOR: Record<string, string> = { r: 'red', b: 'blue', y: 'yellow', g: 'green', p: 'purple' };
/** Уровень детали в имени файла: 1 — гайка, 2 — шестерёнка, 3 — колесо. */
export const ART_RANK = ['', 'nut', 'gear', 'wheel'] as const;
/** Позы енота. */
export const RACCOON_POSES = ['idle', 'point', 'think', 'cheer', 'thumbs_up', 'surprised'] as const;
export type RaccoonPose = (typeof RACCOON_POSES)[number];
/** Постройки «Гаража» в мастерской (картинки по порядку восстановления, имена — из набора 10Б). */
export const GARAGE_BUILDINGS = ['workbench', 'lift', 'tire_station', 'welding', 'compressor', 'shelves', 'paint_corner', 'cabin', 'shed', 'neon_sign'] as const;
/** Имена картинок построек района по порядку восстановления: «Гараж» — свои, остальные (10В.0) — id из кода через «_». */
export const districtArtNames = (d: DistrictId): readonly string[] => (d === 'garage' ? GARAGE_BUILDINGS : BUILDINGS[d].map((id) => id.replace(/-/g, '_')));
const DISTRICTS: readonly DistrictId[] = ['garage', 'scrapyard', 'factory'];

export const ART = {
  /** Фон уровня мира — грузится на уровне, только своего мира. */
  levelBg: (w: WorldId) => `bg/level_${w}`,
  /** Плитка земли трассы с прямой дорогой (10В.4). */
  ground: (w: WorldId) => `track/ground_${w}`,
  /** Аватар енота в круглой рамке (10В.5), 1…6. */
  avatar: (i: number) => `avatars/avatar_${i}`,
  rack: { postL: 'rack/post_steel_l', postR: 'rack/post_steel_r', shelf: 'rack/shelf_steel', tag: 'rack/tag_yellow' },
  piece: (color: string, rank: number, rust = false) => `pieces/${ART_RANK[rank]}_${ART_COLOR[color]}${rust ? '_rust' : ''}`,
  crate: (open: boolean) => `pieces/crate_${open ? 'open' : 'closed'}`,
  lock: (open: boolean) => `pieces/lock_${open ? 'open' : 'closed'}`,
  grease: 'pieces/grease',
  magnet: 'pieces/magnet',
  paintGun: 'pieces/paint_gun',
  props: { clipboard: 'props/clipboard', speedometer: 'props/speedometer' },
  ui: { undo: 'ui/undo', hint: 'ui/hint', wrench: 'ui/wrench', coin: 'ui/coin', bolt: 'ui/bolt', star: 'ui/star', starEmpty: 'ui/star_empty', gift: 'ui/gift' },
  box: { locked: 'track/box_locked', open: 'track/box_open', done: 'track/box_done', challenge: 'track/box_challenge' },
  gate: { closed: 'track/gate_closed', boom: 'track/gate_open_boom', pillar: 'track/gate_open_pillar' },
  raccoon: (pose: RaccoonPose) => `raccoon/${pose}`,
  /** Машина мечты: начало (у гоночной — голая рама) и финал. */
  car: (kind: 'sedan' | 'pickup' | 'racer', done: boolean) => `cars/${kind}_${done ? 'restored' : kind === 'racer' ? 'frame' : 'wreck'}`,
  yard: 'workshop/garage/yard',
  /** Двор района картинкой (10В.0: «Свалка» и «Завод»), площадки — pads.json рядом. */
  districtYard: (d: DistrictId) => `workshop/${d}/yard`,
  building: (id: string) => `workshop/garage/${id}`,
  /**
   * Постройка «Руины» и «Восстановлено» своими картинками. У «Гаража» необязательны (10В.3; нет — общая картинка
   * постройки), у «Свалки» и «Завода» (10В.0) «Восстановлено» — основа ступеней 1–3.
   */
  ruins: (id: string, d: DistrictId = 'garage') => `workshop/${d}/ruins/${id}`,
  restored: (id: string, d: DistrictId = 'garage') => `workshop/${d}/restored/${id}`,
  /** Украшение двора (Украшения 2.0): нет картинки — цветная заглушка с id (decorArt.ts). */
  decor: (id: string) => `workshop/decor/${id}`,
  /** Портрет клиента заказов (10В.0). */
  customer: (id: ClientId) => `customers/${id}`,
};

/** Все имена, которых ждёт игра (проверка набора картинок: tests/art.test.ts). */
export function expectedArt(): string[] {
  const worlds: WorldId[] = ['garage', 'scrapyard', 'factory'];
  const out = [
    ...worlds.flatMap((w) => [ART.levelBg(w), ART.ground(w)]),
    ...Object.values(ART.rack),
    // Ржавыми бывают гайки и шестерёнки (ржавое колесо — графика в коде).
    ...Object.keys(ART_COLOR).flatMap((c) => [ART.piece(c, 1), ART.piece(c, 2), ART.piece(c, 3), ART.piece(c, 1, true), ART.piece(c, 2, true)]),
    ART.crate(false), ART.crate(true), ART.lock(false), ART.lock(true), ART.grease, ART.magnet, ART.paintGun,
    ...Object.values(ART.props),
    ...Object.values(ART.ui),
    ...Object.values(ART.box),
    ...Object.values(ART.gate),
    ...RACCOON_POSES.map(ART.raccoon),
    ...(['sedan', 'pickup', 'racer'] as const).flatMap((k) => [ART.car(k, false), ART.car(k, true)]),
    // Кадры реставрации (10В.2; седан — 10В.0).
    ...(['sedan', 'pickup', 'racer'] as const).flatMap((k) => Array.from({ length: 8 }, (_, i) => `cars/${k}_stage_${i + 1}`)),
    ART.yard,
    ...GARAGE_BUILDINGS.map(ART.building),
    // Руины «Гаража», дворы и постройки «Свалки» и «Завода», клиенты (10В.0).
    ...GARAGE_BUILDINGS.map((n) => ART.ruins(n)),
    ...DISTRICTS.filter((d) => d !== 'garage').flatMap((d) => [ART.districtYard(d), ...districtArtNames(d).flatMap((n) => [ART.restored(n, d), ART.ruins(n, d)])]),
    ...CLIENTS.map(ART.customer),
    // Интерфейс и аватары (10В.5), декор трассы (10В.4).
    ...Object.values(UI_ART),
    ...[1, 2, 3, 4, 5, 6].map(ART.avatar),
    ...worlds.flatMap((w) => DECOR[w].map((d) => decorName(w, d.name))),
  ];
  return [...new Set(out)];
}

// ── Чистые правила (тест tests/art.test.ts) ────────────────────────────────────────────────────────────────────

/** Режим при запуске: `?art=code` — графика в коде; картинок нет — тоже. */
export function pickMode(search: string, list: readonly ArtFile[]): { mode: ArtMode; reason?: ArtReason } {
  if (new URLSearchParams(search).get('art') === 'code') return { mode: 'code', reason: 'flag' };
  if (list.length === 0) return { mode: 'code', reason: 'empty' };
  return { mode: 'art' };
}

/**
 * Не на старте: фон уровня — только на уровне своего мира (фон «Гаража» — сразу: он же фон экранов с вкладками), двор мастерской и машины мечты — при входе туда
 * (около 1,7 МБ из 4,2 МБ: на медленной сети экран загрузки короче почти вдвое).
 */
export const isLazy = (name: string) => (name.startsWith('bg/level_') && name !== 'bg/level_garage') || name.startsWith('workshop/') || name.startsWith('cars/');

/** Что грузить на экране загрузки: всё, кроме догружаемого (isLazy). */
export const preloadList = (list: readonly ArtFile[]) => list.filter((f) => !isLazy(artName(f.p)));

/** Сколько байт. */
export const totalBytes = (list: readonly ArtFile[]) => list.reduce((s, f) => s + f.b, 0);

// ── Состояние ──────────────────────────────────────────────────────────────────────────────────────────────────

const byName = new Map(files.map((f) => [artName(f.p), f]));
let state = pickMode(typeof location === 'undefined' ? '' : location.search, files);

/** Картинки включены (не `?art=code`, есть файлы, ничего не упало при загрузке). */
export const artOn = () => state.mode === 'art';
export const artMode = () => state;
/** Есть ли такая картинка в наборе (без учёта режима). */
export const artExists = (name: string) => byName.has(name);
/** Рисовать ли этот элемент картинкой: режим `art`, файл есть и уже загружен. */
export const hasArt = (scene: Phaser.Scene, name: string) => artOn() && byName.has(name) && scene.textures.exists(artKey(name));

/** Адрес файла (с base сборки: /tinker-stack/ на Pages, ./ в приложении). */
export const artUrl = (path: string) => `${import.meta.env.BASE_URL}art/${path}`;
/** Адрес картинки по имени (HTML-окна поверх игры), если режим картинок и файл в наборе. */
export const artUrlOf = (name: string): string | null => {
  const f = byName.get(name);
  return artOn() && f ? artUrl(f.p) : null;
};

const fallbackHooks: (() => void)[] = [];
/** Что сделать при откате (например, перерисовать кодом текстуры, уже заменённые картинками). */
export function onArtFallback(fn: () => void) {
  fallbackHooks.push(fn);
}

/** Картинка не загрузилась — дальше вся игра в графике в коде, в лог — что не загрузилось. */
/**
 * Запуск без картинок: прошлые запуски подряд падали на одном экране (`crashGuard.ts`) — графика в коде просит
 * в разы меньше памяти. Только до загрузки картинок (зовёт `main.ts` до создания игры).
 */
export function forceCodeArt() {
  if (state.mode === 'code') return;
  state = { mode: 'code', reason: 'crash' };
}

export function fallBack(file: string) {
  if (state.mode === 'code') return;
  state = { mode: 'code', reason: 'load_error' };
  console.warn(`[art] failed to load ${file}, falling back to code graphics`);
  logEvent({ ev: 'art_fallback', id: file });
  for (const fn of fallbackHooks) fn();
}

/**
 * Картинки, которые сейчас грузит загрузчик какой-то сцены (имя → промис конца его загрузки). Две сцены не ставят одну
 * картинку дважды (после сборки 89: седан витрины на трассе ещё грузился, а мастерская ставила его снова — «Texture key
 * already in use»).
 */
const inFlight = new Map<string, Promise<void>>();
const ART_WAIT_MS = 20000;

/** Промис, который выполнится, когда догрузятся картинки из names, начатые другой сценой; таких нет — null. */
export function artInFlight(names: readonly string[]): Promise<void> | null {
  const waits = names.map((n) => inFlight.get(n)).filter((p): p is Promise<void> => !!p);
  return waits.length ? Promise.all(waits).then(() => undefined) : null;
}

/**
 * Поставить в очередь загрузчика сцены картинки по именам: нет в наборе, уже загружено или уже грузится другой сценой
 * (`artInFlight`) — пропускает.
 */
export function queueArt(scene: Phaser.Scene, names: readonly string[]): ArtFile[] {
  if (!artOn()) return [];
  const queued: ArtFile[] = [];
  const mine: string[] = [];
  for (const name of names) {
    const f = byName.get(name);
    if (!f || scene.textures.exists(artKey(name)) || inFlight.has(name)) continue;
    scene.load.image(artKey(name), artUrl(f.p));
    queued.push(f);
    mine.push(name);
  }
  // Загрузчик ушедшей сцены догружает начатые файлы и всё равно кладёт их в текстуры (Phaser 3.90), поэтому «грузится»
  // заканчивается, когда текстура появилась; не появилась (ошибка, обрыв) — через ART_WAIT_MS.
  for (const name of mine) {
    const key = artKey(name);
    const done = new Promise<void>((resolve) => {
      const finish = () => {
        scene.textures.off(`addtexture-${key}`, finish);
        clearTimeout(timer);
        if (inFlight.get(name) === done) inFlight.delete(name);
        resolve();
      };
      const timer = setTimeout(finish, ART_WAIT_MS);
      scene.textures.once(`addtexture-${key}`, finish);
    });
    inFlight.set(name, done);
  }
  return queued;
}

/**
 * После загрузки: все ли картинки стали текстурами. Не скачалась или не раскодировалась (Phaser на битую картинку
 * события ошибки не шлёт) — откат на графику в коде и запись в лог.
 */
export function checkLoaded(scene: Phaser.Scene, queued: readonly ArtFile[]): boolean {
  const lost = queued.find((f) => !scene.textures.exists(artKey(artName(f.p))));
  if (lost) fallBack(artName(lost.p));
  return !lost;
}

/** Догрузить картинки из `create` (например, фон мира на уровне); готово — промис выполняется. */
export function loadArt(scene: Phaser.Scene, names: readonly string[]): Promise<void> {
  const other = artInFlight(names);
  const queued = queueArt(scene, names);
  if (queued.length === 0) return other ?? Promise.resolve();
  const own = new Promise<void>((resolve) => {
    scene.load.once('complete', () => {
      checkLoaded(scene, queued);
      resolve();
    });
    if (!scene.load.isLoading()) scene.load.start();
  });
  return other ? Promise.all([own, other]).then(() => undefined) : own;
}

/** Картинки трассы (земля миров и декор) — грузятся на старте; мастерская их освобождает (`releaseTrackArt`). */
export const trackArtNames = () => preloadNames().filter((n) => n.startsWith('track/'));

/**
 * Освободить трассу на время мастерской (сборка 64): картинки `track/` и нарезанные из них холсты `track_*`.
 * На iPhone трасса и мастерская вместе выгружали WebView. Трасса при входе догружает их снова (`MenuScene.preload`).
 */
export function releaseTrackArt(scene: Phaser.Scene) {
  const tex = scene.textures;
  for (const key of tex.getTextureKeys()) if (key.startsWith('art:track/') || key.startsWith('track_')) tex.remove(key);
}

/** Набор картинок экрана загрузки (без догружаемого). */
export const preloadNames = () => preloadList(files).map((f) => artName(f.p));
export const ART_FILES: readonly ArtFile[] = files;
