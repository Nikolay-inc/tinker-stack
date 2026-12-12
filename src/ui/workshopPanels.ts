// Окна мастерской (по образцу src/ui/villagePanels.ts Glowtrail): постройка — описание, ступени, «было → станет»,
// цена и покупка; репутация. Покупки — через src/workshopStore.ts, анимацию на карте играет сцена (host).

import Phaser from 'phaser';
import { sfx } from '../audio';
import { buildingStep, nextStep, nextToRestore, reputation, buildingDef } from '../core/workshop';
import { REPUTATION_BOLTS, REPUTATION_STEP } from '../core/workshopData';
import { t, tk } from '../i18n';
import { buyBuilding, workshopNow } from '../workshopStore';
import { richText } from './currency';
import { Button, HAND_TIP } from './draw';
import { Modal } from './Modal';
import { showNotEnough } from './notEnough';
import { C } from './theme';
import { TYPE } from './typo';
import { uiText } from './UIText';
import { ART_RES, buildingKey } from './workshopArt';
import { ART_H, ART_W } from './workshopLayout';

export interface WorkshopHost extends Phaser.Scene {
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
