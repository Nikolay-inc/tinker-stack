// Окно «Заказы клиентов» (этап 9.4, по образцу окна заданий Glowtrail): сверху — репутация мастерской (ступень,
// полоса до следующего уровня), под ней — 3 заказа дня и большой заказ недели карточками: портрет клиента, имя,
// что просит, полоса прогресса, награда значком и «Забрать» (выполнен) или галочка (забран); всё — внутри рамки карточки. Получение — claimOrderNow;
// новая ступень репутации — окно showRepTier. Пояснение (обучение) — строкой с енотом при первом открытии.

import Phaser from 'phaser';
import { sfx } from '../audio';
import { isDone, type Order } from '../core/orders';
import { REP_TIERS } from '../core/workshopData';
import { t, tk } from '../i18n';
import { claimOrderNow, ordersNow, repNow, takeNewTier } from '../orders';
import { markTip, tipSeen } from '../tutorial';
import { clientKey, createClientTextures } from './clients';
import { drawBolt, drawCoin, richText } from './currency';
import { Button, drawIcon } from './draw';
import { Modal } from './Modal';
import { faceImage } from './raccoon';
import { C } from './theme';
import { TYPE } from './typo';
import { uiText } from './UIText';
import { track, type WorkshopHost } from './workshopPanels';
import { card as cardPlate, plate, progressBar, uiOn } from './uiArt';

const CARD_H = 290;
// Сетка карточки (после аудита сборки 65 — одна для всех карточек): поля внутри рамки panel_small, справа — колонка
// фиксированной ширины RIGHT (награда, под ней «Забрать» или галочка), слева — портрет клиента.
const PAD_Y = 40;
const RIGHT = 210;
const EDGE = 26;

/** Награда строкой: значок монеты или болта и «+N», по центру x. */
function rewardRow(scene: Phaser.Scene, q: Order, x: number, y: number) {
  const c = scene.add.container(x, y);
  const n = 'coins' in q.reward ? q.reward.coins : q.reward.bolts;
  const label = uiText(scene, 0, 0, `+${n}`, { w: RIGHT - 70, lines: 1, size: TYPE.body * 1.15, color: '#ffd45a', originX: 0, align: 'left' });
  const lw = label.width * label.scaleX;
  const r = 26;
  const total = r * 2 + 12 + lw;
  const ig = scene.add.graphics();
  if ('coins' in q.reward) drawCoin(ig, -total / 2 + r, 0, r);
  else drawBolt(ig, -total / 2 + r, 0, r);
  label.setX(-total / 2 + r * 2 + 12);
  c.add([ig, label]);
  return c;
}

/**
 * Карточка заказа — одна сетка для всех: слева портрет; в середине имя клиента, что просит (до 2 строк, уменьшается)
 * и под ними полоса прогресса со счётчиком на всю ширину средней колонки; справа — колонка RIGHT: награда, под ней
 * «Забрать» (выполнен) или галочка (забран). Очки репутации на карточке не пишем — про них пояснение при первом
 * открытии и окно репутации. Большой заказ недели — та же сетка и лента на верхней кромке.
 */
function card(scene: Phaser.Scene, w: number, q: Order, onClaim: () => void) {
  const h = CARD_H - 14;
  const c = scene.add.container(0, 0);
  const done = isDone(q);
  const bg = scene.add.graphics();
  // Картинками (10В.5) — карточка panel_small, рамка готового/большого заказа — подсветка поверх.
  const plateImg = cardPlate(scene, 0, 0, w, h, 0.45);
  if (plateImg) c.add(plateImg);
  else {
    bg.fillStyle(q.big ? 0x3a2a12 : 0x000000, q.big ? 0.9 : 0.28);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 26);
  }
  if (!plateImg || q.big || (done && !q.claimed)) {
    bg.lineStyle(q.big ? 5 : 4, done && !q.claimed ? C.good : C.brass, q.big ? 1 : 0.8);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 26);
  }
  // Сверху вниз внутри рамки: yTop…yBot (у большого заказа сверху ещё лента).
  const yTop = -h / 2 + PAD_Y + (q.big ? 14 : 0);
  const yBot = h / 2 - PAD_Y;
  const px = -w / 2 + EDGE + 66;
  const pr = 56;
  const py = (yTop + yBot) / 2;
  bg.fillStyle(0x000000, 0.3);
  bg.fillCircle(px, py + 4, pr + 2);
  const face = scene.add.image(px, py, clientKey(q.client));
  face.setScale((pr * 2 - 4) / face.width);
  bg.lineStyle(4, C.brass, 1);
  bg.strokeCircle(px, py, pr);
  c.add([bg, face]);
  // Средняя колонка: tx…tx + tw.
  const rx0 = w / 2 - EDGE - RIGHT;
  const tx = px + pr + 24;
  const tw = rx0 - 18 - tx;
  const left = { w: tw, originX: 0, originY: 0, align: 'left' as const };
  const name = uiText(scene, tx, yTop, tk(`client.${q.client}`), { ...left, lines: 1, size: TYPE.caption, color: '#ffd36b' });
  const barH = 36;
  const by = yBot - barH / 2;
  const taskTop = yTop + name.height * name.scaleY + 6;
  const task = uiText(scene, tx, taskTop, tk(`order_${q.kind}`, { n: q.target }), {
    ...left,
    h: by - barH / 2 - 10 - taskTop,
    lines: 2,
    size: TYPE.caption,
    minScale: 0.88,
    color: C.text,
    bold: false,
    lineSpacing: 2,
  });
  c.add([name, task]);
  // Большой заказ недели — лента на верхней кромке карточки.
  if (q.big) {
    const label = uiText(scene, 0, 0, t('orders_big'), { w: w * 0.7, lines: 1, size: 36, minScale: 0.95, color: '#3a1d05' });
    const lw = label.width * label.scaleX + 36;
    label.setPosition(0, -h / 2 + 2);
    if (uiOn(scene, 'ribbon')) {
      label.setColor('#fff4dc');
      c.add([plate(scene, 'ribbon', 0, -h / 2 + 4, lw + 120, 66), label]);
    } else {
      const rib = scene.add.graphics();
      rib.fillStyle(0xffc65c, 1);
      rib.fillRoundedRect(-lw / 2, -h / 2 - 22, lw, 48, 24);
      c.add([rib, label]);
    }
  }
  // Полоса прогресса и «N/M» сразу за ней — на всю ширину средней колонки.
  const count = uiText(scene, tx + tw, by, `${q.progress}/${q.target}`, { w: 120, lines: 1, size: TYPE.caption, color: done ? '#9be38a' : C.textDim, originX: 1, align: 'right' });
  const bw = tw - count.width * count.scaleX - 14;
  if (uiOn(scene, 'progressFrame')) {
    // Картинками (10В.5) — рамка progress_frame и заполнение progress_fill.
    const bar = progressBar(scene, tx + bw / 2, by, bw, barH);
    bar.set(q.progress / q.target);
    c.add(bar);
  } else {
    const pg = scene.add.graphics();
    pg.fillStyle(0x000000, 0.45);
    pg.fillRoundedRect(tx, by - 12, bw, 24, 12);
    pg.fillStyle(done ? C.good : C.primary, 1);
    pg.fillRoundedRect(tx, by - 12, Math.max(24, (bw * q.progress) / q.target), 24, 12);
    c.add(pg);
  }
  c.add(count);
  // Правая колонка: награда всегда сверху, под ней — «Забрать» или галочка.
  const rx = rx0 + RIGHT / 2;
  const reward = rewardRow(scene, q, rx, yTop + 26);
  if (q.claimed) reward.setAlpha(0.5);
  c.add(reward);
  const sy = (yTop + 60 + yBot) / 2 + 4;
  if (q.claimed) {
    const ck = scene.add.graphics().setPosition(rx, sy);
    drawIcon(ck, 'check', 64, C.good);
    c.add(ck);
  } else if (done) {
    const b = new Button(scene, rx, sy, { w: RIGHT, h: 96, label: t('orders_claim'), primary: true, fontSize: 34, onClick: onClaim });
    b.pulse(true);
    c.add(b);
  }
  return c;
}

/** Полоса репутации: «Репутация N · ступень» и сколько очков до следующего уровня. */
function repBar(scene: Phaser.Scene, w: number) {
  const rep = repNow();
  const c = scene.add.container(0, 0);
  const label = uiText(scene, 0, -26, t('orders_rep', { n: rep.level, tier: tk(`rep_tier_${rep.tier}`) }), { w, lines: 1, size: TYPE.body, color: '#ffd36b' });
  if (uiOn(scene, 'progressFrame')) {
    const bar = progressBar(scene, 0, 28, w, 48);
    bar.set(rep.into / rep.step);
    c.add([label, bar]);
    return c;
  }
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.45);
  g.fillRoundedRect(-w / 2, 14, w, 28, 14);
  g.fillStyle(0xffb347, 1);
  g.fillRoundedRect(-w / 2, 14, Math.max(28, (w * rep.into) / rep.step), 28, 14);
  c.add([label, g]);
  return c;
}

export function showOrders(host: WorkshopHost, onClose?: () => void): Modal {
  createClientTextures(host);
  const s = ordersNow();
  const m = track(host, new Modal(host, { w: 960, onClose }));
  m.title(t('orders_title'), TYPE.title);
  m.add(repBar(host, m.inner), 80);
  if (!tipSeen('orders')) {
    markTip('orders');
    const tip = host.add.container(0, 0);
    const face = faceImage(host, 0, 0, 90 / 1.15);
    const label = uiText(host, 0, 0, t('orders_intro'), { w: m.inner - 110, size: TYPE.caption + 2, color: C.textDim, lines: 4 });
    const lw = label.width * label.scaleX;
    face.setX(-(90 + 16 + lw) / 2 + 45);
    label.setX(-(90 + 16 + lw) / 2 + 106 + lw / 2);
    tip.add([face, label]);
    m.add(tip, Math.max(90, label.height * label.scaleY));
  }
  const list = [...s.daily, ...(s.weekly ? [s.weekly] : [])];
  for (const q of list) {
    m.add(
      card(host, m.inner, q, () => {
        const res = claimOrderNow(q.id);
        if (!res) return;
        sfx.win();
        m.close(true);
        host.refresh();
        const tier = takeNewTier();
        const again = () => showOrders(host, onClose);
        if (tier !== null) showRepTier(host, tier, again);
        else again();
      }),
      CARD_H,
      q.big ? 48 : undefined,
    );
  }
  m.buttons([new Button(host, 0, 0, { w: 320, h: 110, label: t('close'), onClick: () => m.close() })]);
  m.open();
  return m;
}

/** Новая ступень репутации: название и монеты (один раз). */
export function showRepTier(host: WorkshopHost, tier: number, onClose: () => void) {
  const m = track(host, new Modal(host, { w: 860, onClose }));
  m.title(t('rep_tier_new'), TYPE.title);
  m.text(`«${tk(`rep_tier_${tier}`)}»`, TYPE.body + 10, '#ffd36b', 2, true);
  m.add(richText(host, 0, 0, `+${REP_TIERS[tier].bolts} {bolt}`, TYPE.body + 10, '#ffd45a', true, m.inner), TYPE.body * 2);
  m.text(t('rep_tier_text'), TYPE.caption, C.textDim, 3);
  m.buttons([new Button(host, 0, 0, { w: 320, h: 116, label: t('ok'), primary: true, onClick: () => m.close() })]);
  m.open();
  sfx.win();
  return m;
}
