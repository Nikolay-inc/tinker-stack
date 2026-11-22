import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene';
import { MenuScene } from './scenes/MenuScene';
import { StatsScene } from './scenes/StatsScene';
import { LEVELS } from './levels/index';
import { loadProgress, logEvent } from './storage';
import { createTextures } from './ui/draw';
import { C, H, W } from './ui/theme';

/** Готовит текстуры и решает, куда идти: новичок сразу попадает в уровень 1. */
class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    createTextures(this);
    logEvent({ ev: 'session' });
    const p = loadProgress();
    const firstTime = Object.keys(p.attempts).length === 0;
    // ?level=N — открыть уровень сразу (для проверки и видео).
    const fromUrl = Math.floor(Number(new URLSearchParams(location.search).get('level')));
    if (fromUrl >= 1 && fromUrl <= LEVELS.length) this.scene.start('Game', { levelIndex: fromUrl - 1 });
    else this.scene.start(firstTime ? 'Game' : 'Menu', { levelIndex: 0 });
  }
}

const game = new Phaser.Game({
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
  render: { antialias: true },
  banner: false,
  scene: [BootScene, MenuScene, GameScene, StatsScene],
});

// Для отладки в консоли браузера во время разработки.
if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
