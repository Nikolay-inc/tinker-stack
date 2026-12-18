// Окно «Смена из 14 заказов» (этап 9.3, по образцу trailPanel.ts Glowtrail): крупно «Закрыто 5 из 14» и полоса
// из 14 делений, 14 бланков в 2 ряда по 7 (Пн … Вс): закрыт (штамп-галочка), сегодня (оранжевая рамка, «Сегодня»),
// пропущен (тусклый), будущие — тихие. На бланках 3, 6 и 14 — награды порогов. Кнопка — заказ дня с наградой;
// закрыт — «Сегодня готово · до конца смены N дн.». Пояснение (оно же обучение) — с крупной головой енота слева.
// Сетка — по ширине содержимого окна (m.inner): бланки не заходят на рамку.

import Phaser from 'phaser';
import { sfx } from '../audio';
import { getLocale, t } from '../i18n';
import { MILESTONE_REWARD, MILESTONES, SHIFT_COINS, shiftPick, shiftStatus, type ShiftStatus } from '../shift';
import type { Milestone } from '../core/shift';
import { drawBolt, drawCoin, richText } from './currency';
import { Button, drawIcon } from './draw';
import { Modal } from './Modal';
import { faceImage } from './raccoon';
import { C } from './theme';
import { TYPE } from './typo';
import { uiText } from './UIText';
import { plate, progressBar as artBar, uiOn } from './uiArt';

/** Подпись награды порога («+2 подсказки», «+60 {coin}», «+150 {coin} +10 {bolt}»). */
export function milestoneLabel(m: Milestone): string {
  const r = MILESTONE_REWARD[m];
  const parts: string[] = [];
  if (r.coins) parts.push(`+${r.coins} {coin}`);
  if (r.bolts) parts.push(`+${r.bolts} {bolt}`);
  if (r.hints) parts.push(t('daily_hints', { n: r.hints }));
  return parts.join('  ');
}

/** Короткие дни недели с понедельника на языке игры. */
function weekdayNames(): string[] {
  const loc = getLocale() === 'qps' ? 'en' : getLocale();
  const wd = new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, i) => {
    const x = wd.format(new Date(Date.UTC(2024, 0, 1 + i))).replace(/\./g, '');
    return x.charAt(0).toLocaleUpperCase(loc) + x.slice(1);
  });
}

/** Значок награды порога в кружке. */
function milestoneBadge(scene: Phaser.Scene, m: Milestone, got: boolean, r: number) {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  g.fillStyle(got ? 0x2a3a1a : 0x24170f, 1);
  g.fillCircle(0, 0, r);
  g.lineStyle(3, got ? C.good : C.brass, 1);
  g.strokeCircle(0, 0, r);
  const rw = MILESTONE_REWARD[m];
  if (rw.bolts) drawBolt(g, 0, 0, r * 0.58);
  else if (rw.coins) drawCoin(g, 0, 0, r * 0.58);
  else drawIcon(g, 'bulb', r * 1.5, C.select);
  c.add(g);
  return c;
}

function grid(scene: Phaser.Scene, s: ShiftStatus, width: number) {
  const c = scene.add.container(0, 0);
  const gap = 8;
  const cw = (width - gap * 6) / 7;
  // Бланк не ниже дня недели, числа и штампа под ними (на 375 штамп ложился на число).
  const ch = Math.max(cw * 1.35, Math.round(TYPE.caption * 1.2 + TYPE.body * 1.25 + 66));
  const tagH = Math.round(TYPE.caption * 1.25 + 26);
  const rowH = tagH + ch;
  const h = rowH * 2 + gap;
  const names = weekdayNames();
  const g = scene.add.graphics();
  c.add(g);
  s.days.forEach((d, i) => {
    const col = i % 7;
    const row = Math.floor(i / 7);
    const x = -width / 2 + cw / 2 + col * (cw + gap);
    const y = -h / 2 + row * (rowH + gap) + tagH + ch / 2;
    const st = d.state;
    const quiet = st === 'future' || st === 'missed';
    // Бланк: бумага, у закрытого — штамп.
    g.fillStyle(C.paper, quiet ? 0.35 : 1);
    g.fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 14);
    if (st === 'today') {
      const fr = scene.add.graphics();
      fr.lineStyle(7, C.primary, 1);
      fr.strokeRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 14);
      c.add(fr);
      scene.tweens.add({ targets: fr, alpha: 0.35, duration: 750, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      const label = uiText(scene, 0, 0, t('shift_today'), { w: Math.min(width, cw * 2.6) - 40, size: TYPE.caption * 1.15, color: '#2a1404', bold: true, lines: 1 });
      const tw = label.width * label.scaleX + 48;
      const tx = Math.max(-width / 2 + tw / 2, Math.min(width / 2 - tw / 2, x));
      label.setPosition(tx, y - ch / 2 - tagH / 2 - 1);
      // Картинками (10В.5) — ярлык «Сегодня» на жёлтой плашке button_yellow.
      if (uiOn(scene, 'buttonYellow')) c.add([plate(scene, 'buttonYellow', tx, y - ch / 2 - tagH / 2 + 1, tw + 20, tagH), label]);
      else {
        const tag = scene.add.graphics();
        tag.fillStyle(C.primary, 1);
        tag.fillRoundedRect(tx - tw / 2, y - ch / 2 - tagH + 2, tw, tagH - 6, (tagH - 6) / 2);
        c.add([tag, label]);
      }
    }
    const top = y - ch / 2 + 8;
    c.add(uiText(scene, x, top + TYPE.caption * 0.6, names[col], { w: cw - 8, size: TYPE.caption, color: C.ink, bold: false, lines: 1 }));
    c.add(uiText(scene, x, top + TYPE.caption * 1.2 + TYPE.body * 0.6, String(+d.day.slice(8, 10)), { w: cw - 8, size: TYPE.body, color: C.ink, bold: true, lines: 1 }));
    const m = MILESTONES.find((k) => k === i + 1);
    const sy = y + ch / 2 - 32;
    if (st === 'done') {
      const ck = scene.add.graphics().setPosition(x, sy);
      ck.lineStyle(5, 0xc0392b, 0.9);
      ck.strokeCircle(0, 0, 22);
      drawIcon(ck, 'check', 40, 0xc0392b);
      c.add(ck);
    }
    // Значок награды порога — в правом нижнем углу бланка, наполовину ниже края (после сборки 89 лежал на числе даты).
    if (m) c.add(milestoneBadge(scene, m, s.claimed.includes(m), 24).setPosition(x + cw / 2 - 20, y + ch / 2 - 4));
  });
  return { c, h };
}

function progressBar(scene: Phaser.Scene, n: number, width: number) {
  // Картинками (10В.5) — рамка progress_frame и заполнение progress_fill по доле закрытых дней.
  if (uiOn(scene, 'progressFrame')) {
    const bar = artBar(scene, 0, 0, width, 46);
    bar.set(n / 14);
    return bar;
  }
  const g = scene.add.graphics();
  const gap = 6;
  const seg = (width - gap * 13) / 14;
  for (let i = 0; i < 14; i++) {
    g.fillStyle(i < n ? C.primary : 0x24170f, 1);
    g.fillRoundedRect(-width / 2 + i * (seg + gap), -12, seg, 24, 8);
  }
  return g;
}

export interface ShiftPanelOpts {
  onGo: () => void;
  onClose?: () => void;
}

export function showShiftPanel(scene: Phaser.Scene, o: ShiftPanelOpts): Modal {
  const s = shiftStatus();
  const pick = shiftPick();
  const m = new Modal(scene, { w: 950, onClose: o.onClose });
  m.title(t('shift_title'), TYPE.title, '#ffd36b');
  m.text(t('shift_closed', { n: s.closed }), TYPE.body + 6, C.text, 1, true);
  m.add(progressBar(scene, s.closed, m.inner), 24);
  // Енот поясняет правила (обучение — каждый раз одной строкой).
  const tip = scene.add.container(0, 0);
  const FACE = 200;
  const face = faceImage(scene, 0, 0, FACE / 1.15);
  const label = uiText(scene, 0, 0, t('shift_rules'), { w: m.inner - FACE - 24, size: TYPE.caption + 2, color: C.textDim, lines: 4, originX: 0, align: 'left' });
  face.setX(-m.inner / 2 + FACE / 2);
  label.setX(-m.inner / 2 + FACE + 24);
  tip.add([face, label]);
  m.add(tip, Math.max(FACE, label.height * label.scaleY));
  const gr = grid(scene, s, m.inner);
  m.add(gr.c, gr.h);
  if (!s.doneToday && pick) {
    const btn = new Button(scene, 0, 0, {
      w: 600,
      h: 130,
      primary: true,
      label: ' ',
      onClick: () => {
        sfx.tap();
        m.close(true);
        o.onGo();
      },
    });
    btn.setLabel('');
    btn.add(richText(scene, 0, 0, t('shift_go', { coins: SHIFT_COINS[pick.world] }), TYPE.body + 4, '#3a1d05', true, 560));
    m.buttons([btn]);
  } else {
    m.text(s.doneToday ? t('shift_done', { n: s.daysLeft - 1 }) : t('shift_locked'), TYPE.body, C.textDim, 2);
    m.buttons([new Button(scene, 0, 0, { w: 360, h: 116, label: t('close'), onClick: () => m.close() })]);
  }
  m.open();
  return m;
}
