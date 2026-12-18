// Окно «Награда дня» (этап 9.2, по образцу showDailyDialog Glowtrail): енот, сегодняшняя награда крупно,
// под ней неделя — 7 крупных клеток в 2 ряда (пройденные с галочкой, сегодня — оранжевая рамка и пульс,
// 7-й день — на две колонки), под неделей пояснение и «Забрать». Награда уже получена —
// то же окно со всеми забранными днями и «Завтра — день N».

import Phaser from 'phaser';
import { sfx } from '../audio';
import { DAILY, rewardNow, type DailyReward } from '../core/calendar';
import { ownsSkin, skinById } from '../core/skins';
import { claimDaily, dailyAvailable, dailyStreak } from '../daily';
import { fmt, t, tk } from '../i18n';
import { SaveService } from '../save/SaveService';
import { iconObj, richText } from './currency';
import { ART, artKey, hasArt } from './art';
import { plate, uiOn } from './uiArt';
import { Button, drawIcon, text } from './draw';
import { Modal } from './Modal';
import { addRaccoonBadge, faceImage } from './raccoon';
import { C } from './theme';
import { TYPE } from './typo';
import { skinIcon } from './skinPreview';
import { wearAndApply } from './skinShop';

/** Что выдаст день: монеты, подсказки или скин календаря (первый, которого нет; все есть — монеты). */
type Give = { coins?: number; hints?: number; skin?: string };

/** Подпись награды («+30 {coin}», «2 подсказки», название скина). */
export function dailyLabel(r: Give): string {
  if (r.coins) return t('daily_coins', { n: r.coins });
  if (r.hints) return t('daily_hints', { n: r.hints });
  return r.skin ? tk(`skin.${r.skin}`) : '';
}

const effective = (r: DailyReward): Give => rewardNow(r, (id) => ownsSkin(SaveService.load().economy, id));

/** Значок награды размера s (центр 0,0). */
function rewardIcon(scene: Phaser.Scene, r: Give, s: number) {
  const c = scene.add.container(0, 0);
  if (r.coins) c.add(iconObj(scene, 'coin', 0, 0, s * 0.42));
  else if (r.hints) {
    if (hasArt(scene, ART.ui.hint)) c.add(scene.add.image(0, 0, artKey(ART.ui.hint)).setDisplaySize(s, s));
    else {
      const g = scene.add.graphics();
      drawIcon(g, 'bulb', s, C.select);
      c.add(g);
    }
  } else if (r.skin) c.add(skinIcon(scene, r.skin, s * (skinById(r.skin)?.slot === 'car' ? 1.6 : 1.15)));
  return c;
}

/** Подпись под значком клетки: «+20», «+2», на 7-й — название скина. */
function cellLabel(r: Give): string {
  if (r.coins) return `+${fmt(r.coins)}`;
  if (r.hints) return `+${fmt(r.hints)}`;
  return r.skin ? tk(`skin.${r.skin}`) : '';
}

/** Главный приз 7-го дня: скин крупно, монеты — горкой из трёх. */
function prizeIcon(scene: Phaser.Scene, r: Give, ch: number) {
  if (!r.coins) return rewardIcon(scene, r, ch * 0.6);
  const c = scene.add.container(0, 0);
  const s = ch * 0.46;
  c.add(rewardIcon(scene, r, s * 0.8).setPosition(-s * 0.55, s * 0.08));
  c.add(rewardIcon(scene, r, s * 0.8).setPosition(s * 0.55, s * 0.08));
  c.add(rewardIcon(scene, r, s).setPosition(0, -s * 0.04));
  return c;
}

/** Скин 7-го дня в клетке высотой ch: енот — портретом почти на всю высоту, машина — по ширине. */
function skinPrize(scene: Phaser.Scene, id: string, ch: number) {
  return skinIcon(scene, id, ch * 1.1);
}

/**
 * Неделя — 7 клеток в 2 ряда по 4 колонки: 1–4 сверху, внизу 5, 6 и 7-й день на две колонки (главный приз).
 * Забранные — значок притушен, сверху галочка; сегодня — оранжевая рамка, свет за значком и мягкая пульсация.
 */
function weekGrid(scene: Phaser.Scene, inner: number, shownDay: number, claimed: boolean) {
  const c = scene.add.container(0, 0);
  const gap = 18;
  const cw = Math.floor((inner - gap * 3) / 4);
  const ch = Math.round(cw * 1.24);
  const h = ch * 2 + gap;
  const art = uiOn(scene, 'slot');
  DAILY.forEach((r, i) => {
    const big = i === 6;
    const col = i < 4 ? i : i - 4;
    const row = i < 4 ? 0 : 1;
    const w = big ? cw * 2 + gap : cw;
    const x = -inner / 2 + col * (cw + gap) + w / 2;
    const y = -h / 2 + row * (ch + gap) + ch / 2;
    const done = claimed ? i + 1 <= shownDay : i + 1 < shownDay;
    const now = !claimed && i + 1 === shownDay;
    const cell = scene.add.container(x, y);
    const g = scene.add.graphics();
    if (art) cell.add(plate(scene, 'slot', 0, 0, w, ch, 0.5).setAlpha(done ? 0.6 : 1));
    else {
      g.fillStyle(now ? 0x5a3a18 : C.panel, done ? 0.55 : 1);
      g.fillRoundedRect(-w / 2, -ch / 2, w, ch, 22);
    }
    // Свет за значком: сегодня — тёплый, у главного приза — золотой.
    if ((now || big) && !done) {
      const glow = scene.add.graphics();
      for (let k = 6; k >= 1; k--) {
        glow.fillStyle(big ? 0xffd36b : 0xffc060, 0.12);
        glow.fillCircle(0, -4, (ch * 0.42 * k) / 6 + 10);
      }
      cell.add(glow);
    }
    cell.add(g);
    if (now) {
      // Сегодня — тёплая подсветка всей клетки.
      g.fillStyle(0xffa040, 0.16);
      g.fillRoundedRect(-w / 2 + 6, -ch / 2 + 6, w - 12, ch - 12, 16);
    }
    if (now || big || !art) {
      g.lineStyle(now ? 7 : big ? 5 : 3, now ? C.primary : big ? C.brass : C.panelEdge, 1);
      g.strokeRoundedRect(-w / 2 + 3, -ch / 2 + 3, w - 6, ch - 6, 18);
    }
    const give = effective(r);
    // Скин 7-го дня (после сборки 89): портрет или образец слева крупно, номер дня и название — справа в 2 строки
    // (подпись под значком вылезала за рамку клетки).
    const side = big && !!give.skin && skinById(give.skin)?.slot !== 'car';
    const iconX = side ? -w / 2 + ch * 0.44 : 0;
    const icon = big ? (side ? skinPrize(scene, give.skin!, ch) : prizeIcon(scene, give, ch)) : rewardIcon(scene, give, ch * 0.46);
    icon.setPosition(iconX, side ? 0 : -ch * 0.02);
    if (done) icon.setAlpha(0.35);
    cell.add(icon);
    if (side) {
      const left = iconX + ch * 0.38;
      const tx = (left + w / 2 - 16) / 2;
      const tw = w / 2 - 16 - left;
      cell.add(text(scene, tx, -ch / 2 + 50, String(i + 1), TYPE.body, now ? '#ffd36b' : C.textDim, true, { w: tw }));
      cell.add(text(scene, tx, 14, cellLabel(give), TYPE.caption * 1.15, done ? C.textDim : '#ffd36b', true, { w: tw, lines: 2 }));
    } else {
      cell.add(text(scene, 0, -ch / 2 + 44, String(i + 1), TYPE.body, now ? '#ffd36b' : C.textDim, true, { w: w - 20 }));
      cell.add(text(scene, 0, ch / 2 - 46, cellLabel(give), TYPE.caption * (big ? 1 : 1.15), done ? C.textDim : '#ffd36b', true, { w: w - 40, lines: 1 }));
    }
    if (done) {
      const ck = scene.add.graphics().setPosition(iconX, -ch * 0.02);
      drawIcon(ck, 'check', ch * 0.42, C.good);
      cell.add(ck);
    }
    if (now) scene.tweens.add({ targets: cell, scale: 1.05, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    c.add(cell);
  });
  // Сегодняшняя клетка — поверх соседей (пульсирует и чуть вылезает за свой край).
  const today = c.list[shownDay - 1];
  if (!claimed && today) c.bringToTop(today);
  return { c, h };
}

/**
 * Показать окно. Сегодня ещё не забрано — «Забрать» (закрыть иначе нельзя), иначе — просмотр. onClose — после
 * закрытия (обновить кошелёк и кнопку-подарок).
 */
export function showDaily(scene: Phaser.Scene, onClose: () => void) {
  const day = dailyAvailable();
  const claimed = day === null;
  const shownDay = day ?? dailyStreak();
  let after = onClose;
  const m = new Modal(scene, { w: 940, closable: claimed, onClose: () => after() });
  // Енот и заголовок; картинками (10В.5) — заголовок на ленте ribbon (енот — на аватаре в шапке).
  if (uiOn(scene, 'ribbon')) m.title(t('daily_title'), TYPE.title * 1.1);
  else {
    const head = scene.add.container(0, 0);
    const face = faceImage(scene, 0, 0, 130 / 1.15);
    const title = text(scene, 0, 0, t('daily_title'), TYPE.title * 1.1, C.text, true, { w: m.inner - 170 });
    const tw = 130 + 20 + title.width;
    face.setX(-tw / 2 + 65);
    title.setX(-tw / 2 + 150 + title.width / 2);
    head.add([face, title]);
    m.add(head, 130);
  }
  if (!claimed) {
    const today = effective(DAILY[shownDay - 1]);
    m.add(rewardIcon(scene, today, 130), 130);
    m.add(richText(scene, 0, 0, dailyLabel(today), TYPE.title, '#ffd36b', true, m.inner), TYPE.title + 10);
  }
  const week = weekGrid(scene, m.inner, shownDay, claimed);
  m.add(week.c, week.h, 28);
  // Пояснение — под неделей, над кнопкой.
  m.text(claimed ? t('daily_done', { n: (shownDay % 7) + 1 }) : t('daily_sub', { day: shownDay }), TYPE.body, C.textDim, 3);

  const btn = new Button(scene, 0, 0, {
    w: 460,
    h: 124,
    label: claimed ? t('close') : t('daily_claim'),
    primary: true,
    onClick: () => {
      if (!claimed) {
        const res = claimDaily();
        sfx.win();
        const skin = res?.give.skin;
        if (skin) after = () => showNewSkin(scene, skin, onClose);
      }
      m.close(true);
    },
  });
  m.buttons([btn]);
  m.open();
  return m;
}

/** Получен скин (календарь, награда района): показать и предложить надеть сразу. */
export function showNewSkin(scene: Phaser.Scene, id: string, onClose: () => void, text = t('skin_new_text')) {
  const m = new Modal(scene, { w: 860, onClose });
  const it = skinById(id);
  if (it?.avatar !== undefined) m.add(addRaccoonBadge(scene, 0, 0, 110, it.avatar, { selected: true }), 230);
  else m.add(skinIcon(scene, id, 320), 230);
  m.title(tk(`skin.${id}`), TYPE.title);
  m.text(text, TYPE.body, C.textDim, 3);
  m.buttons([
    new Button(scene, 0, 0, { w: 300, h: 110, label: t('daily_later'), onClick: () => m.close() }),
    new Button(scene, 0, 0, {
      w: 360,
      h: 120,
      label: t('daily_wear'),
      primary: true,
      onClick: () => {
        wearAndApply(scene, id);
        m.close();
      },
    }),
  ]);
  m.open();
}
