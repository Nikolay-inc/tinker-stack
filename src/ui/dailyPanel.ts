// Окно «Награда дня» (этап 9.2, по образцу showDailyDialog Glowtrail): енот, сегодняшняя награда крупно,
// под ней неделя — 7 клеток (пройденные с галочкой, сегодня — оранжевая рамка), «Забрать». Награда уже получена —
// то же окно со всеми забранными днями и «Завтра — день N».

import Phaser from 'phaser';
import { sfx } from '../audio';
import { DAILY, rewardNow, type DailyReward } from '../core/calendar';
import { ownsSkin, skinById } from '../core/skins';
import { claimDaily, dailyAvailable, dailyStreak } from '../daily';
import { t, tk } from '../i18n';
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
    m.add(rewardIcon(scene, today, 150), 150);
    m.add(richText(scene, 0, 0, dailyLabel(today), TYPE.title, '#ffd36b', true, m.inner), TYPE.title + 10);
  }
  m.text(claimed ? t('daily_done', { n: (shownDay % 7) + 1 }) : t('daily_sub', { day: shownDay }), TYPE.body, C.textDim, 3);

  // Неделя: 7 клеток.
  const strip = scene.add.container(0, 0);
  const gap = 12;
  const cw = Math.floor((m.inner - gap * 6) / 7);
  const ch = 160;
  DAILY.forEach((r, i) => {
    const x = (i - 3) * (cw + gap);
    const done = claimed ? i + 1 <= shownDay : i + 1 < shownDay;
    const now = !claimed && i + 1 === shownDay;
    const g = scene.add.graphics();
    if (uiOn(scene, 'slot')) {
      // Картинками (10В.5) — ячейка slot (9-slice), сегодня — оранжевая рамка подсветкой, забранные — тусклые.
      strip.add(plate(scene, 'slot', x, 0, cw, ch, 0.4).setAlpha(done ? 0.55 : 1));
      if (now || i === 6) {
        g.lineStyle(now ? 6 : 3, now ? C.primary : C.brass, 1);
        g.strokeRoundedRect(x - cw / 2 + 2, -ch / 2 + 2, cw - 4, ch - 4, 14);
      }
    } else {
      g.fillStyle(now ? 0x5a3a18 : C.panel, done ? 0.55 : 1);
      g.fillRoundedRect(x - cw / 2, -ch / 2, cw, ch, 20);
      g.lineStyle(now ? 6 : 3, now ? C.primary : i === 6 ? C.brass : C.panelEdge, 1);
      g.strokeRoundedRect(x - cw / 2, -ch / 2, cw, ch, 20);
    }
    strip.add(g);
    strip.add(text(scene, x, -ch / 2 + 28, String(i + 1), TYPE.caption, now ? '#ffd36b' : C.textDim, true, { w: cw - 10 }));
    if (done) {
      const ck = scene.add.graphics().setPosition(x, 22);
      drawIcon(ck, 'check', 64, C.good);
      strip.add(ck);
    } else strip.add(rewardIcon(scene, effective(r), Math.min(cw - 20, 70)).setPosition(x, 22));
  });
  m.add(strip, ch);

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
