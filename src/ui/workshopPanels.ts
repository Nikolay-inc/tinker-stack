// Окна мастерской (по образцу src/ui/villagePanels.ts Glowtrail): постройка — описание, ступени, «было → станет»,
// цена и покупка; репутация. Покупки — через src/workshopStore.ts, анимацию на карте играет сцена (host).

import Phaser from 'phaser';
import { sfx } from '../audio';
import { buildingDef, buildingStep, decorOwned, decorPlaced, nextStep, nextToRestore, reputation, roadNextPrice, roadStep } from '../core/workshop';
import { decorType, decorVariantPrice, decorVariants, REPUTATION_BOLTS, REPUTATION_STEP, type DistrictId } from '../core/workshopData';
import { t, tk } from '../i18n';
import { buyBuilding, buyRoadStep, removeDecor, setDecor, workshopNow } from '../workshopStore';
import { richText } from './currency';
import { Button, HAND_TIP } from './draw';
import { Modal } from './Modal';
import { showNotEnough } from './notEnough';
import { C } from './theme';
import { TYPE } from './typo';
import { uiText } from './UIText';
import { ART_RES, buildingKey, decorTexKey, roadKey } from './workshopArt';
import { ART_H, ART_W } from './workshopLayout';

export interface WorkshopHost extends Phaser.Scene {
  district: DistrictId;
  /** Украшение встало в слот — «пружинка» на карте. */
  playDecor(slot: number): void;
  /** Дорога стала лучше — вспышка на карте. */
  playRoad(i: number): void;
  /** Перерисовать карту и шапку после покупки. */
  refresh(): void;
  /** Анимация новой ступени постройки на карте. */
  playStep(id: string, from: number, to: number): void;
  /** Окно, открытое сейчас (тапы по карте под ним не проходят). */
  modal?: Modal;
  /** Первое восстановление: рука показывает кнопку в окне. */
  teachFirst: boolean;
}

export const buildingName = (id: string) => tk(`building.${id}.name`);
export const stepName = (step: number) => tk(`ws_step_${step}`);

function track(host: WorkshopHost, m: Modal) {
  host.modal = m;
  const close = m.close.bind(m);
  m.close = (silent = false) => {
    if (host.modal === m) host.modal = undefined;
    close(silent);
  };
  return m;
}

/** Три ступени кружками (закрашены пройденные) — рядом с названием ступени. */
function stepPips(scene: Phaser.Scene, step: number) {
  const c = scene.add.container(0, 0);
  const label = uiText(scene, 0, 0, stepName(step), { w: 420, lines: 1, size: TYPE.body, color: step ? '#ffd45a' : C.textDim, originX: 0, align: 'left' });
  const g = scene.add.graphics();
  for (let i = 0; i < 3; i++) {
    g.fillStyle(0x000000, 0.4);
    g.fillCircle(i * 40, 0, 15);
    g.fillStyle(i < step ? 0xffc23d : 0x5a4636, 1);
    g.fillCircle(i * 40, -2, 12);
  }
  const w = 80 + 30 + label.width;
  g.setX(-w / 2 + 15);
  label.setX(-w / 2 + 120);
  c.add([g, label]);
  return { c, w };
}

/** Рисунок постройки на ступени — для окна. */
function art(scene: Phaser.Scene, id: string, step: number, w: number) {
  return scene.add.image(0, 0, buildingKey(id, step)).setScale(w / (ART_W * ART_RES));
}

/** Окно постройки: описание, ступень, «было → станет», цена и кнопка следующей ступени. */
export function showBuilding(host: WorkshopHost, id: string) {
  const scene = host;
  const v = workshopNow();
  const def = buildingDef(id)!;
  const step = buildingStep(v.w, id);
  const next = nextStep(v.w, id);
  const m = track(host, new Modal(scene, { w: 900 }));
  const title = uiText(scene, 0, 0, buildingName(id), { w: m.titleW, lines: 2, size: TYPE.title * 1.15 });
  m.add(title, title.height);
  const pips = stepPips(scene, step);
  m.add(pips.c, 40, 14);
  // Было → станет (на тюнинге — одна картинка).
  const imgH = (ART_H / ART_W) * 300;
  if (next) {
    const arrow = scene.add.graphics();
    arrow.fillStyle(C.brass, 1);
    arrow.fillTriangle(-16, -26, -16, 26, 22, 0);
    m.row(
      [
        { obj: art(scene, id, step, 300).setAlpha(0.9), w: 300 },
        { obj: arrow, w: 50 },
        { obj: art(scene, id, next.step, 300), w: 300 },
      ],
      imgH,
    );
  } else m.add(art(scene, id, step, 420), (ART_H / ART_W) * 420);
  const text = uiText(scene, 0, 0, tk(`building.${id}.text`), { w: m.inner, lines: 3, size: TYPE.body, color: C.textDim, bold: false });
  m.add(text, text.height);
  if (!next) {
    const done = uiText(scene, 0, 0, t('ws_maxed'), { w: m.inner, lines: 2, size: TYPE.body, color: '#ffd45a' });
    m.add(done, done.height);
    m.buttons([new Button(scene, 0, 0, { w: 300, h: 120, label: t('ok'), onClick: () => m.close() })]);
    m.open();
    return m;
  }
  const first = next.step === 1 ? nextToRestore(v.w, def.district) : null;
  if (next.step === 1 && first && first.id !== id) {
    const hint = uiText(scene, 0, 0, t('ws_not_next', { name: buildingName(first.id) }), { w: m.inner, lines: 2, size: TYPE.body, color: '#ffb38a' });
    m.add(hint, hint.height);
    m.buttons([new Button(scene, 0, 0, { w: 300, h: 120, label: t('ok'), onClick: () => m.close() })]);
    m.open();
    return m;
  }
  const price = next.bolts ? richText(scene, 0, 0, t('ws_price', { n: next.bolts }), TYPE.body * 1.15, '#ffe8b0', true, m.inner) : uiText(scene, 0, 0, t('ws_free'), { w: m.inner, lines: 1, size: TYPE.body * 1.15, color: '#9be37a' });
  m.add(price, price.height);
  const buy = new Button(scene, 0, 0, {
    w: 420,
    h: 130,
    label: tk(`ws_do_${next.step}`),
    primary: true,
    onClick: () => {
      const r = buyBuilding(id);
      if (r === 'notEnoughBolts') {
        m.close(true);
        showNotEnough(scene, 'bolts', next.bolts - workshopNow().bolts);
        return;
      }
      if (typeof r === 'string') return;
      m.close(true);
      host.playStep(id, step, r.step);
    },
  });
  m.buttons([buy]);
  m.open();
  if (host.teachFirst) {
    // Первое восстановление: рука нажимает на кнопку в окне.
    buy.pulse(true);
    const b = buy.getBounds();
    const hand = scene.add.image(b.centerX + 40, b.centerY + 30, 'hand').setOrigin(HAND_TIP.x, HAND_TIP.y).setScale(0.75).setDepth(150);
    m.root.add(hand);
    scene.tweens.add({ targets: hand, scale: 0.64, duration: 160, yoyo: true, hold: 120, repeat: -1, repeatDelay: 500 });
  }
  return m;
}

/** Окно «Репутация мастерской»: за что растёт и сколько болтов уже дала. */
export function showReputation(host: WorkshopHost) {
  sfx.tap();
  const rep = reputation(workshopNow().w);
  const m = track(host, new Modal(host, { w: 880 }));
  const title = uiText(host, 0, 0, t('ws_rep_title'), { w: m.titleW, lines: 1, size: TYPE.title });
  m.add(title, title.height);
  const body = richText(host, 0, 0, t('ws_rep_text', { step: REPUTATION_STEP, bolts: REPUTATION_BOLTS, got: rep.bolts }), TYPE.body, C.textDim, false, m.inner, 4);
  m.add(body, body.height);
  m.buttons([new Button(host, 0, 0, { w: 300, h: 120, label: t('ok'), onClick: () => m.close() })]);
  m.open();
  return m;
}

// ---------------------------------------------------------------------------
// Украшения

/** Окно слота: варианты украшения карточками (стоит / куплено / цена), «Убрать». */
export function showDecor(host: WorkshopHost, slot: number) {
  const scene = host;
  const d = host.district;
  const v = workshopNow();
  const type = decorType(slot);
  const n = decorVariants(slot);
  const placed = decorPlaced(v.w, d, slot);
  const m = track(host, new Modal(scene, { w: 960 }));
  const title = uiText(scene, 0, 0, tk(`decor.${type}`), { w: m.titleW, lines: 1, size: TYPE.title });
  m.add(title, title.height);
  const hint = uiText(scene, 0, 0, t('decor_text'), { w: m.inner, lines: 2, size: TYPE.caption, color: C.textDim, bold: false });
  m.add(hint, hint.height);
  const gap = 14;
  const cw = Math.min(160, (m.inner - gap * (n - 1)) / n);
  const ch = 230;
  const cards = Array.from({ length: n }, (_, k) => {
    const c = scene.add.container(0, 0);
    const owned = decorOwned(v.w, d, slot, k);
    const g = scene.add.graphics();
    g.fillStyle(k === placed ? 0x3d5a24 : 0x2a1c12, 1);
    g.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 18);
    g.lineStyle(4, k === placed ? 0x9be37a : C.brassDark, 1);
    g.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 18);
    const img = scene.add.image(0, -ch / 2 + 16, decorTexKey(type, k)).setOrigin(0.5, 0);
    img.setScale(Math.min((cw - 20) / img.width, 140 / img.height));
    const price = decorVariantPrice(d, k);
    const label =
      k === placed
        ? uiText(scene, 0, ch / 2 - 34, t('decor_placed'), { w: cw - 12, lines: 1, size: TYPE.caption, color: '#9be37a' })
        : owned
          ? uiText(scene, 0, ch / 2 - 34, t('decor_owned'), { w: cw - 12, lines: 1, size: TYPE.caption, color: C.text })
          : richText(scene, 0, ch / 2 - 34, `${price.amount} {${price.currency === 'coins' ? 'coin' : 'bolt'}}`, TYPE.caption, '#ffe8b0', true, cw - 12);
    const zone = scene.add.zone(0, 0, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => pickDecor(host, m, slot, k));
    c.add([g, img, label, zone]);
    return { obj: c, w: cw };
  });
  m.row(cards, ch, 24);
  const btns = [new Button(scene, 0, 0, { w: 280, h: 120, label: t('decor_done'), primary: true, onClick: () => m.close() })];
  if (placed >= 0)
    btns.unshift(
      new Button(scene, 0, 0, {
        w: 280,
        h: 120,
        icon: 'trash',
        label: t('decor_remove'),
        onClick: () => {
          removeDecor(d, slot);
          sfx.drop();
          m.close(true);
          host.refresh();
        },
      }),
    );
  m.buttons(btns);
  m.open();
  return m;
}

function pickDecor(host: WorkshopHost, m: Modal, slot: number, variant: number) {
  const d = host.district;
  const r = setDecor(d, slot, variant);
  if (r === 'notEnoughCoins' || r === 'notEnoughBolts') {
    const kind = r === 'notEnoughCoins' ? 'coins' : 'bolts';
    const price = decorVariantPrice(d, variant).amount;
    const have = workshopNow()[kind];
    m.close(true);
    showNotEnough(host, kind, price - have);
    return;
  }
  if (typeof r === 'string') return;
  sfx.place(2);
  m.close(true);
  host.refresh();
  host.playDecor(slot);
}

// ---------------------------------------------------------------------------
// Подъездные дороги

/** Образец дороги на ступени: покрытие, бордюр, разметка и фонарики. */
export function roadSwatch(scene: Phaser.Scene, step: number, w: number, h: number) {
  const c = scene.add.container(0, 0);
  const ts = scene.add.tileSprite(0, 0, w, h, roadKey(step));
  const g = scene.add.graphics();
  if (step >= 2) {
    g.fillStyle(0x9b958c, 1);
    g.fillRect(-w / 2, -h / 2 - 6, w, 6);
    g.fillRect(-w / 2, h / 2, w, 6);
  }
  if (step >= 3) {
    g.fillStyle(0xf2efe6, 0.9);
    for (let x = -w / 2 + 12; x < w / 2 - 30; x += 60) g.fillRect(x, -4, 32, 8);
    for (const x of [-w / 2 + 30, w / 2 - 30]) drawLampAt(g, x, -h / 2 - 6, 1.3);
  }
  g.lineStyle(3, C.brassDark, 1);
  g.strokeRect(-w / 2, -h / 2 - (step >= 2 ? 6 : 0), w, h + (step >= 2 ? 12 : 0));
  c.add([ts, g]);
  return c;
}

/** Фонарик-столбик (низ — в точке x, y). */
export function drawLampAt(g: Phaser.GameObjects.Graphics, x: number, y: number, k = 1) {
  g.fillStyle(0xffe6a0, 0.18);
  g.fillCircle(x, y - 52 * k, 24 * k);
  g.fillStyle(0x2b2f33, 1);
  g.fillRect(x - 3 * k, y - 48 * k, 6 * k, 48 * k);
  g.fillRect(x - 7 * k, y - 4 * k, 14 * k, 4 * k);
  g.fillStyle(0x3a3f45, 1);
  g.fillRect(x - 8 * k, y - 60 * k, 16 * k, 8 * k);
  g.fillStyle(0xfff1c4, 1);
  g.fillCircle(x, y - 50 * k, 5 * k);
}

/** Окно дороги: ступень, «было → станет», цена в монетах, «Улучшить дорогу». */
export function showRoad(host: WorkshopHost, i: number) {
  const scene = host;
  const d = host.district;
  const v = workshopNow();
  const step = roadStep(v.w, d, i);
  const price = roadNextPrice(v.w, d, i);
  const m = track(host, new Modal(scene, { w: 900 }));
  const title = uiText(scene, 0, 0, tk(`road_name_${i}`), { w: m.titleW, lines: 1, size: TYPE.title * 1.1 });
  m.add(title, title.height);
  const now = uiText(scene, 0, 0, tk(`road_step_${step}`), { w: m.inner, lines: 1, size: TYPE.body, color: step ? '#ffd45a' : C.textDim });
  m.add(now, now.height);
  if (price !== null) {
    const arrow = scene.add.graphics();
    arrow.fillStyle(C.brass, 1);
    arrow.fillTriangle(-16, -26, -16, 26, 22, 0);
    m.row(
      [
        { obj: roadSwatch(scene, step, 300, 110), w: 300 },
        { obj: arrow, w: 50 },
        { obj: roadSwatch(scene, step + 1, 300, 110), w: 300 },
      ],
      190,
    );
    const next = uiText(scene, 0, 0, tk(`road_step_${step + 1}`), { w: m.inner, lines: 1, size: TYPE.caption, color: C.textDim });
    m.add(next, next.height);
    const pr = richText(scene, 0, 0, t('road_price', { n: price }), TYPE.body * 1.15, '#ffe8b0', true, m.inner);
    m.add(pr, pr.height);
    m.buttons([
      new Button(scene, 0, 0, {
        w: 420,
        h: 130,
        label: t('road_do'),
        primary: true,
        onClick: () => {
          const r = buyRoadStep(d, i);
          if (r === 'notEnoughCoins') {
            m.close(true);
            showNotEnough(scene, 'coins', price - workshopNow().coins);
            return;
          }
          if (typeof r === 'string') return;
          sfx.merge(2);
          m.close(true);
          host.refresh();
          host.playRoad(i);
        },
      }),
    ]);
  } else {
    m.add(roadSwatch(scene, 3, 420, 120), 190);
    const done = uiText(scene, 0, 0, t('road_maxed'), { w: m.inner, lines: 2, size: TYPE.body, color: '#ffd45a' });
    m.add(done, done.height);
    m.buttons([new Button(scene, 0, 0, { w: 300, h: 120, label: t('ok'), onClick: () => m.close() })]);
  }
  m.open();
  return m;
}
