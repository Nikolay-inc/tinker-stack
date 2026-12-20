// Окна мастерской (по образцу src/ui/villagePanels.ts Glowtrail): постройка — описание, ступени, «было → станет»,
// цена и покупка; репутация. Покупки — через src/workshopStore.ts, анимацию на карте играет сцена (host).

import { repNow } from '../orders';
import Phaser from 'phaser';
import { sfx } from '../audio';
import { buildingDef, buildingStep, carDone, carNextNeed, carReady, carStage, decorOwned, decorPlaced, nextStep, nextToRestore, restoredCount, roadNext, roadNextPrice, roadSteps } from '../core/workshop';
import { CAR_OF, CAR_STAGES, decorType, decorVariantPrice, decorVariants, REP_TIERS, REPUTATION_BOLTS, REPUTATION_STEP, type DistrictId } from '../core/workshopData';
import { t, tk } from '../i18n';
import { buildCar, buyBuilding, buyRoadStep, claimTuning, removeDecor, setDecor, tuningGift, workshopNow } from '../workshopStore';
import { richText } from './currency';
import { Button, drawIcon, drawStar, HAND_TIP, text } from './draw';
import { SKINS } from '../core/skins';
import { skinIcon } from './skinPreview';
import { Modal } from './Modal';
import { showNotEnough } from './notEnough';
import { C } from './theme';
import { TYPE } from './typo';
import { uiText } from './UIText';
import { carStageKey } from './carFrames';
import { ART_RES, buildingKey, createBuildingTextures, createCarTextures, createYardTextures, decorPreviewKey, dreamCarKey, roadKey } from './workshopArt';
import { ART_H, ART_W } from './workshopLayout';
import { card, plate, uiOn } from './uiArt';
import { stepStars } from './stepStars';
import { artOn } from './art';
import { roadLook, roadSampleKey } from './yardRoad';

export interface WorkshopHost extends Phaser.Scene {
  district: DistrictId;
  /** Украшение встало в слот — «пружинка» на карте. */
  playDecor(slot: number): void;
  /** Дорога стала лучше — вспышка на карте. */
  playRoad(i: number): void;
  /** Перерисовать карту и шапку после покупки. */
  refresh(): void;
  /** Собран новый этап машины — анимация на площадке (последний — выезд на трассу). */
  playCar(stage: number): void;
  /** Анимация новой ступени постройки на карте. */
  playStep(id: string, from: number, to: number): void;
  /** Окно, открытое сейчас (тапы по карте под ним не проходят). */
  modal?: Modal;
  /** Первое восстановление: рука показывает кнопку в окне. */
  teachFirst: boolean;
}

export const buildingName = (id: string) => tk(`building.${id}.name`);
export const stepName = (step: number) => tk(`ws_step_${step}`);

export function track(host: WorkshopHost, m: Modal) {
  host.modal = m;
  const close = m.close.bind(m);
  m.close = (silent = false) => {
    if (host.modal === m) host.modal = undefined;
    close(silent);
  };
  return m;
}

/** Три ступени кружками (закрашены пройденные) — рядом с названием ступени. */
/**
 * Ступень постройки в окне (после аудита сборки 65 — вместо точек): те же звёзды, что на бирке во дворе, крупнее, и
 * подпись «Ступень 2 из 3 · Улучшено» (у руин — «Руины»).
 */
function stepPips(scene: Phaser.Scene, step: number) {
  const c = scene.add.container(0, 0);
  const stars = stepStars(scene, step, 30);
  const str = step ? `${t('ws_step_of', { n: step })} · ${stepName(step)}` : stepName(step);
  const label = uiText(scene, 0, 0, str, { w: 620, lines: 1, size: TYPE.body, color: step ? '#ffd45a' : C.textDim, originX: 0, align: 'left' });
  const w = stars.w + 24 + label.width * label.scaleX;
  stars.c.setX(-w / 2);
  label.setX(-w / 2 + stars.w + 24);
  c.add([stars.c, label]);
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
  const m = track(host, new Modal(scene, { w: 960 }));
  // Главное в окне — постройка: заголовок на ленте скромнее (в одну строку, если влезает), картинки крупно.
  m.title(buildingName(id), TYPE.title * 0.8);
  const pips = stepPips(scene, step);
  m.add(pips.c, 64, 14);
  // Было → станет (на тюнинге — одна картинка).
  const IW = 390;
  const imgH = (ART_H / ART_W) * IW;
  if (next) {
    const arrow = scene.add.graphics();
    arrow.fillStyle(C.brass, 1);
    arrow.fillTriangle(-16, -26, -16, 26, 22, 0);
    m.row(
      [
        { obj: art(scene, id, step, IW).setAlpha(0.9), w: IW },
        { obj: arrow, w: 44 },
        { obj: art(scene, id, next.step, IW), w: IW },
      ],
      imgH,
    );
  } else m.add(art(scene, id, step, 480), (ART_H / ART_W) * 480);
  // Что даёт следующая ступень: на картинках «было → станет» разница бывает едва заметна.
  if (next) {
    const gives = uiText(scene, 0, 0, tk(`ws_gives_${next.step}`), { w: m.inner, lines: 2, size: TYPE.caption, color: '#ffe8b0', bold: false });
    m.add(gives, gives.height);
  }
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
  // Цена — на кнопке («Улучшить · 3 [болт]»); бесплатное первое восстановление — строкой над ней.
  if (!next.bolts) {
    const free = uiText(scene, 0, 0, t('ws_free'), { w: m.inner, lines: 1, size: TYPE.body * 1.15, color: '#9be37a' });
    m.add(free, free.height);
  }
  const buy = new Button(scene, 0, 0, {
    w: 420,
    h: 130,
    label: next.bolts ? `${tk(`ws_do_${next.step}`)} · ${next.bolts}` : tk(`ws_do_${next.step}`),
    suffix: next.bolts ? 'bolt' : undefined,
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

/**
 * Окно «Восстановлено!» / «Улучшено!» / «Тюнинг!» (по образцу окна новой постройки Glowtrail): на ленте — ступень,
 * крупно постройка на вращающихся лучах с искрами, название, рядом радостный енот; «Отлично!».
 */
export function showStepDone(host: WorkshopHost, id: string, step: number, raccoon: string | null, onClose: () => void) {
  const scene = host;
  const m = track(host, new Modal(scene, { w: 880, onClose }));
  m.title(`${stepName(step)}!`, TYPE.title * 1.1);
  const AW = 520;
  const AH = (ART_H / ART_W) * AW;
  const c = scene.add.container(0, 0);
  // Лучи «солнышком» — медленно вращаются за постройкой.
  const rays = scene.add.graphics();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    rays.fillStyle(i % 2 ? 0xffd36b : 0xffa83a, i % 2 ? 0.22 : 0.14);
    rays.slice(0, 0, AH * 0.78, a - 0.11, a + 0.11, false);
    rays.fillPath();
  }
  const glow = scene.add.image(0, 0, 'glow').setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55).setDisplaySize(AH * 1.2, AH * 1.2);
  const img = art(scene, id, step, AW).setY(8);
  c.add([rays, glow, img]);
  scene.tweens.add({ targets: rays, angle: 360, duration: 14000, repeat: -1 });
  scene.tweens.add({ targets: img, scale: { from: img.scale * 0.6, to: img.scale }, duration: 520, ease: 'Back.out' });
  // Искры-звёздочки вокруг.
  for (let i = 0; i < 7; i++) {
    const st = scene.add.graphics();
    drawStar(st, 0, 0, 34 + (i % 3) * 12, 0xffe08a);
    const a = (i / 7) * Math.PI * 2 + 0.3;
    st.setPosition(Math.cos(a) * AW * 0.48, Math.sin(a) * AH * 0.42).setAlpha(0);
    c.add(st);
    scene.tweens.add({ targets: st, alpha: { from: 0, to: 1 }, scale: { from: 0.4, to: 1.1 }, angle: 90, duration: 700, delay: 250 + i * 90, yoyo: true, repeat: -1, repeatDelay: 400, ease: 'Sine.inOut' });
  }
  if (raccoon) {
    const rc = scene.add.image(-m.inner / 2 + 95, AH / 2 + 10, raccoon).setOrigin(0.5, 1);
    rc.setScale(250 / rc.height);
    c.add(rc);
    scene.tweens.add({ targets: rc, y: rc.y - 18, duration: 300, delay: 300, yoyo: true, repeat: 2, ease: 'Quad.out' });
  }
  m.add(c, AH, 10);
  const name = uiText(scene, 0, 0, buildingName(id), { w: m.inner, lines: 1, size: TYPE.body * 1.25, color: C.text });
  m.add(name, name.height);
  m.buttons([new Button(scene, 0, 0, { w: 420, h: 130, label: t('ws_step_great'), primary: true, onClick: () => m.close() })]);
  sfx.win();
  m.open();
  return m;
}

/** Окно «Репутация мастерской»: за что растёт (постройки, украшения, заказы), болты за уровни и ступени с наградами. */
export function showReputation(host: WorkshopHost) {
  sfx.tap();
  const rep = repNow();
  const m = track(host, new Modal(host, { w: 900 }));
  const title = uiText(host, 0, 0, t('ws_rep_title'), { w: m.titleW, lines: 1, size: TYPE.title });
  m.addTitle(title, title.height);
  m.text(t('orders_rep', { n: rep.level, tier: tk(`rep_tier_${rep.tier}`) }), TYPE.body, '#ffd36b', 2, true);
  const body = richText(host, 0, 0, t('ws_rep_text', { step: REPUTATION_STEP, bolts: REPUTATION_BOLTS, got: rep.bolts }), TYPE.caption, C.textDim, false, m.inner, 7);
  m.add(body, body.height);
  // Ступени: уровень, название, награда; достигнутые — с галочкой.
  REP_TIERS.forEach((tier, i) => {
    if (i === 0) return;
    const got = rep.tier >= i;
    const row = host.add.container(0, 0);
    const g = host.add.graphics();
    // Картинками (10В.5) — строка на карточке panel_small, достигнутая — зелёная подсветка рамкой.
    const pl = card(host, 0, 0, m.inner, 88, 0.4);
    if (pl) {
      row.add(pl);
      if (got) {
        g.lineStyle(4, C.good, 0.9);
        g.strokeRoundedRect(-m.inner / 2 + 3, -41, m.inner - 6, 82, 16);
      }
    } else {
      g.fillStyle(got ? 0x2a3a1a : 0x000000, got ? 0.8 : 0.28);
      g.fillRoundedRect(-m.inner / 2, -44, m.inner, 88, 20);
    }
    const ck = host.add.graphics().setPosition(-m.inner / 2 + 44, 0);
    if (got) drawIcon(ck, 'check', 40, C.good);
    else drawIcon(ck, 'lock', 36, 0x8a6a40);
    const name = uiText(host, -m.inner / 2 + 84, 0, t('rep_tier_row', { n: tier.level, tier: tk(`rep_tier_${i}`) }), { w: m.inner - 300, lines: 2, size: TYPE.caption, color: got ? '#ffe8b0' : C.textDim, originX: 0, align: 'left' });
    const coins = richText(host, m.inner / 2 - 100, 0, `+${tier.bolts} {bolt}`, TYPE.caption + 2, '#ffd45a', true, 180);
    row.add([g, ck, name, coins]);
    m.add(row, 96);
  });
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
  m.addTitle(title, title.height);
  const hint = uiText(scene, 0, 0, t('decor_text'), { w: m.inner, lines: 2, size: TYPE.caption, color: C.textDim, bold: false });
  m.add(hint, hint.height);
  // Карточки крупные (после аудита сборки 65): три варианта — один ряд во всю ширину окна, 4–5 — два ряда (3 + 1–2).
  // Сверху — крупный образец украшения, под ним — плашка: цена, «Куплено» или «Стоит» (стоящий — в зелёной рамке).
  const gap = 20;
  const cw = Math.floor((m.inner - gap * 2) / 3);
  const ch = 330;
  const plateH = 66;
  const cards = Array.from({ length: n }, (_, k) => {
    const c = scene.add.container(0, 0);
    const owned = decorOwned(v.w, d, slot, k);
    const on = k === placed;
    const g = scene.add.graphics();
    const pl = card(scene, 0, 0, cw, ch, 0.4);
    if (pl) c.add(pl);
    else {
      g.fillStyle(on ? 0x3d5a24 : 0x2a1c12, 1);
      g.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 18);
      g.lineStyle(4, C.brassDark, 1);
      g.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 18);
    }
    if (on || owned) {
      g.lineStyle(on ? 8 : 4, 0x9be37a, on ? 1 : 0.55);
      g.strokeRoundedRect(-cw / 2 + 4, -ch / 2 + 4, cw - 8, ch - 8, 18);
    }
    // Образец — всё место над плашкой.
    const top = -ch / 2 + 26;
    const ph = ch - 26 - 22 - plateH - 16;
    const img = scene.add.image(0, top + ph / 2, decorPreviewKey(scene, type, k));
    img.setScale(Math.min((cw - 56) / img.width, ph / img.height));
    const py = ch / 2 - 22 - plateH / 2;
    const pw = cw - 44;
    const back = uiOn(scene, 'pill') ? plate(scene, 'pill', 0, py, pw, plateH) : null;
    if (!back) {
      g.fillStyle(0x120a05, 0.75);
      g.fillRoundedRect(-pw / 2, py - plateH / 2, pw, plateH, plateH / 2);
    }
    const parts: Phaser.GameObjects.GameObject[] = [g, img];
    if (back) parts.splice(0, 0, back);
    if (on || owned) {
      const color = on ? '#9be37a' : '#e8f0d0';
      const label = uiText(scene, 0, py, t(on ? 'decor_placed' : 'decor_owned'), { w: pw - 54, lines: 1, size: 34, minScale: 1, color });
      const tick = scene.add.graphics();
      drawIcon(tick, 'check', 28, on ? 0x9be37a : 0xe8f0d0);
      // Галочка и подпись — одной группой по центру плашки.
      const lw = label.width * label.scaleX;
      label.setX(17);
      tick.setPosition(17 - lw / 2 - 20, py);
      parts.push(label, tick);
    } else {
      const price = decorVariantPrice(d, k);
      parts.push(richText(scene, 0, py, `${price.amount} {${price.currency === 'coins' ? 'coin' : 'bolt'}}`, TYPE.caption, '#ffe8b0', true, pw - 24));
    }
    const zone = scene.add.zone(0, 0, cw, ch).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => pickDecor(host, m, slot, k));
    c.add([...parts, zone]);
    return { obj: c, w: cw };
  });
  for (let i = 0; i < cards.length; i += 3) m.row(cards.slice(i, i + 3), ch, gap);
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
/** Образец покрытия ступени (w × h): картинками — кусок дороги двора поперёк его земли (yardRoad.ts), в коде — плитка. */
export function roadSwatch(scene: Phaser.Scene, d: DistrictId, step: number, w: number, h: number) {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  if (artOn()) {
    c.add(scene.add.image(0, 0, roadSampleKey(scene, d, step, w, h)));
    if (step >= 3) for (const x of [-w / 2 + 34, w / 2 - 34]) drawLampAt(g, x, -h * 0.26, 1.1);
    g.lineStyle(4, C.brassDark, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    c.add(g);
    return c;
  }
  createYardTextures(scene); // уход из мастерской их удаляет (releaseWorkshopArt), а окно бывает и на уровне
  const ts = scene.add.tileSprite(0, 0, w, h, roadKey(step));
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

/** Название покрытия: у «Завода» дорога уже асфальтовая — «Разбитый асфальт» и «Ямочный ремонт». */
export const roadStepName = (d: DistrictId, step: number) => tk(roadLook(d) === 'paved' && step < 2 ? `road_step_f_${step}` : `road_step_${step}`);

/** Полоса из 4 участков дороги (от въезда): образец покрытия каждого, следующий — в жёлтой рамке со стрелкой. */
function roadStrip(scene: Phaser.Scene, d: DistrictId, steps: readonly number[], next: number, width: number) {
  const c = scene.add.container(0, 0);
  const n = steps.length;
  const gap = 14;
  const cw = (width - gap * (n - 1)) / n;
  const ch = 120;
  const g = scene.add.graphics();
  steps.forEach((s, i) => {
    const x = -width / 2 + cw / 2 + i * (cw + gap);
    const sw = roadSwatch(scene, d, s, Math.round(cw), ch);
    sw.setPosition(x, 0);
    c.add(sw);
    const num = uiText(scene, x, ch / 2 + 26, String(i + 1), { w: cw, lines: 1, size: TYPE.caption, color: i === next ? '#ffd45a' : C.textDim });
    c.add(num);
    if (i === next) {
      g.lineStyle(6, 0xffc23d, 1);
      g.strokeRoundedRect(x - cw / 2 - 5, -ch / 2 - 5, cw + 10, ch + 10, 14);
    }
  });
  c.add(g);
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

/**
 * Окно дороги двора (одна на район, 10В.6): полоса из 4 участков от въезда с покрытием каждого, следующий участок —
 * «было → станет», цена в монетах, «Уложить участок». Готова — вся полоса с разметкой.
 */
export function showRoad(host: WorkshopHost) {
  const scene = host;
  const d = host.district;
  const v = workshopNow();
  const steps = roadSteps(v.w, d);
  const next = roadNext(v.w, d);
  const price = roadNextPrice(v.w, d);
  const m = track(host, new Modal(scene, { w: 900 }));
  const title = uiText(scene, 0, 0, t('road_name'), { w: m.titleW, lines: 1, size: TYPE.title * 1.1 });
  m.addTitle(title, title.height);
  const about = uiText(scene, 0, 0, t('road_about'), { w: m.inner, lines: 3, size: TYPE.caption, color: C.textDim, bold: false });
  m.add(about, about.height);
  m.add(roadStrip(scene, d, steps, next?.i ?? -1, m.inner), 190);
  if (next && price !== null) {
    const arrow = scene.add.graphics();
    arrow.fillStyle(C.brass, 1);
    arrow.fillTriangle(-16, -26, -16, 26, 22, 0);
    const what = uiText(scene, 0, 0, t('road_next', { n: next.i + 1, from: roadStepName(d, next.step), to: roadStepName(d, next.step + 1) }), {
      w: m.inner,
      lines: 2,
      size: TYPE.body,
      color: '#ffd45a',
    });
    m.add(what, what.height);
    m.row(
      [
        { obj: roadSwatch(scene, d, next.step, 300, 110), w: 300 },
        { obj: arrow, w: 50 },
        { obj: roadSwatch(scene, d, next.step + 1, 300, 110), w: 300 },
      ],
      140,
    );
    const pr = richText(scene, 0, 0, t('road_price', { n: price }), TYPE.body * 1.15, '#ffe8b0', true, m.inner);
    m.add(pr, pr.height);
    m.buttons([
      new Button(scene, 0, 0, {
        w: 420,
        h: 130,
        label: t('road_do'),
        primary: true,
        onClick: () => {
          const r = buyRoadStep(d);
          if (r === 'notEnoughCoins') {
            m.close(true);
            showNotEnough(scene, 'coins', price - workshopNow().coins);
            return;
          }
          if (typeof r === 'string') return;
          sfx.merge(2);
          m.close(true);
          host.refresh();
          host.playRoad(r.i);
        },
      }),
    ]);
  } else {
    const done = uiText(scene, 0, 0, t('road_maxed'), { w: m.inner, lines: 2, size: TYPE.body, color: '#ffd45a' });
    m.add(done, done.height);
    m.buttons([new Button(scene, 0, 0, { w: 300, h: 120, label: t('ok'), onClick: () => m.close() })]);
  }
  m.open();
  return m;
}

// ---------------------------------------------------------------------------
// Машина мечты

/** Название этапа i (0…7) машины района: как в настоящей реставрации, у болида — свои (10В.2). */
export const carStageName = (d: DistrictId, i: number) => tk(carStageKey(CAR_OF[d], i));

/**
 * Лента этапов (10В.2, после сборки 89 — два ряда по 4): миниатюра кадра машины в каждой ячейке (ячейка не ниже
 * `CAR_CELL_H` — 36 pt): собранные — ярко, следующий — в жёлтой рамке, будущие — затемнены.
 */
export const CAR_CELL_H = 108;
export function carRibbonCells(n: number, width: number, gap = 14) {
  const cols = Math.ceil(n / 2);
  const cw = (width - gap * (cols - 1)) / cols;
  const ch = Math.max(CAR_CELL_H, cw * 0.62);
  return Array.from({ length: n }, (_, i) => ({
    x: -width / 2 + cw / 2 + (i % cols) * (cw + gap),
    y: (Math.floor(i / cols) - 0.5) * (ch + gap),
    w: cw,
    h: ch,
  }));
}
function carRibbon(scene: Phaser.Scene, d: DistrictId, done: number, width: number) {
  const c = scene.add.container(0, 0);
  const n = CAR_STAGES.length;
  const cells = carRibbonCells(n, width);
  const g = scene.add.graphics();
  const frames = scene.add.graphics();
  c.add(g);
  for (let i = 0; i < n; i++) {
    const { x, y, w: cw, h: ch } = cells[i];
    const built = i < done;
    // Картинками (10В.5) — миниатюра в ячейке slot, следующий этап — жёлтая рамка подсветкой.
    if (uiOn(scene, 'slot')) c.add(plate(scene, 'slot', x, y, cw, ch, 0.3).setAlpha(built ? 1 : 0.75));
    else {
      g.fillStyle(0x000000, built ? 0.3 : 0.45);
      g.fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 12);
    }
    if (i === done) {
      frames.lineStyle(5, 0xffc23d, 1);
      frames.strokeRoundedRect(x - cw / 2 - 2, y - ch / 2 - 2, cw + 4, ch + 4, 14);
    }
    const im = scene.add.image(x, y + 4, dreamCarKey(d, i + 1));
    im.setScale(Math.min((cw - 22) / im.width, (ch - 26) / im.height));
    if (!built) im.setTint(i === done ? 0xb8ab9c : 0x5c5248).setAlpha(i === done ? 0.95 : 0.6);
    c.add(im);
    // Номер этапа в углу ячейки.
    const num = text(scene, x - cw / 2 + 24, y - ch / 2 + 24, String(i + 1), 36, built ? '#ffd45a' : '#a89a88', true);
    c.add(num);
  }
  c.add(frames);
  const h = cells[n - 1].y + cells[n - 1].h / 2 - (cells[0].y - cells[0].h / 2);
  return { c, h };
}

/** Общее начало окна машины: заголовок, кадр текущего этапа и лента этапов (добавляется вызовом ribbon). */
function carWindow(scene: Phaser.Scene, d: DistrictId, m: Modal) {
  const v = workshopNow();
  const done = carStage(v.w, d);
  createCarTextures(scene, d);
  const title = uiText(scene, 0, 0, tk(`car.${CAR_OF[d]}`), { w: m.titleW, lines: 1, size: TYPE.title * 1.1 });
  m.addTitle(title, title.height);
  const img = scene.add.image(0, 0, dreamCarKey(d, done));
  img.setScale(Math.min(m.inner / img.width, 600 / img.width, 330 / img.height));
  m.add(img, img.displayHeight + 10);
  // Под картинкой — следующий этап и условие, ниже — лента этапов миниатюрами (10В.2).
  const ribbon = () => {
    const r = carRibbon(scene, d, done, Math.min(m.inner, 820));
    m.add(r.c, r.h + 12);
    const prog = uiText(scene, 0, 0, t('car_progress', { n: done, total: CAR_STAGES.length }), { w: m.inner, lines: 1, size: TYPE.caption, color: C.textDim, bold: false });
    m.add(prog, prog.height);
  };
  return { v, done, ribbon };
}

/**
 * Окно готовой машины мечты (после сборки 89): финальный кадр, «Готово», полная лента и уже полученная награда
 * района. Открывается тапом по машине во дворе и по седану на трассе (за енотом).
 */
export function showCarDone(scene: Phaser.Scene, d: DistrictId, depth?: number) {
  const m = new Modal(scene, { w: 900, depth });
  const { ribbon } = carWindow(scene, d, m);
  {
    const txt = uiText(scene, 0, 0, t('car_done'), { w: m.inner, lines: 2, size: TYPE.body, color: '#ffd45a' });
    m.add(txt, txt.height);
    ribbon();
    const prize = SKINS.find((x) => x.source === 'district' && x.district === d);
    if (prize) {
      const row = scene.add.container(0, 0);
      const icon = skinIcon(scene, prize.id, 110).setPosition(-m.inner / 2 + 70, 0);
      const label = uiText(scene, -m.inner / 2 + 150, 0, t('car_done_reward', { slot: tk(`skin_slot_${prize.slot}`), name: tk(`skin.${prize.id}`) }), {
        w: m.inner - 170,
        lines: 3,
        size: TYPE.caption,
        color: C.text,
        bold: false,
        originX: 0,
        align: 'left',
      });
      row.add([icon, label]);
      m.add(row, Math.max(120, label.height));
    }
    m.buttons([new Button(scene, 0, 0, { w: 300, h: 120, label: t('ok'), primary: true, onClick: () => m.close() })]);
  }
  m.open();
  return m;
}

/** Окно машины мечты: рисунок, этапы, следующий этап — «Собрать» (бесплатно) или сколько построек нужно. */
export function showCar(host: WorkshopHost) {
  const scene = host;
  const d = host.district;
  if (carDone(workshopNow().w, d)) return track(host, showCarDone(scene, d));
  const m = track(host, new Modal(scene, { w: 900 }));
  const { v, done, ribbon } = carWindow(scene, d, m);
  const stage = carStageName(d, done);
  const next = uiText(scene, 0, 0, t('car_next', { stage }), { w: m.inner, lines: 2, size: TYPE.body, color: C.text });
  m.add(next, next.height);
  if (carReady(v.w, d)) {
    const free = uiText(scene, 0, 0, t('car_free'), { w: m.inner, lines: 2, size: TYPE.caption, color: '#9be37a', bold: false });
    m.add(free, free.height);
    ribbon();
    const btn = new Button(scene, 0, 0, {
      w: 440,
      h: 130,
      label: t('car_build', { stage }),
      primary: true,
      onClick: () => {
        const r = buildCar(d);
        if (typeof r !== 'number') return;
        sfx.merge(3);
        m.close(true);
        host.refresh();
        host.playCar(r);
      },
    });
    m.buttons([btn]);
  } else {
    const need = uiText(scene, 0, 0, t('car_need', { n: carNextNeed(v.w, d) ?? 0, have: restoredCount(v.w, d) }), { w: m.inner, lines: 2, size: TYPE.caption, color: C.textDim, bold: false });
    m.add(need, need.height);
    ribbon();
    m.buttons([new Button(scene, 0, 0, { w: 300, h: 120, label: t('ok'), onClick: () => m.close() })]);
  }
  return m.open();
}

// ---------------------------------------------------------------------------
// Награда испытания (как showBloomGift Glowtrail)

/** Окно после победы на испытании: что уже выдано (шаг дороги или монеты) и что ждёт в мастерской. */
export function showChallengeReward(scene: Phaser.Scene, gift: { road: string | null; coins: number }, o: { onWorkshop: () => void; onLater: () => void }) {
  const m = new Modal(scene, { w: 900, closable: false });
  const title = uiText(scene, 0, 0, t('gift_title'), { w: m.titleW, lines: 2, size: TYPE.title * 1.1, color: '#ffd45a' });
  m.addTitle(title, title.height);
  if (gift.road) {
    const [d, i] = gift.road.split(':') as [DistrictId, string];
    const step = workshopNow().w.roads[gift.road] ?? 1;
    m.add(roadSwatch(scene, d, step, 420, 110), 170);
    const txt = uiText(scene, 0, 0, t('gift_road', { n: Number(i) + 1, step: roadStepName(d, step) }), { w: m.inner, lines: 2, size: TYPE.body, color: C.text });
    m.add(txt, txt.height);
  } else {
    const txt = uiText(scene, 0, 0, t('gift_coins'), { w: m.inner, lines: 3, size: TYPE.body, color: C.text });
    m.add(txt, txt.height);
    const sum = richText(scene, 0, 0, `+${gift.coins} {coin}`, TYPE.title, '#ffe8b0', true, m.inner);
    m.add(sum, sum.height);
  }
  const tune = uiText(scene, 0, 0, t('gift_tuning'), { w: m.inner, lines: 3, size: TYPE.body, color: '#9be37a' });
  m.add(tune, tune.height);
  m.buttons([new Button(scene, 0, 0, { w: 460, h: 130, label: t('gift_to_ws'), primary: true, onClick: () => (m.close(true), o.onWorkshop()) })]);
  m.buttons([new Button(scene, 0, 0, { w: 300, h: 100, label: t('gift_later'), onClick: () => (m.close(true), o.onLater()) })], 40);
  return m.open();
}

/** Выбор постройки для бесплатного тюнинга: улучшенные постройки карточками; нет таких — «тюнинг ждёт». */
export function showTuningGift(host: WorkshopHost) {
  const scene = host;
  const gift = tuningGift();
  // Холсты есть только у построек открытого района (сборка 64) — постройки других районов рисуем здесь.
  createBuildingTextures(scene, gift.candidates);
  const m = track(host, new Modal(scene, { w: 940 }));
  const title = uiText(scene, 0, 0, t('gift_title'), { w: m.titleW, lines: 2, size: TYPE.title, color: '#ffd45a' });
  m.addTitle(title, title.height);
  if (!gift.candidates.length) {
    const txt = uiText(scene, 0, 0, t('gift_wait'), { w: m.inner, lines: 4, size: TYPE.body, color: C.textDim });
    m.add(txt, txt.height);
    m.buttons([new Button(scene, 0, 0, { w: 300, h: 120, label: t('ok'), primary: true, onClick: () => m.close() })]);
    return m.open();
  }
  const pick = uiText(scene, 0, 0, gift.pending > 1 ? t('gift_pick_n', { n: gift.pending }) : t('gift_pick'), { w: m.inner, lines: 2, size: TYPE.caption, color: C.textDim, bold: false });
  m.add(pick, pick.height);
  const cols = 2;
  const gap = 18;
  const cw = (m.inner - gap) / cols;
  const ch = 150;
  for (let i = 0; i < gift.candidates.length; i += cols) {
    const row = scene.add.container(0, 0);
    for (let k = 0; k < cols && i + k < gift.candidates.length; k++) {
      const id = gift.candidates[i + k];
      const x = -m.inner / 2 + cw / 2 + k * (cw + gap);
      const g = scene.add.graphics();
      const pl = card(scene, x, 0, cw, ch, 0.45);
      if (pl) row.add(pl);
      else {
        g.fillStyle(0x2a1c12, 1);
        g.fillRoundedRect(x - cw / 2, -ch / 2, cw, ch, 22);
        g.lineStyle(3, 0xffd45a, 0.7);
        g.strokeRoundedRect(x - cw / 2, -ch / 2, cw, ch, 22);
      }
      const img = scene.add.image(x - cw / 2 + 80, 0, buildingKey(id, 3));
      img.setScale(130 / img.height);
      const name = uiText(scene, x - cw / 2 + 160, 0, buildingName(id), { w: cw - 175, lines: 1, size: TYPE.caption + 2, color: C.text, originX: 0, align: 'left' });
      const z = scene.add.zone(x, 0, cw, ch).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => {
        if (!claimTuning(id)) return sfx.invalid?.();
        sfx.win();
        m.close(true);
        host.refresh();
        host.playStep(id, 2, 3);
      });
      row.add([g, img, name, z]);
    }
    m.add(row, ch, 14);
  }
  m.buttons([new Button(scene, 0, 0, { w: 300, h: 100, label: t('gift_later'), onClick: () => m.close() })]);
  return m.open();
}
