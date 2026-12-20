// Окно «Смена из 14 заказов» (этап 9.3, по образцу trailPanel.ts Glowtrail): крупно «Закрыто 5 из 14» и полоса
// с отметками порогов 3, 6, 14 и наградами под ними, 14 бланков в 2 ряда по 7 (Пн … Вс): закрыт (зелёная галочка под
// числом), сегодня (тёплая карточка с рамкой и свечением), пропущен (тусклый), будущие — тихие. Кнопка — заказ дня с наградой;
// закрыт — «Сегодня готово · до конца смены N дн.». Пояснение (оно же обучение) — с крупной головой енота слева.
// Сетка — по ширине содержимого окна (m.inner): бланки не заходят на рамку.

import Phaser from 'phaser';
import { sfx } from '../audio';
import { getLocale, t } from '../i18n';
import { MILESTONE_REWARD, MILESTONES, SHIFT_COINS, shiftPick, shiftStatus, type ShiftStatus } from '../shift';
import type { Milestone } from '../core/shift';
import { iconObj, richText } from './currency';
import { Button, drawIcon } from './draw';
import { Modal } from './Modal';
import { faceImage } from './raccoon';
import { ART, artKey, hasArt } from './art';
import { C, FONT } from './theme';
import { TYPE } from './typo';
import { uiText } from './UIText';
import { progressBar as artBar, uiOn } from './uiArt';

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

/**
 * Награда порога значками с числами: «+2 [подсказка]», «+40 [монета]», «+100 [монета] +6 [болт]». Подсказка —
 * картинка ui/hint (после сборки 89 лампочка без подписи была непонятна). Возвращает контейнер и его ширину.
 */
function rewardChip(scene: Phaser.Scene, m: Milestone, size: number, color: string) {
  const c = scene.add.container(0, 0);
  const r = MILESTONE_REWARD[m];
  const parts: { n: number; kind: 'hint' | 'coin' | 'bolt' }[] = [];
  if (r.hints) parts.push({ n: r.hints, kind: 'hint' });
  if (r.coins) parts.push({ n: r.coins, kind: 'coin' });
  if (r.bolts) parts.push({ n: r.bolts, kind: 'bolt' });
  const ic = size * 0.95;
  let x = 0;
  parts.forEach((p, i) => {
    if (i) x += size * 0.35;
    const tx = scene.add.text(x, 0, `+${p.n}`, { fontFamily: FONT, fontSize: `${size}px`, color }).setOrigin(0, 0.5);
    x += tx.width + 6;
    let icon: Phaser.GameObjects.GameObject & { x: number };
    if (p.kind !== 'hint') icon = iconObj(scene, p.kind, x + ic / 2, 0, ic * 0.5);
    else if (hasArt(scene, ART.ui.hint)) icon = scene.add.image(x + ic / 2, 0, artKey(ART.ui.hint)).setDisplaySize(ic * 1.1, ic * 1.1);
    else {
      const g = scene.add.graphics().setPosition(x + ic / 2, 0);
      drawIcon(g, 'bulb', ic, C.select);
      icon = g;
    }
    x += ic;
    c.add([tx, icon]);
  });
  c.each((o: Phaser.GameObjects.Components.Transform) => (o.x -= x / 2));
  return { c, w: x };
}

/**
 * Полоса «закрыто N из 14» с отметками порогов 3, 6 и 14 (кружок с числом дней) и наградой под каждой отметкой
 * (после сборки 89 награды лежали значками на числах календаря, хотя даются за число закрытых дней).
 */
function milestoneTrack(scene: Phaser.Scene, s: ShiftStatus, width: number) {
  const c = scene.add.container(0, 0);
  const BAR = 46;
  const R = 30;
  const chipS = TYPE.caption;
  const chipH = chipS + 34;
  const h = BAR + 16 + chipH;
  const barY = -h / 2 + BAR / 2;
  c.add(progressBar(scene, s.closed, width).setPosition(0, barY));
  const xs = MILESTONES.map((m) => Math.min(width / 2 - R, -width / 2 + (width * m) / 14));
  MILESTONES.forEach((m, i) => {
    const reached = s.closed >= m;
    const got = s.claimed.includes(m);
    const x = xs[i];
    const g = scene.add.graphics().setPosition(x, barY);
    g.fillStyle(reached ? C.primary : 0x2a2420, 1);
    g.fillCircle(0, 0, R);
    g.lineStyle(4, reached ? 0xffe2a8 : 0x8a7f74, 1);
    g.strokeCircle(0, 0, R);
    const num = scene.add.text(x, barY, String(m), { fontFamily: FONT, fontSize: `${Math.ceil(R * 1.15)}px`, color: reached ? '#3a1d05' : '#e8ddd0' }).setOrigin(0.5);
    c.add([g, num]);
    // Награда — на плашке под отметкой, не выходит за ширину сетки; забранная — с галочкой и притушена.
    const chip = rewardChip(scene, m, chipS, got ? '#bfe8c8' : '#fff4dc');
    const pw = chip.w + (got ? 74 : 40);
    const cx = Math.max(-width / 2 + pw / 2, Math.min(width / 2 - pw / 2, x));
    const cy = h / 2 - chipH / 2;
    const bg = scene.add.graphics();
    bg.fillStyle(got ? 0x1f3a26 : 0x1c1612, 0.85);
    bg.fillRoundedRect(cx - pw / 2, cy - chipH / 2, pw, chipH, chipH / 2);
    bg.lineStyle(3, got ? C.good : reached ? C.primary : 0x6b5f54, 1);
    bg.strokeRoundedRect(cx - pw / 2, cy - chipH / 2, pw, chipH, chipH / 2);
    // Хвостик плашки к отметке.
    bg.fillStyle(got ? C.good : reached ? C.primary : 0x6b5f54, 1);
    bg.fillTriangle(x - 9, cy - chipH / 2 + 1, x + 9, cy - chipH / 2 + 1, x, cy - chipH / 2 - 10);
    chip.c.setPosition(cx + (got ? 17 : 0), cy);
    c.add([bg, chip.c]);
    if (got) {
      const ck = scene.add.graphics().setPosition(cx - pw / 2 + 30, cy);
      drawIcon(ck, 'check', 30, C.good);
      c.add(ck);
    }
  });
  return { c, h };
}

/**
 * 14 бланков в 2 ряда по 7 (после сборки 89 — заново): карточка с тенью, день недели и число; закрытый — зелёный кружок
 * с галочкой под числом (ничто не ложится на число); сегодня — тёплая карточка с оранжевой рамкой и мягким свечением
 * (без ярлыка над клеткой); пропущенные и будущие — бледные.
 */
function grid(scene: Phaser.Scene, s: ShiftStatus, width: number) {
  const c = scene.add.container(0, 0);
  const gap = 10;
  const cw = (width - gap * 6) / 7;
  const ch = Math.round(Math.max(cw * 1.5, 12 + TYPE.caption * 1.2 + TYPE.body * 1.3 + 54));
  const h = ch * 2 + gap * 2;
  const names = weekdayNames();
  const g = scene.add.graphics();
  c.add(g);
  s.days.forEach((d, i) => {
    const col = i % 7;
    const row = Math.floor(i / 7);
    const x = -width / 2 + cw / 2 + col * (cw + gap);
    const y = -h / 2 + ch / 2 + row * (ch + gap * 2);
    const st = d.state;
    const today = st === 'today';
    const quiet = st === 'future' || st === 'missed';
    const L = x - cw / 2;
    const T = y - ch / 2;
    if (today) {
      const glow = scene.add.graphics();
      glow.fillStyle(C.primary, 0.35);
      glow.fillRoundedRect(L - 8, T - 8, cw + 16, ch + 16, 22);
      c.addAt(glow, 0);
      scene.tweens.add({ targets: glow, alpha: 0.2, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    g.fillStyle(0x000000, quiet ? 0.12 : 0.3);
    g.fillRoundedRect(L, T + 5, cw, ch, 16);
    g.fillStyle(today ? 0xffe3a6 : st === 'missed' ? 0xb9afa4 : C.paper, quiet ? 0.42 : 1);
    g.fillRoundedRect(L, T, cw, ch, 16);
    if (!quiet) {
      g.fillStyle(0xffffff, today ? 0.35 : 0.22);
      g.fillRoundedRect(L + 6, T + 5, cw - 12, ch * 0.16, 10);
    }
    if (today) {
      g.lineStyle(6, C.primary, 1);
      g.strokeRoundedRect(L, T, cw, ch, 16);
    }
    const ink = today ? '#5a2a04' : C.ink;
    const a = quiet ? 0.55 : 1;
    const wdY = T + 12 + TYPE.caption * 0.6;
    const nY = T + 12 + TYPE.caption * 1.2 + TYPE.body * 0.62;
    c.add(uiText(scene, x, wdY, names[col], { w: cw - 10, size: TYPE.caption, color: ink, bold: false, lines: 1 }).setAlpha(a));
    c.add(uiText(scene, x, nY, String(+d.day.slice(8, 10)), { w: cw - 10, size: TYPE.body, color: ink, bold: true, lines: 1 }).setAlpha(a));
    if (st === 'done') {
      const ck = scene.add.graphics().setPosition(x, T + ch - 30);
      ck.fillStyle(0x2f9e55, 1);
      ck.fillCircle(0, 0, 20);
      drawIcon(ck, 'check', 26, 0xffffff);
      c.add(ck);
    }
  });
  return { c, h };
}

function progressBar(scene: Phaser.Scene, n: number, width: number): Phaser.GameObjects.Container | Phaser.GameObjects.Graphics {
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
  const track = milestoneTrack(scene, s, m.inner);
  m.add(track.c, track.h);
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
