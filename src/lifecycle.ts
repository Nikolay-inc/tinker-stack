// Жизненный цикл (этап 10А.2, по образцу Glowtrail): приложение свернули — звук на паузе, сохранение дописано на
// диск и в облако, цикл игры спит; вернулись — продолжаем. В браузере то же по visibilitychange. Сцены слушают
// game.events: APP_PAUSE / APP_RESUME (уровень не считает время в фоне) и APP_BACK («Назад» на Android на уровне —
// на трассу; порядок «окно → экран → трасса → выйти?» — src/backNav.ts).

import type Phaser from 'phaser';
import { App } from '@capacitor/app';
import { resumeAudio, suspendAudio } from './audio';
import { backAction, openWindows, popBack } from './backNav';
import { Account } from './cloud/account';
import { isNative } from './platform';
import { SaveService } from './save/SaveService';

export const APP_PAUSE = 'app-pause';
export const APP_RESUME = 'app-resume';
export const APP_BACK = 'app-back';

let paused = false;

export function pauseApp(game: Phaser.Game) {
  if (paused) return;
  paused = true;
  suspendAudio();
  void SaveService.flush().catch(() => undefined);
  void Account.flushSync();
  game.events.emit(APP_PAUSE);
  game.loop.sleep();
}

export function resumeApp(game: Phaser.Game) {
  if (!paused) return;
  paused = false;
  game.loop.wake();
  resumeAudio();
  game.events.emit(APP_RESUME);
}

export function initLifecycle(game: Phaser.Game) {
  document.addEventListener('visibilitychange', () => (document.hidden ? pauseApp(game) : resumeApp(game)));
  // Вкладку закрывают — дописать сохранение (в браузере запись и так синхронная, в приложении — Preferences).
  window.addEventListener('pagehide', () => void SaveService.flush().catch(() => undefined));
  if (!isNative()) return;
  void App.addListener('appStateChange', ({ isActive }) => (isActive ? resumeApp(game) : pauseApp(game))).catch(() => undefined);
  void App.addListener('pause', () => pauseApp(game)).catch(() => undefined);
  void App.addListener('resume', () => resumeApp(game)).catch(() => undefined);
  // Android: «Назад» (и жест predictive back) — закрыть окно → на трассу → на трассе «Выйти из игры?».
  void App.addListener('backButton', () => handleBack(game)).catch(() => undefined);
}

/** Кнопка «Назад» на Android (src/backNav.ts — порядок действий). */
export function handleBack(game: Phaser.Game) {
  const scenes = game.scene.getScenes(true);
  const html = document.querySelector<HTMLElement>('.ts-auth');
  const act = backAction(
    scenes.map((s) => s.scene.key),
    openWindows(),
    !!html,
  );
  switch (act.kind) {
    case 'html': {
      // Окно аккаунта — крестиком; окно имени крестика не имеет — как Escape («Пропустить» / «Отмена»).
      const close = html!.querySelector<HTMLButtonElement>('.ts-auth__close');
      if (close) close.click();
      else html!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return;
    }
    case 'rules':
      return void (game.scene.getScene('Rules') as unknown as { close: () => void }).close();
    case 'window':
      return void popBack();
    case 'level':
      return void game.events.emit(APP_BACK);
    case 'exit': {
      const menu = game.scene.getScene('Menu');
      return void import('./ui/exitDialog').then((m) => m.showExitDialog(menu));
    }
    case 'go':
      return void scenes[0]?.scene.start(act.scene);
    case 'ignore':
      return;
  }
}
