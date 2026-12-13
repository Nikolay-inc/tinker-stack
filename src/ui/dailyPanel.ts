// Окно «Награда дня» (этап 9.2, по образцу showDailyDialog Glowtrail): енот, сегодняшняя награда крупно,
// под ней неделя — 7 клеток (пройденные с галочкой, сегодня — оранжевая рамка), «Забрать». Награда уже получена —
// то же окно со всеми забранными днями и «Завтра — день N».

import Phaser from 'phaser';
import { sfx } from '../audio';
import { DAILY, type DailyReward } from '../core/calendar';
import { claimDaily, dailyAvailable, dailyStreak } from '../daily';
import { t } from '../i18n';
import { setAvatar } from '../profile';
import { SaveService } from '../save/SaveService';
import { drawCoin, richText } from './currency';
import { Button, drawIcon, text } from './draw';
import { Modal } from './Modal';
import { addRaccoonBadge, FACE_TEX, faceKey, myAvatar } from './raccoon';
import { C } from './theme';
import { TYPE } from './typo';

/** Подпись награды («+30 {coin}», «2 подсказки», «Енот «Хром»»). */
export function dailyLabel(r: DailyReward): string {
  if ('coins' in r) return t('daily_coins', { n: r.coins });
  if ('hints' in r) return t('daily_hints', { n: r.hints });
  return t('daily_skin');
}

/** Что выдаст день: редкий енот уже есть — монеты вместо него. */
const effective = (r: DailyReward): DailyReward => ('skin' in r && SaveService.load().economy.skins.includes(r.skin) ? { coins: r.orCoins } : r);

/** Значок награды размера s (центр 0,0). */
function rewardIcon(scene: Phaser.Scene, r: DailyReward, s: number) {
  const c = scene.add.container(0, 0);
  if ('coins' in r) {
    const g = scene.add.graphics();
    drawCoin(g, 0, 0, s * 0.42);
    c.add(g);
  } else if ('hints' in r) {
    const g = scene.add.graphics();
    drawIcon(g, 'bulb', s, C.select);
    c.add(g);
  } else c.add(addRaccoonBadge(scene, 0, 0, s * 0.46, r.skin));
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
  // Енот и заголовок.
  const head = scene.add.container(0, 0);
  const face = scene.add.image(0, 0, faceKey(myAvatar().id)).setScale(130 / FACE_TEX);
  const title = text(scene, 0, 0, t('daily_title'), TYPE.title * 1.1, C.text, true, { w: m.inner - 170 });
  const tw = 130 + 20 + title.width;
  face.setX(-tw / 2 + 65);
  title.setX(-tw / 2 + 150 + title.width / 2);
  head.add([face, title]);
  m.add(head, 130);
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
    g.fillStyle(now ? 0x5a3a18 : C.panel, done ? 0.55 : 1);
    g.fillRoundedRect(x - cw / 2, -ch / 2, cw, ch, 20);
    g.lineStyle(now ? 6 : 3, now ? C.primary : i === 6 ? C.brass : C.panelEdge, 1);
    g.strokeRoundedRect(x - cw / 2, -ch / 2, cw, ch, 20);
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
        if (skin !== undefined) after = () => showNewSkin(scene, skin, onClose);
      }
      m.close(true);
    },
  });
  m.buttons([btn]);
  m.open();
  return m;
}

/** Получен редкий енот: показать и предложить надеть сразу. */
function showNewSkin(scene: Phaser.Scene, id: number, onClose: () => void) {
  const m = new Modal(scene, { w: 860, onClose });
  m.add(addRaccoonBadge(scene, 0, 0, 110, id, { selected: true }), 230);
  m.title(t('daily_skin'), TYPE.title);
  m.text(t('daily_skin_text'), TYPE.body, C.textDim, 3);
  m.buttons([
    new Button(scene, 0, 0, { w: 300, h: 110, label: t('daily_later'), onClick: () => m.close() }),
    new Button(scene, 0, 0, {
      w: 360,
      h: 120,
      label: t('daily_wear'),
      primary: true,
      onClick: () => {
        setAvatar(id);
        m.close();
      },
    }),
  ]);
  m.open();
}
