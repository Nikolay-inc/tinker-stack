// Сцена «Въезд на Свалку» (~7,5 с, пропуск тапом; по образцу PeaksIntroScene Glowtrail): закат над горами
// старых машин и шин, вдоль задника — сетчатый забор с воротами, за ним кран с магнитом качает груз. Седан
// въезжает слева, у ворот поднимается шлагбаум, загораются прожекторы, машина уезжает за ворота. Сверху — название
// мира и одна фраза. Всё нарисовано кодом (текстуры трассы map_* и машина car).
// Показывается один раз, когда «Свалка» открылась и в ней есть уровни (MenuScene), потом — трасса на уровне 31.

import Phaser from 'phaser';
import { setMusicMood, sfx } from '../audio';
import { t, tk } from '../i18n';
import { markTip } from '../tutorial';
import { createMapTextures, propKey } from '../ui/mapScenery';
import { C, H, W } from '../ui/theme';
import { text } from '../ui/draw';
import { currentView, keepFitted } from '../ui/viewport';

/** Линия земли (низ забора) и ворота. */
const GROUND_Y = 1240;
const GATE_X = 600;
const GATE_HALF = 170;
const DURATION = 7500;

export class ScrapyardIntroScene extends Phaser.Scene {
  private finished = false;

  constructor() {
    super('ScrapyardIntro');
  }

  /** hold — для проверки вёрстки: сцена не заканчивается сама и не пропускается. */
  create(data: { hold?: boolean } = {}) {
    setMusicMood('scrapyard');
    this.finished = false;
    this.tweens.timeScale = data.hold ? 6 : 1;
    createMapTextures(this);
    const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rnd = new Phaser.Math.RandomDataGenerator(['scrapyard-intro']);

    // Небо и земля — по всему экрану (на высоком телефоне тоже без полос).
    const sky = this.add.graphics().setDepth(0);
    const paint = () => {
      const v = currentView(this);
      sky.clear();
      sky.fillGradientStyle(0x2a1838, 0x2a1838, 0xe0703a, 0xe0703a, 1);
      sky.fillRect(v.x - 10, v.y - 10, v.w + 20, GROUND_Y - 260 - v.y + 10);
      sky.fillGradientStyle(0xe0703a, 0xe0703a, 0xf3a65a, 0xf3a65a, 1);
      sky.fillRect(v.x - 10, GROUND_Y - 260, v.w + 20, 270);
      // Земля: утоптанная, к низу темнее; колея к воротам.
      sky.fillGradientStyle(0x5b4532, 0x5b4532, 0x2e2219, 0x2e2219, 1);
      sky.fillRect(v.x - 10, GROUND_Y, v.w + 20, v.y + v.h - GROUND_Y + 10);
    };
    keepFitted(this, paint);
    paint();
    const v = currentView(this);

    // Солнце садится за кучи.
    const sun = this.add.circle(260, GROUND_Y - 330, 120, 0xffd27a, 1).setDepth(1);
    this.tweens.add({ targets: sun, y: GROUND_Y - 220, duration: DURATION, ease: 'Sine.in' });

    // Дальние кучи хлама — силуэты.
    const piles = this.add.graphics().setDepth(2);
    for (const [cx, w, h, col] of [
      [80, 520, 260, 0x3b2532],
      [520, 640, 200, 0x452a36],
      [980, 560, 300, 0x3b2532],
    ] as const) {
      piles.fillStyle(col, 1);
      piles.beginPath();
      piles.moveTo(cx - w / 2, GROUND_Y - 40);
      for (let i = 0; i <= 12; i++) {
        const x = cx - w / 2 + (w * i) / 12;
        const k = Math.sin((Math.PI * i) / 12);
        piles.lineTo(x, GROUND_Y - 40 - h * k + rnd.between(-22, 22) * k);
      }
      piles.lineTo(cx + w / 2, GROUND_Y - 40);
      piles.closePath();
      piles.fillPath();
    }
    // Ржавый кузов на вершине средней кучи.
    piles.fillStyle(0x6e3b24, 1);
    piles.fillRoundedRect(440, GROUND_Y - 290, 170, 60, 18);
    piles.fillStyle(0x2a1a14, 1);
    piles.fillCircle(475, GROUND_Y - 228, 20);
    piles.fillCircle(575, GROUND_Y - 228, 20);

    // Кран за забором: стрела качает магнит с ржавым кузовом.
    const crane = this.add.image(900, GROUND_Y - 10, propKey('crane')).setOrigin(0.5, 1).setScale(1.6).setDepth(3);
    const hook = this.add.graphics().setDepth(3).setPosition(crane.x - 150, crane.y - 560);
    hook.lineStyle(5, 0x2b2622, 1);
    hook.lineBetween(0, 0, 0, 230);
    hook.fillStyle(0x3a3f45, 1);
    hook.fillRoundedRect(-55, 230, 110, 34, 8);
    hook.fillStyle(0x8a4a2a, 1);
    hook.fillRoundedRect(-70, 266, 140, 48, 12);
    if (!calm) this.tweens.add({ targets: hook, angle: { from: -7, to: 7 }, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    // Горы шин по бокам от ворот.
    for (const [x, s] of [
      [130, 1.5],
      [300, 1.1],
      [930, 1.3],
    ] as const) this.add.image(x, GROUND_Y + 6, propKey('tyres')).setOrigin(0.5, 1).setScale(s).setDepth(4);

    // Забор из сетки вдоль задника, в середине — проём ворот.
    const fenceW = 230 * 1.1;
    for (let x = v.x - fenceW; x < v.x + v.w + fenceW; x += fenceW - 8) {
      if (x + fenceW / 2 > GATE_X - GATE_HALF && x - fenceW / 2 < GATE_X + GATE_HALF) continue;
      this.add.image(x, GROUND_Y + 10, propKey('fence')).setOrigin(0.5, 1).setScale(1.1).setDepth(5);
    }
    // Столбы ворот и вывеска.
    const gate = this.add.graphics().setDepth(6);
    for (const sx of [-1, 1]) {
      const x = GATE_X + sx * GATE_HALF;
      gate.fillStyle(0x3a3f45, 1);
      gate.fillRect(x - 14, GROUND_Y - 300, 28, 310);
      gate.fillStyle(0xf2b33d, 1);
      for (let k = 0; k < 4; k++) gate.fillRect(x - 14, GROUND_Y - 290 + k * 70, 28, 24);
    }
    gate.fillStyle(0x4b2d1c, 1);
    gate.fillRoundedRect(GATE_X - GATE_HALF - 30, GROUND_Y - 360, GATE_HALF * 2 + 60, 74, 12);
    gate.lineStyle(5, 0xc9902f, 1);
    gate.strokeRoundedRect(GATE_X - GATE_HALF - 30, GROUND_Y - 360, GATE_HALF * 2 + 60, 74, 12);
    text(this, GATE_X, GROUND_Y - 323, tk('world.scrapyard'), 40, '#ffd66b', true, { w: GATE_HALF * 2 + 20 }).setDepth(7);
    // Шлагбаум: красно-белый, поднимается, когда машина подъехала.
    const bar = this.add.graphics().setDepth(9).setPosition(GATE_X - GATE_HALF, GROUND_Y - 150);
    for (let k = 0; k < 7; k++) {
      bar.fillStyle(k % 2 ? 0xffffff : 0xd8452f, 1);
      bar.fillRect(k * ((GATE_HALF * 2) / 7), -10, (GATE_HALF * 2) / 7 + 1, 20);
    }

    // Прожекторы на столбах — загораются, когда открываются ворота.
    const beams: Phaser.GameObjects.Graphics[] = [];
    for (const sx of [-1, 1]) {
      const x = GATE_X + sx * (GATE_HALF + 40);
      const g = this.add.graphics().setDepth(8).setPosition(x, GROUND_Y - 300).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
      g.fillStyle(0xfff1c0, 0.22);
      g.fillTriangle(0, 0, -sx * 260 - 140, 330, -sx * 260 + 140, 330);
      g.fillStyle(0xfff6d8, 1);
      g.fillCircle(0, 0, 16);
      beams.push(g);
    }

    // Колея и пыль.
    const road = this.add.graphics().setDepth(4);
    road.fillStyle(0x7a5e44, 0.55);
    road.fillRect(v.x - 10, GROUND_Y + 60, v.w + 20, 150);
    road.fillStyle(0x3a2a1e, 0.35);
    for (let x = v.x; x < v.x + v.w; x += 90) road.fillRect(x, GROUND_Y + 128, 50, 8);
    // Передний план: горы шин и ржавая бочка у дороги, лужа с отблеском заката (на высоком экране — ниже).
    const front = Math.min(v.y + v.h, GROUND_Y + 640);
    this.add.image(v.x + 60, front, propKey('tyres')).setOrigin(0.5, 1).setScale(2.4).setDepth(12);
    this.add.image(v.x + v.w - 90, front + 30, propKey('tyres')).setOrigin(0.5, 1).setScale(2.8).setDepth(12).setFlipX(true);
    const near = this.add.graphics().setDepth(11);
    near.fillStyle(0xf3a65a, 0.25);
    near.fillEllipse(W / 2 + 40, GROUND_Y + 330, 360, 46);
    near.fillStyle(0xffd27a, 0.25);
    near.fillEllipse(W / 2 + 10, GROUND_Y + 326, 160, 12);
    near.fillStyle(0x6e3b24, 1);
    near.fillRoundedRect(W - 330, GROUND_Y + 250, 110, 150, 14);
    near.fillStyle(0x8a4a2a, 1);
    for (const y of [GROUND_Y + 280, GROUND_Y + 350]) near.fillRect(W - 334, y, 118, 14);
    near.fillStyle(0x000000, 0.3);
    near.fillEllipse(W - 275, GROUND_Y + 402, 150, 20);
    const dust = this.add.particles(0, 0, 'dot', { speed: { min: 20, max: 80 }, angle: { min: 180, max: 260 }, scale: { start: 1.4, end: 3 }, alpha: { start: 0.35, end: 0 }, tint: 0xb89a74, lifespan: 900, frequency: -1 }).setDepth(9);

    // Машина въезжает слева, у ворот ждёт шлагбаум и уезжает за ворота (уменьшается — вдаль).
    const car = this.add.image(v.x - 300, GROUND_Y + 150, 'car').setOrigin(0.5, 1).setScale(0.42).setDepth(10);
    const lights = this.add.image(car.x + 170, car.y - 70, 'glow').setTint(0xfff1c0).setBlendMode(Phaser.BlendModes.ADD).setScale(2.2, 1).setAlpha(0.5).setDepth(10);
    const follow = () => {
      lights.setPosition(car.x + 175 * (car.scale / 0.42), car.y - 70 * (car.scale / 0.42)).setScale(2.2 * (car.scale / 0.42), car.scale / 0.42);
      if (!calm && rnd.frac() < 0.5) dust.emitParticleAt(car.x - 180 * (car.scale / 0.42), car.y - 10);
    };
    this.tweens.add({ targets: car, x: GATE_X - 30, duration: 2600, delay: 300, ease: 'Sine.out', onUpdate: follow });
    this.at(2900, () => {
      sfx.key();
      this.tweens.add({ targets: bar, angle: -80, duration: 700, ease: 'Back.out' });
      beams.forEach((b, i) => this.tweens.add({ targets: b, alpha: 1, duration: 300, delay: 250 + i * 180 }));
      this.time.delayedCall(250, () => sfx.box());
    });
    // За ворота: машина отъезжает вглубь (вверх и меньше) и скрывается за забором.
    this.at(3900, () => {
      car.setDepth(5.5);
      lights.setDepth(5.5);
      this.tweens.add({ targets: car, y: GROUND_Y - 20, x: GATE_X + 20, scale: 0.2, alpha: 0, duration: 2000, ease: 'Sine.in', onUpdate: follow });
      this.tweens.add({ targets: lights, alpha: 0, duration: 2000 });
    });
    this.at(5600, () => sfx.win());

    // Название мира и фраза.
    const title = text(this, W / 2, Math.max(v.y + 200, 300), tk('world.scrapyard'), 96, '#ffe2b0', true, { w: W - 160 }).setDepth(30).setAlpha(0);
    title.setShadow(0, 0, '#ff7a2f', 28, true, true);
    const line = text(this, W / 2, title.y + 150, t('scrapyard_intro_text'), 46, C.text, true, { w: W - 160, lines: 2 }).setDepth(30).setAlpha(0);
    line.setShadow(0, 0, '#000000', 14, true, true);
    if (!data.hold) text(this, W - 40, Math.min(H, v.y + v.h) - 70, t('intro_skip'), 36, C.textDim, false, { w: 520 }).setOrigin(1, 0.5).setDepth(30).setAlpha(0.85).setShadow(0, 2, '#000000', 10, true, true);
    if (data.hold) {
      title.setAlpha(1);
      line.setAlpha(1);
      return;
    }
    this.tweens.add({ targets: title, alpha: 1, duration: 900, delay: 500 });
    this.tweens.add({ targets: line, alpha: 1, duration: 900, delay: 2400 });
    this.at(DURATION, () => this.finish());
    // Тап или клавиша — пропустить (не сразу: случайное касание при входе не должно её закрыть).
    this.time.delayedCall(300, () => {
      this.input.once('pointerdown', () => this.finish());
      this.input.keyboard?.once('keydown', () => this.finish());
    });
  }

  private at(ms: number, fn: () => void) {
    this.tweens.addCounter({ from: 0, to: 1, duration: ms, onComplete: fn });
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    // Отмечаем сразу: если приложение закроют во время затемнения, сцена не покажется снова.
    markTip('world_scrapyard');
    this.cameras.main.fadeOut(400, 20, 12, 10);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Menu'));
  }
}
