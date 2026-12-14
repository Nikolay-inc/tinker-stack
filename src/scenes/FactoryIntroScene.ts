// Сцена «Въезд на Завод» (~7,5 с, пропуск тапом; по образцу ScrapyardIntroScene и PeaksIntroScene Glowtrail):
// ночь, за бетонной стеной — цеха с горящими окнами и трубы, из труб идёт дым, по стене шарят прожекторы, на переднем
// плане конвейер везёт ящики, у цеха сыплются искры сварки. Седан подъезжает к воротам «Завода», ворота-шлагбаум
// поднимаются, машина уезжает за ворота. Сверху — название мира и одна фраза. Всё нарисовано кодом (текстуры трассы
// map_* и машина car).
// Показывается один раз, когда «Завод» открылся и в нём есть уровни (MenuScene), потом — трасса на уровне 61.

import Phaser from 'phaser';
import { setMusicMood, sfx } from '../audio';
import { t, tk } from '../i18n';
import { markTip } from '../tutorial';
import { createMapTextures, propKey } from '../ui/mapScenery';
import { C, H, W } from '../ui/theme';
import { text } from '../ui/draw';
import { currentView, keepFitted } from '../ui/viewport';

/** Линия земли (низ стены) и ворота. */
const GROUND_Y = 1240;
const GATE_X = 560;
const GATE_HALF = 170;
const DURATION = 7500;

export class FactoryIntroScene extends Phaser.Scene {
  private finished = false;

  constructor() {
    super('FactoryIntro');
  }

  /** hold — для проверки вёрстки: сцена не заканчивается сама и не пропускается. */
  create(data: { hold?: boolean } = {}) {
    setMusicMood('factory');
    this.finished = false;
    this.tweens.timeScale = data.hold ? 6 : 1;
    createMapTextures(this);
    const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rnd = new Phaser.Math.RandomDataGenerator(['factory-intro']);

    // Ночное небо с заревом цехов у горизонта и бетонная площадка — по всему экрану.
    const sky = this.add.graphics().setDepth(0);
    const paint = () => {
      const v = currentView(this);
      sky.clear();
      sky.fillGradientStyle(0x0b1022, 0x0b1022, 0x23304f, 0x23304f, 1);
      sky.fillRect(v.x - 10, v.y - 10, v.w + 20, GROUND_Y - 300 - v.y + 10);
      sky.fillGradientStyle(0x23304f, 0x23304f, 0x8a5a3a, 0x8a5a3a, 1);
      sky.fillRect(v.x - 10, GROUND_Y - 300, v.w + 20, 310);
      sky.fillGradientStyle(0x4a4e55, 0x4a4e55, 0x1f2226, 0x1f2226, 1);
      sky.fillRect(v.x - 10, GROUND_Y, v.w + 20, v.y + v.h - GROUND_Y + 10);
    };
    keepFitted(this, paint);
    paint();
    const v = currentView(this);

    // Звёзды и луна.
    const stars = this.add.graphics().setDepth(1);
    for (let i = 0; i < 60; i++) {
      stars.fillStyle(0xffffff, rnd.realInRange(0.25, 0.8));
      stars.fillCircle(rnd.between(v.x, v.x + v.w), rnd.between(Math.max(v.y, 0), GROUND_Y - 480), rnd.realInRange(1.5, 3.5));
    }
    this.add.circle(840, Math.max(v.y + 140, 330), 64, 0xf1ecd2, 1).setDepth(1);
    this.add.circle(820, Math.max(v.y + 140, 330) - 12, 64, 0x0f1630, 1).setDepth(1);

    // Силуэты дальних цехов с пилообразной крышей и горящими окнами.
    const halls = this.add.graphics().setDepth(2);
    halls.fillStyle(0x161c2c, 1);
    halls.fillRect(v.x - 10, GROUND_Y - 260, v.w + 20, 260);
    for (let x = v.x - 10; x < v.x + v.w + 10; x += 120) halls.fillTriangle(x, GROUND_Y - 260, x + 120, GROUND_Y - 260, x + 120, GROUND_Y - 340);
    const windows = this.add.graphics().setDepth(2);
    for (let x = v.x + 20; x < v.x + v.w; x += 70)
      for (const y of [GROUND_Y - 220, GROUND_Y - 150]) {
        windows.fillStyle(rnd.frac() < 0.75 ? 0xffc35a : 0x2a3348, 1);
        windows.fillRect(x, y, 34, 40);
      }
    if (!calm) this.tweens.add({ targets: windows, alpha: { from: 0.75, to: 1 }, duration: 900, yoyo: true, repeat: -1 });

    // Трубы с дымом.
    for (const [x, h] of [
      [180, 520],
      [330, 420],
      [930, 560],
    ] as const) {
      const g = this.add.graphics().setDepth(2);
      g.fillStyle(0x2b3140, 1);
      g.fillRect(x - 26, GROUND_Y - h, 52, h);
      g.fillStyle(0xc0392b, 1);
      for (const k of [0, 1]) g.fillRect(x - 26, GROUND_Y - h + 30 + k * 60, 52, 22);
      g.fillStyle(0xffffff, 0.8);
      for (const k of [0, 1]) g.fillRect(x - 26, GROUND_Y - h + 52 + k * 60, 52, 8);
      if (!calm)
        this.add
          .particles(x, GROUND_Y - h - 6, 'dot', { speedY: { min: -70, max: -40 }, speedX: { min: 10, max: 40 }, scale: { start: 3, end: 9 }, alpha: { start: 0.35, end: 0 }, tint: 0x8d94a3, lifespan: 2600, frequency: 160 })
          .setDepth(2);
    }

    // Цех и трубопровод за стеной.
    this.add.image(800, GROUND_Y - 90, propKey('workshop')).setOrigin(0.5, 1).setScale(1.5).setDepth(3);
    this.add.image(240, GROUND_Y - 90, propKey('pipes')).setOrigin(0.5, 1).setScale(1.6).setDepth(3);

    // Бетонная стена с жёлто-чёрной полосой, в середине — проём ворот.
    const wall = this.add.graphics().setDepth(5);
    for (const [x0, x1] of [
      [v.x - 10, GATE_X - GATE_HALF],
      [GATE_X + GATE_HALF, v.x + v.w + 10],
    ] as const) {
      wall.fillStyle(0x6b6f76, 1);
      wall.fillRect(x0, GROUND_Y - 120, x1 - x0, 130);
      wall.fillStyle(0x50545b, 1);
      for (let x = x0; x < x1; x += 140) wall.fillRect(x, GROUND_Y - 120, 6, 130);
      for (let x = x0; x < x1; x += 60) {
        wall.fillStyle(Math.round((x - x0) / 60) % 2 ? 0x1d1d1d : 0xf2b33d, 1);
        wall.fillRect(x, GROUND_Y - 132, 60, 14);
      }
    }
    // Столбы ворот и вывеска.
    const gate = this.add.graphics().setDepth(6);
    for (const sx of [-1, 1]) {
      const x = GATE_X + sx * GATE_HALF;
      gate.fillStyle(0x3a3f45, 1);
      gate.fillRect(x - 16, GROUND_Y - 320, 32, 330);
      gate.fillStyle(0xf2b33d, 1);
      for (let k = 0; k < 4; k++) gate.fillRect(x - 16, GROUND_Y - 310 + k * 74, 32, 26);
    }
    gate.fillStyle(0x23262c, 1);
    gate.fillRoundedRect(GATE_X - GATE_HALF - 34, GROUND_Y - 384, GATE_HALF * 2 + 68, 78, 10);
    gate.lineStyle(5, 0x7fd4ff, 1);
    gate.strokeRoundedRect(GATE_X - GATE_HALF - 34, GROUND_Y - 384, GATE_HALF * 2 + 68, 78, 10);
    const sign = text(this, GATE_X, GROUND_Y - 345, tk('world.factory'), 42, '#bfeaff', true, { w: GATE_HALF * 2 + 20 }).setDepth(7);
    sign.setShadow(0, 0, '#3fb8ff', 16, true, true);
    // Шлагбаум.
    const bar = this.add.graphics().setDepth(9).setPosition(GATE_X - GATE_HALF, GROUND_Y - 150);
    for (let k = 0; k < 7; k++) {
      bar.fillStyle(k % 2 ? 0xffffff : 0xd8452f, 1);
      bar.fillRect(k * ((GATE_HALF * 2) / 7), -10, (GATE_HALF * 2) / 7 + 1, 20);
    }

    // Прожекторы на стене: лучи качаются по небу, у ворот вспыхивают, когда открываются.
    const beams: Phaser.GameObjects.Image[] = [];
    for (const [x, from] of [
      [v.x + 120, -20],
      [v.x + v.w - 120, 20],
    ] as const) {
      this.add.image(x, GROUND_Y - 110, propKey('floodlight')).setOrigin(0.5, 1).setScale(1.2).setDepth(5).setFlipX(x > W / 2);
      const b = this.add.image(x, GROUND_Y - 400, 'map_beam').setOrigin(0.5, 1).setScale(1.6, 3).setAngle(from).setAlpha(0.35).setDepth(1.5).setBlendMode(Phaser.BlendModes.ADD);
      if (!calm) this.tweens.add({ targets: b, angle: -from, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      beams.push(b);
    }

    // Площадка перед воротами: разметка и конвейер на переднем плане.
    const road = this.add.graphics().setDepth(4);
    road.fillStyle(0x34373c, 1);
    road.fillRect(v.x - 10, GROUND_Y + 60, v.w + 20, 150);
    road.fillStyle(0xf2f2f2, 0.6);
    for (let x = v.x; x < v.x + v.w; x += 120) road.fillRect(x, GROUND_Y + 130, 64, 8);
    const front = Math.min(v.y + v.h, GROUND_Y + 640);
    const beltY = front - 150;
    const belt = this.add.graphics().setDepth(11);
    belt.fillStyle(0x2a2d33, 1);
    belt.fillRoundedRect(v.x - 20, beltY, v.w + 40, 60, 30);
    belt.fillStyle(0x4c5058, 1);
    for (let x = v.x; x < v.x + v.w + 40; x += 64) belt.fillCircle(x, beltY + 30, 18);
    belt.fillStyle(0x3a3f45, 1);
    for (let x = v.x + 60; x < v.x + v.w; x += 260) belt.fillRect(x, beltY + 58, 22, 110);
    // Ящики едут по конвейеру направо.
    for (let k = 0; k < 4; k++) {
      const box = this.add.container(v.x - 140 + k * 340, beltY).setDepth(12);
      const g = this.add.graphics();
      g.fillStyle(0xa8743f, 1);
      g.fillRoundedRect(-60, -96, 120, 96, 8);
      g.lineStyle(6, 0x6b4421, 1);
      g.strokeRoundedRect(-60, -96, 120, 96, 8);
      g.lineBetween(-60, -48, 60, -48);
      box.add(g);
      if (!calm) this.tweens.add({ targets: box, x: `+=${340}`, duration: 2400, repeat: -1, onRepeat: () => box.x > v.x + v.w + 100 && (box.x -= 340 * 4) });
    }
    // Искры сварки у цеха.
    const sparks = this.add.particles(700, GROUND_Y - 120, 'dot', { speed: { min: 120, max: 320 }, angle: { min: 200, max: 340 }, gravityY: 600, scale: { start: 0.9, end: 0 }, tint: [0xffe08a, 0xff9a2f], lifespan: 700, frequency: -1, blendMode: 'ADD' }).setDepth(6);
    if (!calm) this.time.addEvent({ delay: 900, loop: true, callback: () => sparks.explode(14) });

    // Машина въезжает слева, у ворот ждёт шлагбаум и уезжает за ворота (уменьшается — вдаль).
    const car = this.add.image(v.x - 300, GROUND_Y + 150, 'car').setOrigin(0.5, 1).setScale(0.42).setDepth(10);
    const lights = this.add.image(car.x + 170, car.y - 70, 'glow').setTint(0xfff1c0).setBlendMode(Phaser.BlendModes.ADD).setScale(2.2, 1).setAlpha(0.6).setDepth(10);
    const follow = () => lights.setPosition(car.x + 175 * (car.scale / 0.42), car.y - 70 * (car.scale / 0.42)).setScale(2.2 * (car.scale / 0.42), car.scale / 0.42);
    this.tweens.add({ targets: car, x: GATE_X - 30, duration: 2600, delay: 300, ease: 'Sine.out', onUpdate: follow });
    this.at(2900, () => {
      sfx.key();
      this.tweens.add({ targets: bar, angle: -80, duration: 700, ease: 'Back.out' });
      beams.forEach((b) => this.tweens.add({ targets: b, alpha: 0.7, duration: 300 }));
      this.time.delayedCall(250, () => sfx.unlock());
    });
    this.at(3900, () => {
      car.setDepth(5.5);
      lights.setDepth(5.5);
      this.tweens.add({ targets: car, y: GROUND_Y - 20, x: GATE_X + 20, scale: 0.2, alpha: 0, duration: 2000, ease: 'Sine.in', onUpdate: follow });
      this.tweens.add({ targets: lights, alpha: 0, duration: 2000 });
    });
    this.at(5600, () => sfx.win());

    // Название мира и фраза.
    const title = text(this, W / 2, Math.max(v.y + 200, 300), tk('world.factory'), 96, '#d8f2ff', true, { w: W - 160 }).setDepth(30).setAlpha(0);
    title.setShadow(0, 0, '#3fb8ff', 28, true, true);
    const line = text(this, W / 2, title.y + 150, t('factory_intro_text'), 46, C.text, true, { w: W - 160, lines: 2 }).setDepth(30).setAlpha(0);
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
    markTip('world_factory');
    this.cameras.main.fadeOut(400, 8, 10, 20);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Menu'));
  }
}
