import Phaser from 'phaser';
import '@fontsource/russo-one/400.css';
import { GameScene } from './scenes/GameScene';
import { MenuScene } from './scenes/MenuScene';
import { StatsScene } from './scenes/StatsScene';
import { RulesScene } from './scenes/RulesScene';
import { WorkshopScene } from './scenes/WorkshopScene';
import { ShopScene } from './scenes/ShopScene';
import { ProfileScene } from './scenes/ProfileScene';
import { ScrapyardIntroScene } from './scenes/ScrapyardIntroScene';
import { FactoryIntroScene } from './scenes/FactoryIntroScene';
import { PreloadScene } from './scenes/PreloadScene';
import { LEVELS } from './levels/index';
import { Account } from './cloud/account';
import { openAuthDialog, setGameInputHooks } from './ui/AuthDialog';
import { loadProgress, logEvent } from './storage';
import { createTextures } from './ui/draw';
import { repaintPieces } from './ui/artLevel';
import { artOn, forceCodeArt } from './ui/art';
import { currentLevel } from './ui/mapLayout';
import { C, H, W } from './ui/theme';
import { refreshScaleOnRotate } from './ui/viewport';
import { recordPlayDay } from './profile';
import { initAudio } from './audio';
import { onAccount, startAds, startStore } from './monetization/index';
import { SplashScreen } from '@capacitor/splash-screen';
import { isNative } from './platform';
import { Preferences } from '@capacitor/preferences';
import { initLifecycle } from './lifecycle';
import { createPreferencesBackend } from './save/preferencesBackend';
import { SaveService } from './save/SaveService';
import { patchNineSlice } from './ui/nineSlice';
import { patchTileSprite } from './ui/tileSprite';
import { bootGuard, markEnter, markSettled, SETTLE_MS, type BootPlan } from './crashGuard';
import { markTip } from './tutorial';
import { LANGS, setLocale, systemLang, type Locale } from './i18n';

/** Готовит текстуры и решает, куда идти: новичок сразу попадает в уровень 1. */
class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    createTextures(this);
    // Скин деталей (этап 11.2) — на графику в коде; картинки PreloadScene перекрасит ещё раз.
    repaintPieces(this);
    logEvent({ ev: 'session' });
    recordPlayDay();
    const p = loadProgress();
    const firstTime = Object.keys(p.attempts).length === 0;
    // ?editor=1 — редактор уровней (только при разработке, в сборку не попадает).
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('editor')) {
      void import('./editor/editor').then((m) => m.startEditor(this.game));
      return;
    }
    // ?level=N — открыть уровень сразу (для проверки и видео).
    const fromUrl = Math.floor(Number(new URLSearchParams(location.search).get('level')));
    // Сначала — картинки из public/art/ (этап 10Б.1, экран загрузки), потом нужный экран.
    // Прошлый запуск упал на экране guard.crashedIn (`crashGuard.ts`) — в лог; сцена въезда в мир второй раз
    // сама не запустится (иначе трасса снова начнёт с неё).
    if (guard.crashedIn) {
      logEvent({ ev: 'crash_recover', id: guard.crashedIn, amount: guard.count, value: artOn() ? 'art' : 'code' });
      if (guard.crashedIn === 'ScrapyardIntro') markTip('world_scrapyard');
      if (guard.crashedIn === 'FactoryIntro') markTip('world_factory');
    }
    if (fromUrl >= 1 && fromUrl <= LEVELS.length) this.scene.start('Preload', { next: 'Game', data: { levelIndex: fromUrl - 1 } });
    else if (guard.safeStart) {
      // Упала сама трасса — сразу на текущий уровень, а не в цикл падений.
      const index = Math.max(0, LEVELS.findIndex((l) => l.id === currentLevel(LEVELS.map((x) => x.id), p)));
      this.scene.start('Preload', { next: 'Game', data: { levelIndex: index } });
    } else this.scene.start('Preload', { next: firstTime ? 'Game' : 'Menu', data: { levelIndex: 0 } });
  }
}

/** Экраны, на входе в которые ставится отметка защиты от цикла перезагрузок (`crashGuard.ts`). */
const GUARDED = ['Preload', 'Menu', 'Game', 'Workshop', 'Shop', 'Profile', 'Stats', 'ScrapyardIntro', 'FactoryIntro'];

function watchScenes(g: Phaser.Game) {
  for (const key of GUARDED) {
    const scene = g.scene.getScene(key);
    if (!scene) continue;
    scene.sys.events.on(Phaser.Scenes.Events.START, () => markEnter(key));
    scene.sys.events.on(Phaser.Scenes.Events.CREATE, () => scene.time.delayedCall(SETTLE_MS, () => markSettled(key)));
  }
}

let guard: BootPlan = { crashedIn: null, count: 0, safeStart: false, codeArt: false };

/** Язык: ?lang=ru|en|uk|qps (qps — псевдо-язык для проверки вёрстки), иначе выбранный игроком, иначе язык системы. */
function initLocale() {
  const urlLang = new URLSearchParams(location.search).get('lang') as Locale | null;
  const savedLang = loadProgress().language as Locale;
  setLocale(urlLang && ([...LANGS, 'qps'] as string[]).includes(urlLang) ? urlLang : savedLang || systemLang());
}

/** Холст рисует текст только загруженным шрифтом — ждём Russo One (не дольше 1,5 с, иначе запасной шрифт). */
function fontsReady(): Promise<unknown> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  const load = Promise.all([document.fonts.load('48px "Russo One"', 'Уровень 1'), document.fonts.load('48px "Russo One"', 'Tinker')]);
  return Promise.race([load, new Promise((r) => setTimeout(r, 1500))]).catch(() => undefined);
}

/** Нативный вызов на старте: ошибка или зависание (дольше ms) не останавливают запуск — вернётся fallback. */
async function safeNative<T>(what: string, run: () => Promise<T>, fallback: T, ms = 3000): Promise<T> {
  try {
    return await Promise.race([run(), new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
  } catch (e) {
    console.warn(`[boot] ${what}:`, e);
    return fallback;
  }
}

/** Спрятать заставку приложения (один раз; в браузере ничего не делает). Перенесено из Glowtrail. */
let splashHidden = false;
function hideSplash() {
  if (splashHidden || !isNative()) return;
  splashHidden = true;
  void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => undefined);
}

let game: Phaser.Game;

async function boot() {
  // Страховка: заставка с launchAutoHide: false сама не уйдёт — если старт застрял или упал, прячем её через 10 с.
  if (isNative()) setTimeout(hideSplash, 10_000);
  if (isNative()) {
    // Сохранение в приложении — Preferences (localStorage WebView система может очистить). Не ответил — играем на
    // localStorage, чем висеть на заставке.
    const prefs = await safeNative('preferences', () => createPreferencesBackend(Preferences, { legacyLocalStorage: localStorage }), null, 5000);
    if (prefs) SaveService.setBackend(prefs);
  }
  initLocale();
  await fontsReady();
  guard = bootGuard();
  if (guard.codeArt) forceCodeArt();
  patchTileSprite();
  patchNineSlice();
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: C.wallBottom,
    scale: {
      // EXPAND: поле 1080×1920 всегда целиком на экране, а лишнее место заполняет фон (без полос).
      mode: Phaser.Scale.EXPAND,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    input: { activePointers: 2 },
    // Звуки Phaser не нужны (свой синтез, src/audio.ts): без второго AudioContext.
    audio: { noAudio: true },
    render: { antialias: true },
    banner: false,
    scene: [BootScene, PreloadScene, MenuScene, GameScene, StatsScene, WorkshopScene, ShopScene, ProfileScene, RulesScene, ScrapyardIntroScene, FactoryIntroScene],
  });
  game.events.once(Phaser.Core.Events.READY, () => watchScenes(game));
  // Проверка раскладки (npm run ui-check) ходит по экранам через игру — только в dev-сервере.
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__tinkerGame = game;
  // Поворот экрана: Phaser иногда не замечает новый размер — перечитываем сами (из Glowtrail).
  refreshScaleOnRotate(game);
  // Звук и «гаражное радио» (этап 10.4): первое касание разрешает звук.
  initAudio();
  // Свернули — пауза звука и цикла, сохранение на диск и в облако; «Назад» на Android (этап 10А.2).
  initLifecycle(game);
  // Пока открыто окно входа — игра не принимает нажатия.
  setGameInputHooks({
    pause: () => (game.input.enabled = false),
    resume: () => (game.input.enabled = true),
  });
  // Вход — после выбора хранилища: сессия и облачное сохранение сливаются уже с сохранением из Preferences.
  // Аккаунт и облачное сохранение (если заданы ключи Supabase). Без ключей игра работает локально.
  Account.init();
  // Пришли по ссылке «сбросить пароль» — сразу просим новый пароль; ссылка устарела — объясняем.
  Account.on((e) => {
    if (e.type === 'recovery') openAuthDialog('recovery');
    if (e.type === 'link_error') openAuthDialog('login', { message: { text: e.message } });
  });
  // Заставку прячем, когда первая сцена уже нарисовалась.
  if (isNative()) game.events.once('poststep', hideSplash);
  // Реклама и покупки (этап 11.1): после первого кадра — форма согласия Google (если нужна) и SDK; стор — с id аккаунта.
  // В веб-версии без ?ads=fake / ?store=fake (только в разработке) рекламы и покупок нет — вызовы ничего не делают.
  game.events.once('poststep', () => {
    void startAds().catch((e) => console.warn('[ads]', e));
    void startStore(Account.user?.id ?? null).catch((e) => console.warn('[store]', e));
  });
  let accountId = Account.user?.id ?? null;
  Account.on((e) => {
    const id = Account.user?.id ?? null;
    if (e.type !== 'changed' || id === accountId) return;
    accountId = id;
    void onAccount(id).catch((err) => console.warn('[store]', err));
  });
  // Для отладки в консоли браузера во время разработки.
  if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
}

void boot().catch((e) => {
  // Запуск упал — не оставляем игрока на заставке.
  console.error('[boot]', e);
  hideSplash();
});
