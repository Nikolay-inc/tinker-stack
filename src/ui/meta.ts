// Общие элементы экранов с вкладками (по образцу Glowtrail, в гаражном стиле): значки монеты и болта,
// счётчики валют (значки и richText — src/ui/currency.ts), шапка (профиль, кошелёк, «Войти»), нижняя панель вкладок
// «Трасса / Мастерская / Магазин / Профиль» и заглушка пустой вкладки.

import { drawSteelBar, drawSteelPill, drawSteelPlate, steelRivet, steelWindows } from './steelPlate';
import { addLevelBackground } from './artLevel';
import { keepFitted, popupArea, type ViewRect } from './viewport';
import { ordersReadyCount } from '../orders';
import { newDistrict } from '../district';
import { avatarTexture, faceImage, myAvatar } from './raccoon';
import Phaser from 'phaser';
import { sfx } from '../audio';
import { Account } from '../cloud/account';
import { balance } from '../core/economy';
import { fmt, t } from '../i18n';
import { SaveService } from '../save/SaveService';
import { openAuthDialog } from './AuthDialog';
import { addBackground, Button, drawIcon, text } from './draw';
import type { Rect } from './decorLayout';
import { drawBolt, drawCoin, iconObj, richText } from './currency';
import { showEarnInfo } from './notEnough';
import { Modal } from './Modal';
import { C, H, W } from './theme';
import { uiText } from './UIText';
import { TYPE } from './typo';
import { plate, uiImage, uiOn } from './uiArt';

type G = Phaser.GameObjects.Graphics;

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
  // Картинками (10В.5) — плашка счётчика pill (3-slice по ширине).
  const pill = uiOn(scene, 'pill') ? plate(scene, 'pill', x, y, 200, 76).setDepth(depth) : null;
  const coinT = text(scene, 0, y, '0', 44).setOrigin(0, 0.5).setDepth(depth);
  const boltT = text(scene, 0, y, '0', 44).setOrigin(0, 0.5).setDepth(depth);
  const coinI = iconObj(scene, 'coin', 0, y, 20).setDepth(depth);
  const boltI = iconObj(scene, 'bolt', 0, y, 20).setDepth(depth);
  const refresh = () => {
    const w = wallet();
    coinT.setText(fmt(w.coins));
    boltT.setText(fmt(w.bolts));
    const total = 48 + coinT.width + 50 + 48 + boltT.width;
    let cx = x - total / 2;
    g.clear();
    if (pill) pill.resize(total + 64, 76).setX(x);
    else if (steelWindows()) drawSteelPill(g, cx - 24, y - 34, total + 48, 68, 'inset');
    else {
      g.fillStyle(0x000000, 0.32);
      g.fillRoundedRect(cx - 24, y - 34, total + 48, 68, 34);
      g.lineStyle(3, C.brassDark, 0.8);
      g.strokeRoundedRect(cx - 24, y - 34, total + 48, 68, 34);
    }
    coinI.setX(cx + 20);
    coinT.setX(cx + 48);
    cx += 48 + coinT.width + 50;
    boltI.setX(cx + 20);
    boltT.setX(cx + 48);
  };
  refresh();
  // Тап по кошельку — «Где заработать».
  const hit = scene.add.zone(x, y, 400, 76).setDepth(depth).setInteractive({ useHandCursor: true });
  hit.on('pointerup', () => showEarnInfo(scene));
  return { refresh, objects: [g, coinI, boltI, coinT, boltT, hit] };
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

/**
 * Фон экрана с вкладками (этап 5А.5). Вызывать в конце create, когда интерфейс уже построен: лампа висит ниже шапки
 * и левее заголовка (не заходит под шапку), перфопанель и календарь — по бокам от колонки интерфейса и прячутся,
 * если задевают шапку, вкладки, кнопки или надписи (их прямоугольники берутся со сцены; extra — то, что сцена
 * рисует графикой без размеров, например вывеска «скоро»).
 */
export function addTabBackground(scene: Phaser.Scene, topY: number, rowY: number, extra: Rect[] = []) {
  // Рисованная графика (10Б): тот же фон гаража, что у уровней «Гаража» (лампа, перфопанель, часы уже нарисованы).
  if (steelWindows() && addLevelBackground(scene, 'garage', TAB_BG_DIM, TAB_BG_LIFT)) {
    // Под шапкой — тень сверху: нарисованная лампа фона не спорит с заголовком и кошельком.
    const shade = scene.add.graphics().setDepth(-98);
    const paint = (v: ViewRect) => {
      shade.clear();
      shade.fillStyle(0x120b06, 0.7);
      shade.fillRect(v.x, v.y, v.w, topY + 70 - v.y);
      shade.fillGradientStyle(0x120b06, 0x120b06, 0x120b06, 0x120b06, 0.7, 0.7, 0, 0);
      shade.fillRect(v.x, topY + 70, v.w, 260);
    };
    paint(keepFitted(scene, paint));
    return;
  }
  const ui: Rect[] = [...extra];
  for (const o of scene.children.list) {
    const obj = o as Phaser.GameObjects.GameObject & { getBounds?: () => Phaser.Geom.Rectangle; depth?: number; visible?: boolean };
    if (!obj.getBounds || (obj.depth ?? 0) < 0 || obj.visible === false) continue;
    const r = obj.getBounds();
    if (r.width <= 0 || r.width >= W || r.bottom < topY + 60 || r.y > rowY) continue;
    ui.push({ x: r.x - 16, y: r.y - 16, w: r.width + 32, h: r.height + 32 });
  }
  const left = Math.min(W / 2 - 200, ...ui.map((r) => r.x));
  const right = Math.max(W / 2 + 200, ...ui.map((r) => r.x + r.w));
  addBackground(scene, {
    lamp: { x: 200, y: topY - 100 },
    field: () => ({ left, right }),
    avoid: () => [{ x: -W, y: topY - 70, w: W * 3, h: 140 }, { x: -W, y: rowY + 40 - TAB_BAR_HALF - 20, w: W * 3, h: 600 }, ...ui],
    decorTop: topY + 300,
  });
}

/** Затемнение рисованного фона экранов с вкладками: интерфейса больше, чем на уровне, — фон тише. */
export const TAB_BG_DIM = 0.4;
/** Фон экранов с вкладками поднят на 12 % высоты: нарисованная лампа — под шапкой, а не за заголовком. */
export const TAB_BG_LIFT = 0.12;

/**
 * Половина высоты нижней панели вкладок: от верха панели до низа безопасной зоны — 2 × 77, ниже — только заливка
 * до края экрана (полоска «домой»). Подписи — на ~8 pt выше безопасной зоны (после аудита сборки 65 — компактнее).
 */
export const TAB_BAR_HALF = 77;

/**
 * Нижняя панель вкладок: тёмная доска с латунными заклёпками, активная вкладка подсвечена оранжевым.
 * y — центр панели (у экранов с вкладками — edgeRows(bounds).rowY + 40).
 */
export function addTabBar(scene: Phaser.Scene, active: Tab, y: number, go: (key: Tab) => void) {
  const bar = scene.add.container(0, 0).setDepth(30);
  const bg = scene.add.graphics();
  // Рисованная графика (10Б): стальной лист с уголком и заклёпками, активная вкладка — жёлтая стальная плашка.
  const steel = steelWindows();
  // Картинками (10В.5) — панель tabbar (9-slice) до низа экрана, вкладки — tab_active / tab_idle.
  const art = uiOn(scene, 'tabbar') && uiOn(scene, 'tabActive') && uiOn(scene, 'tabIdle');
  if (art) bar.add(plate(scene, 'tabbar', W / 2, y - TAB_BAR_HALF + H / 2, W * 3, H, 1));
  else if (steel) {
    drawSteelBar(bg, -W, y - TAB_BAR_HALF, W * 3, H);
    for (let x = 30; x < W; x += W / 8) steelRivet(bg, x, y - TAB_BAR_HALF + 11, 5.5);
  } else {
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
  }
  bar.add(bg);
  const step = W / TABS.length;
  TABS.forEach((tab, i) => {
    const x = step * (i + 0.5);
    const on = tab.key === active;
    const g = scene.add.graphics();
    // Плашка y − 67…y + 19 (между верхом панели и подписью); значок — по центру её лицевой части (y − 24).
    if (art) bar.add(uiImage(scene, on ? 'tabActive' : 'tabIdle', x, y - 24, step - 14, 86));
    else if (on && steel) drawSteelPill(g, x - step / 2 + 18, y - 68, step - 36, 140, 'yellow');
    else if (on) {
      g.fillStyle(C.primary, 0.18);
      g.fillRoundedRect(x - step / 2 + 14, y - 70, step - 28, 144, 32);
      g.lineStyle(3, C.primary, 0.6);
      g.strokeRoundedRect(x - step / 2 + 14, y - 70, step - 28, 144, 32);
    }
    // Картинками значок — целиком на лицевой части плашки (отступы ≥ 10 % её высоты), подпись — под ней на панели.
    const fresh = tab.key === 'Workshop' && newDistrict() !== null;
    const ig = scene.add.graphics().setPosition(fresh ? x - 78 : x, art ? y - 24 : y - 16);
    const iconColor = steel ? (on ? 0x3a1d05 : 0xd4dadf) : on ? C.primary : 0xe0c49c;
    drawTabIcon(ig, tab.key, art ? 48 : 60, iconColor);
    // Подпись сжимается по ширине вкладки (как кнопки), с зазором до соседних — на длинных языках не налезает.
    const labelColor = art ? (on ? '#ffd84a' : '#c9d0d6') : steel ? (on ? '#3a1d05' : '#c9d0d6') : on ? '#ff9f43' : C.textDim;
    const label = text(scene, x, y + 40, tab.label(), 34, labelColor, true, { w: step - 34, lines: 1 });
    const zone = scene.add.zone(x, y, step, 2 * TAB_BAR_HALF).setInteractive({ useHandCursor: true });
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
    // Новый район мастерской, где игрок ещё не был (1.1.0), — «новое» рядом со значком вкладки, пока не зайдёт.
    if (fresh) {
      const tag = scene.add.container(x + 40, y - 24).setName('tab-new');
      const lbl = text(scene, 0, 0, t('ws_new_badge'), 34, '#ffffff', true, { w: 170, lines: 1 });
      const tw = lbl.width * lbl.scaleX + 40;
      tag.add([scene.add.graphics().fillStyle(0xd63a2f, 1).fillRoundedRect(-tw / 2, -25, tw, 50, 25).lineStyle(4, 0xfff4dc, 1).strokeRoundedRect(-tw / 2, -25, tw, 50, 25), lbl]);
      bar.add(tag);
      scene.tweens.add({ targets: tag, scale: 1.06, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    // Выполненные незабранные заказы клиентов (этап 9.4) — красный кружок с числом на «Мастерской».
    const ready = tab.key === 'Workshop' ? ordersReadyCount() : 0;
    if (ready > 0) {
      const bx = fresh ? x - 50 : x + 40;
      const by = y - 60;
      if (uiOn(scene, 'badge')) bar.add(uiImage(scene, 'badge', bx, by, 64));
      else {
        const dot = scene.add.graphics();
        dot.fillStyle(0xd63a2f, 1);
        dot.fillCircle(bx, by, 28);
        dot.lineStyle(4, 0xfff4dc, 1);
        dot.strokeCircle(bx, by, 28);
        bar.add(dot);
      }
      bar.add(text(scene, bx, by, String(ready), 34, '#ffffff', true));
    }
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
/** Шапка экрана с вкладками: профиль, кошелёк и «Войти»/облако (login: false — без неё: в профиле своя большая кнопка). */
export function addHeader(scene: Phaser.Scene, y: number, go: (key: Tab) => void, opts: { login?: boolean } = {}) {
  // Кнопка профиля — голова енота-аватара (этап 9.1).
  // Картинками (10В.5) — аватар avatars/avatar_N в своей рамке, без плашки кнопки.
  const bare = !!avatarTexture(scene, myAvatar().id);
  const prof = new Button(scene, 82, y, { w: 112, h: 112, bare, onClick: () => go('Profile') }).setDepth(21);
  prof.add(faceImage(scene, 0, bare ? 0 : 2, bare ? 124 : 118 / 1.15));
  const w = addWallet(scene, W / 2 - 20, y);
  // Низ шапки: всплывающее (тосты, облачка) ставим ниже (popupArea).
  scene.data.set('headerBottom', y + 66);
  const user = Account.user;
  if (opts.login === false) return { wallet: w, login: null };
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
/** Вывеска «скоро»; возвращает её прямоугольник вместе с верёвками (для фона: декор её не задевает). */
export function addComingSoon(scene: Phaser.Scene, cy: number, tab: Tab, title: string, body: string): Rect {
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

  // Картинками (10В.5) — вывеска panel_large (9-slice), значок — на круглой кнопке button_round.
  const art = uiOn(scene, 'panelLarge');
  if (art) {
    g.fillStyle(0x000000, 0.4);
    g.fillRoundedRect(W / 2 - w / 2 + 10, top + 18, w, h, 40);
    plate(scene, 'panelLarge', W / 2, top + h / 2, w, h);
    titleT.setDepth(1);
    bodyT.setDepth(1);
  } else if (steelWindows()) drawSteelPlate(g, W / 2 - w / 2, top, w, h, 40);
  else {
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
  }
  // Две верёвки: вывеска висит на гвоздях.
  g.lineStyle(6, 0x3b2a1e, 1);
  g.lineBetween(W / 2 - w / 3, top - 90, W / 2 - w / 3, top + 6);
  g.lineBetween(W / 2 + w / 3, top - 90, W / 2 + w / 3, top + 6);
  const icon = scene.add.container(W / 2, iconY).setDepth(1);
  const ig = scene.add.graphics();
  if (uiOn(scene, 'buttonRound')) icon.add(uiImage(scene, 'buttonRound', 0, 0, iconR * 2.2));
  else {
    ig.fillStyle(0x000000, 0.3);
    ig.fillCircle(0, 6, iconR);
    ig.fillStyle(C.brassDark, 1);
    ig.fillCircle(0, 0, iconR);
    ig.fillStyle(C.brass, 1);
    ig.fillCircle(0, -4, iconR - 8);
  }
  drawTabIcon(ig, tab, 110, art ? 0xfff4dc : 0x3a1d05);
  icon.add(ig);
  scene.tweens.add({ targets: icon, angle: { from: -3, to: 3 }, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return { x: W / 2 - w / 2, y: top - 90, w, h: h + 90 };
}

export { drawBolt, drawCoin, richText };

/**
 * Короткое сообщение внизу видимой области (этап 11.1: итог покупки, «ролик не показался»): тёмная плашка поверх
 * окон, тает через 2 с. y — своя высота (единицы раскладки).
 */
export function toast(scene: Phaser.Scene, str: string, y?: number) {
  // Только внутри безопасной зоны и ниже шапки (сборка 67: на iPhone с Dynamic Island сообщения уходили под вырез).
  // По умолчанию — над панелью вкладок и кнопкой «Играть».
  const area = popupArea(scene);
  const c = scene.add.container(W / 2, 0).setDepth(300).setName('popup');
  const label = uiText(scene, 0, 0, str, { w: W - 220, lines: 2, size: TYPE.body, color: C.text });
  const h = label.height + 60;
  // Картинками (10В.5) — плашка pill; иначе тёмная скруглённая.
  if (uiOn(scene, 'pill')) c.add([plate(scene, 'pill', 0, 0, label.width + 110, h), label]);
  else {
    const g = scene.add.graphics();
    g.fillStyle(0x120a05, 0.92);
    g.fillRoundedRect(-label.width / 2 - 40, -label.height / 2 - 26, label.width + 80, label.height + 52, 30);
    c.add([g, label]);
  }
  c.setY(Phaser.Math.Clamp(y ?? area.bottom - 330, area.top + h / 2, area.bottom - h / 2));
  scene.tweens.add({ targets: c, alpha: 0, delay: 2200, duration: 300, onComplete: () => c.destroy() });
  return c;
}
