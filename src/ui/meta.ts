// Общие элементы экранов с вкладками (по образцу Glowtrail, в гаражном стиле): значки монеты и болта,
// счётчики валют, шапка (профиль, кошелёк, «Войти»), нижняя панель вкладок
// «Трасса / Мастерская / Магазин / Профиль» и заглушка пустой вкладки.

import Phaser from 'phaser';
import { sfx } from '../audio';
import { Account } from '../cloud/account';
import { balance } from '../core/economy';
import { fmt, t } from '../i18n';
import { SaveService } from '../save/SaveService';
import { openAuthDialog } from './AuthDialog';
import { Button, drawIcon, drawStar, text } from './draw';
import { Modal } from './Modal';
import { C, FONT, H, W } from './theme';
import { uiText } from './UIText';
import { TYPE } from './typo';

type G = Phaser.GameObjects.Graphics;

/** Монета: золотой кружок с ободком, зубчиками по краю и бликом. */
export function drawCoin(g: G, x: number, y: number, r: number) {
  g.fillStyle(0x000000, 0.25);
  g.fillCircle(x, y + r * 0.12, r);
  g.fillStyle(0xc98f16, 1);
  g.fillCircle(x, y, r);
  g.fillStyle(0xffd45a, 1);
  g.fillCircle(x, y - r * 0.04, r * 0.8);
  g.lineStyle(r * 0.12, 0xc98f16, 1);
  g.strokeCircle(x, y - r * 0.04, r * 0.52);
  g.fillStyle(0xffffff, 0.6);
  g.fillEllipse(x - r * 0.3, y - r * 0.38, r * 0.4, r * 0.22);
}

/** Болт: стальная шестигранная головка с крестовым шлицем и бликом. */
export function drawBolt(g: G, x: number, y: number, r: number) {
  const hex = (rr: number, dy = 0) =>
    Array.from({ length: 6 }, (_, i) => new Phaser.Math.Vector2(x + Math.cos((i * Math.PI) / 3) * rr, y + dy + Math.sin((i * Math.PI) / 3) * rr));
  g.fillStyle(0x000000, 0.25);
  g.fillPoints(hex(r, r * 0.12), true);
  g.fillStyle(0x6f767d, 1);
  g.fillPoints(hex(r), true);
  g.fillStyle(0xc9ced3, 1);
  g.fillPoints(hex(r * 0.8, -r * 0.04), true);
  g.fillStyle(0xe9ecef, 1);
  g.fillCircle(x, y - r * 0.04, r * 0.5);
  g.lineStyle(r * 0.16, 0x5a6066, 1);
  g.lineBetween(x - r * 0.3, y - r * 0.04, x + r * 0.3, y - r * 0.04);
  g.lineBetween(x, y - r * 0.34, x, y + r * 0.26);
  g.fillStyle(0xffffff, 0.55);
  g.fillEllipse(x - r * 0.32, y - r * 0.4, r * 0.36, r * 0.2);
}

const TOKEN = /(\{coin\}|\{bolt\}|\{star\})/;

/**
 * Текст со значками вместо слов (перенесено из Glowtrail): {coin} — монета, {bolt} — болт, {star} — звезда.
 * Валюты в интерфейсе — только значками. Перенос по словам до maxLines строк, затем уменьшение целиком
 * под maxWidth. Контейнер с центром в (x, y).
 */
export function richText(scene: Phaser.Scene, x: number, y: number, str: string, size: number, color: string = C.text, bold = true, maxWidth = 0, maxLines = 1) {
  const c = scene.add.container(x, y);
  const r = size * 0.42;
  // glue — значок не уходит на новую строку отдельно от слова перед ним.
  const items: { obj: Phaser.GameObjects.Text | G; w: number; space: boolean; glue?: boolean }[] = [];
  for (const part of str.split(TOKEN).filter(Boolean)) {
    if (TOKEN.test(part)) {
      const g = scene.add.graphics();
      if (part === '{star}') drawStar(g, r, 0, r * 1.05, C.star);
      else (part === '{coin}' ? drawCoin : drawBolt)(g, r, 0, r);
      items.push({ obj: g, w: r * 2 + size * 0.08, space: false, glue: true });
      continue;
    }
    for (const w of maxLines > 1 ? part.split(/( +)/).filter(Boolean) : [part]) {
      const tx = scene.add.text(0, 0, w, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' }).setOrigin(0, 0.5);
      items.push({ obj: tx, w: tx.width, space: /^ +$/.test(w) });
    }
  }
  const lines: (typeof items)[] = [[]];
  let lw = 0;
  for (const it of items) {
    if (maxWidth && maxLines > 1 && lw + it.w > maxWidth && lines[lines.length - 1].length && !it.space && !it.glue && lines.length < maxLines) {
      lines.push([]);
      lw = 0;
    }
    if (it.space && !lines[lines.length - 1].length) {
      it.obj.destroy();
      continue;
    }
    lines[lines.length - 1].push(it);
    lw += it.w;
  }
  const lh = size * 1.25;
  let widest = 0;
  lines.forEach((line, li) => {
    const w = line.reduce((n, it) => n + it.w, 0);
    widest = Math.max(widest, w);
    let lx = -w / 2;
    const ly = (li - (lines.length - 1) / 2) * lh;
    for (const it of line) {
      it.obj.setPosition(lx, ly);
      c.add(it.obj);
      lx += it.w;
    }
  });
  const k = maxWidth && widest > maxWidth ? maxWidth / widest : 1;
  c.setScale(k);
  c.setSize(widest * k, lines.length * lh * k);
  return c;
}

/**
 * Знакомство с валютами (один раз, после обучения): большие значки монеты и болта с пояснением.
 * Дальше в игре валюты — только значками, без слов.
 */
export function showCurrencyIntro(scene: Phaser.Scene, onClose: () => void) {
  const m = new Modal(scene, { w: 920, closable: false, depth: 90 });
  m.title(t('currency_title'));
  const rows: [typeof drawCoin, string][] = [
    [drawCoin, t('currency_coin')],
    [drawBolt, t('currency_bolt')],
  ];
  rows.forEach(([draw, str], i) => {
    const row = scene.add.container(0, 0);
    const ig = scene.add.graphics().setPosition(-m.inner / 2 + 64, 0);
    draw(ig, 0, 0, 52);
    scene.tweens.add({ targets: ig, y: -8, duration: 900 + i * 150, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const label = uiText(scene, -m.inner / 2 + 150, 0, str, { w: m.inner - 160, lines: 4, size: TYPE.body, originX: 0, align: 'left', lineSpacing: 4 });
    row.add([ig, label]);
    m.add(row, Math.max(140, label.height + 20), 24);
  });
  const note = richText(scene, 0, 0, t('currency_note'), TYPE.caption, C.textDim, false, m.inner, 2);
  m.add(note, note.height);
  m.buttons([
    new Button(scene, 0, 0, {
      w: 420,
      h: 120,
      label: t('ok'),
      primary: true,
      onClick: () => {
        sfx.tap();
        m.close(true);
        onClose();
      },
    }),
  ]);
  m.open();
  return m;
}

/** Монеты и болты на руках. */
export function wallet() {
  const d = SaveService.load();
  return { coins: balance(d.economy, 'coins'), bolts: balance(d.economy, 'bolts', d.progress.stars) };
}

/** Счётчики «монеты и болты» в одну плашку по центру x. refresh() — обновить числа. */
export function addWallet(scene: Phaser.Scene, x: number, y: number, depth = 21) {
  const g = scene.add.graphics().setDepth(depth);
  const coinT = text(scene, 0, y, '0', 44).setOrigin(0, 0.5).setDepth(depth);
  const boltT = text(scene, 0, y, '0', 44).setOrigin(0, 0.5).setDepth(depth);
  const refresh = () => {
    const w = wallet();
    coinT.setText(fmt(w.coins));
    boltT.setText(fmt(w.bolts));
    const total = 48 + coinT.width + 50 + 48 + boltT.width;
    let cx = x - total / 2;
    g.clear();
    g.fillStyle(0x000000, 0.32);
    g.fillRoundedRect(cx - 24, y - 34, total + 48, 68, 34);
    g.lineStyle(3, C.brassDark, 0.8);
    g.strokeRoundedRect(cx - 24, y - 34, total + 48, 68, 34);
    drawCoin(g, cx + 20, y, 20);
    coinT.setX(cx + 48);
    cx += 48 + coinT.width + 50;
    drawBolt(g, cx + 20, y, 20);
    boltT.setX(cx + 48);
  };
  refresh();
  return { refresh, objects: [g, coinT, boltT] };
}

export type Tab = 'Menu' | 'Workshop' | 'Shop' | 'Profile';

const TABS: { key: Tab; label: () => string }[] = [
  { key: 'Menu', label: () => t('tab_track') },
  { key: 'Workshop', label: () => t('tab_workshop') },
  { key: 'Shop', label: () => t('tab_shop') },
  { key: 'Profile', label: () => t('tab_profile') },
];

/** Значки вкладок — простые фигуры: клетчатый флаг, ключ с молотком, сумка, человечек. */
function drawTabIcon(g: G, key: Tab, s: number, color: number) {
  g.lineStyle(s * 0.1, color, 1);
  g.fillStyle(color, 1);
  if (key === 'Menu') {
    // Трасса: древко и клетчатый флаг.
    g.fillRect(-s * 0.36, -s * 0.44, s * 0.08, s * 0.88);
    const cell = s * 0.16;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      g.fillStyle(color, (r + c) % 2 ? 0.25 : 1);
      g.fillRect(-s * 0.28 + c * cell, -s * 0.42 + r * cell, cell, cell);
    }
    g.lineStyle(s * 0.05, color, 1);
    g.strokeRect(-s * 0.28, -s * 0.42, cell * 4, cell * 3);
  } else if (key === 'Workshop') {
    // Мастерская: гаечный ключ и молоток крест-накрест.
    const l = s * 0.42;
    g.lineStyle(s * 0.12, color, 1);
    g.lineBetween(-l, l, l * 0.55, -l * 0.55);
    g.fillCircle(l * 0.62, -l * 0.62, s * 0.16);
    g.fillStyle(0x2f1f14, 1);
    g.fillCircle(l * 0.72, -l * 0.72, s * 0.08);
    g.fillStyle(color, 1);
    g.lineBetween(l, l, -l * 0.55, -l * 0.55);
    g.fillRect(-l * 0.95, -l * 0.95, s * 0.36, s * 0.2);
  } else if (key === 'Shop') {
    // Магазин: сумка с ручкой.
    g.fillRoundedRect(-s * 0.36, -s * 0.12, s * 0.72, s * 0.5, s * 0.08);
    g.beginPath();
    g.arc(0, -s * 0.12, s * 0.18, Math.PI, 0, false);
    g.strokePath();
  } else {
    drawIcon(g, 'user', s, color);
  }
}

/** Высота нижней панели вкладок (от её центра — по 85 вверх и вниз, плюс заливка до низа экрана). */
export const TAB_BAR_HALF = 85;

/**
 * Нижняя панель вкладок: тёмная доска с латунными заклёпками, активная вкладка подсвечена оранжевым.
 * y — центр панели (у экранов с вкладками — edgeRows(bounds).rowY + 40).
 */
export function addTabBar(scene: Phaser.Scene, active: Tab, y: number, go: (key: Tab) => void) {
  const bar = scene.add.container(0, 0).setDepth(30);
  const bg = scene.add.graphics();
  bg.fillStyle(0x000000, 0.35);
  bg.fillRect(-W, y - TAB_BAR_HALF - 10, W * 3, 10);
  bg.fillStyle(0x2a1b11, 0.98);
  bg.fillRect(-W, y - TAB_BAR_HALF, W * 3, H);
  bg.fillStyle(C.woodDark, 1);
  bg.fillRect(-W, y - TAB_BAR_HALF, W * 3, 10);
  bg.fillStyle(C.woodLight, 0.5);
  bg.fillRect(-W, y - TAB_BAR_HALF, W * 3, 3);
  bg.fillStyle(C.brass, 1);
  for (let x = 30; x < W; x += W / 8) bg.fillCircle(x, y - TAB_BAR_HALF + 5, 5);
  bar.add(bg);
  const step = W / TABS.length;
  TABS.forEach((tab, i) => {
    const x = step * (i + 0.5);
    const on = tab.key === active;
    const g = scene.add.graphics();
    if (on) {
      g.fillStyle(C.primary, 0.18);
      g.fillRoundedRect(x - step / 2 + 14, y - 70, step - 28, 142, 32);
      g.lineStyle(3, C.primary, 0.6);
      g.strokeRoundedRect(x - step / 2 + 14, y - 70, step - 28, 142, 32);
    }
    const ig = scene.add.graphics().setPosition(x, y - 18);
    drawTabIcon(ig, tab.key, 64, on ? C.primary : 0xe0c49c);
    const label = text(scene, x, y + 44, tab.label(), 34, on ? '#ff9f43' : C.textDim, true, { w: step - 16 });
    const zone = scene.add.zone(x, y, step, 170).setInteractive({ useHandCursor: true });
    let pressed = false;
    zone.on('pointerdown', () => (pressed = true));
    zone.on('pointerout', () => (pressed = false));
    zone.on('pointerup', () => {
      if (on || !pressed) return;
      pressed = false;
      sfx.tap();
      go(tab.key);
    });
    zone.setData('tab', tab.key);
    bar.add([g, ig, label, zone]);
  });
  return bar;
}

/** Центр вкладки на панели — для руки-подсказки. */
export function tabCenter(key: Tab, y: number) {
  const i = TABS.findIndex((tab) => tab.key === key);
  return { x: (W / TABS.length) * (i + 0.5), y };
}

/**
 * Шапка экранов с вкладками на линии y: слева — кнопка профиля, по центру — монеты и болты,
 * справа — «Войти» (гость) или облачко (вошёл; открывает управление аккаунтом).
 */
export function addHeader(scene: Phaser.Scene, y: number, go: (key: Tab) => void) {
  new Button(scene, 82, y, { w: 112, h: 112, icon: 'user', onClick: () => go('Profile') }).setDepth(21);
  const w = addWallet(scene, W / 2 - 20, y);
  const user = Account.user;
  const login = new Button(scene, 0, y, {
    w: 112,
    h: 96,
    icon: user ? 'cloud' : undefined,
    label: user ? undefined : t('login'),
    primary: !user,
    maxW: 300,
    onClick: () => {
      sfx.tap();
      openAuthDialog(user ? 'account' : 'login', { onClose: () => scene.scene.isActive() && scene.scene.restart() });
    },
  }).setDepth(21);
  login.setX(W - 30 - login.buttonWidth / 2);
  return { wallet: w, login };
}

/**
 * Пустая вкладка: деревянная вывеска «скоро» с крупным значком, заголовком и пояснением.
 * Высота вывески — по содержимому (длинный перевод — выше доска), всё стопкой без наложений.
 */
export function addComingSoon(scene: Phaser.Scene, cy: number, tab: Tab, title: string, body: string) {
  const w = 860;
  const pad = 70;
  const iconR = 92;
  const g = scene.add.graphics();
  const titleT = uiText(scene, W / 2, 0, title, { w: w - 120, lines: 2, size: TYPE.title, originY: 0 });
  const bodyT = uiText(scene, W / 2, 0, body, { w: w - 140, lines: 4, size: TYPE.body, color: C.textDim, bold: false, lineSpacing: 6, originY: 0 });
  const h = pad + iconR * 2 + 40 + titleT.height + 24 + bodyT.height + pad;
  const top = cy - h / 2;
  const iconY = top + pad + iconR;
  titleT.setY(iconY + iconR + 40);
  bodyT.setY(titleT.y + titleT.height + 24);

  g.fillStyle(0x000000, 0.4);
  g.fillRoundedRect(W / 2 - w / 2 + 8, top + 16, w, h, 40);
  g.fillStyle(C.woodDark, 1);
  g.fillRoundedRect(W / 2 - w / 2, top + 8, w, h, 40);
  g.fillStyle(C.wood, 1);
  g.fillRoundedRect(W / 2 - w / 2, top, w, h - 6, 40);
  g.fillStyle(C.panel, 1);
  g.fillRoundedRect(W / 2 - w / 2 + 24, top + 24, w - 48, h - 54, 26);
  g.fillStyle(C.brass, 1);
  for (const [x, yy] of [
    [W / 2 - w / 2 + 12, top + 12],
    [W / 2 + w / 2 - 12, top + 12],
    [W / 2 - w / 2 + 12, top + h - 18],
    [W / 2 + w / 2 - 12, top + h - 18],
  ])
    g.fillCircle(x, yy, 8);
  // Две верёвки: вывеска висит на гвоздях.
  g.lineStyle(6, 0x3b2a1e, 1);
  g.lineBetween(W / 2 - w / 3, top - 90, W / 2 - w / 3, top + 6);
  g.lineBetween(W / 2 + w / 3, top - 90, W / 2 + w / 3, top + 6);
  const icon = scene.add.graphics().setPosition(W / 2, iconY);
  icon.fillStyle(0x000000, 0.3);
  icon.fillCircle(0, 6, iconR);
  icon.fillStyle(C.brassDark, 1);
  icon.fillCircle(0, 0, iconR);
  icon.fillStyle(C.brass, 1);
  icon.fillCircle(0, -4, iconR - 8);
  drawTabIcon(icon, tab, 110, 0x3a1d05);
  scene.tweens.add({ targets: icon, angle: { from: -3, to: 3 }, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}
