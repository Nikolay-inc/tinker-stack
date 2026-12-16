// Карточки правил поверх игры (перенесено из Glowtrail): заголовок, живая анимация на мини-стеллаже (настоящая
// логика игры, палец показывает ход) и 2–3 строки текста с одним выделенным словом. Запускается поверх уровня
// (перед первым знакомством с механикой и после поражения на уровне знакомства) или из профиля («Как играть»).

import Phaser from 'phaser';
import { ART, artKey, hasArt } from '../ui/art';
import { sfx } from '../audio';
import { t, tk } from '../i18n';
import { demoAction, demoState, markRulesSeen, RULE_CARDS, type RuleId } from '../rules';
import { Button, drawIcon, text } from '../ui/draw';
import { MiniRack } from '../ui/miniRack';
import { C, FONT, H, W } from '../ui/theme';
import { PT, SPACE, TYPE } from '../ui/typo';
import { currentView, keepFitted } from '../ui/viewport';
import { plate, uiImage, uiOn } from '../ui/uiArt';

export interface RulesData {
  cards: RuleId[];
  /** Сцена, поверх которой показываем (она на паузе). */
  from: string;
  index?: number;
}

/** Событие на game.events, когда карточки закрыты. */
export const RULES_CLOSED = 'rules-closed';

const PANEL_W = 920;
const PAD = SPACE.pad;
const GAP = Math.ceil(16 * PT);
const TEXT_W = PANEL_W - 2 * PAD;

/**
 * Текст правила с выделенным словом: слова в **…** — тёплым цветом и жирным. До 3 строк; не влезает —
 * шрифт уменьшается (не меньше подписи). Возвращает контейнер и высоту.
 */
function markText(scene: Phaser.Scene, str: string, size: number, w: number): { c: Phaser.GameObjects.Container; h: number } {
  const c = scene.add.container(0, 0);
  const words: { s: string; hot: boolean }[] = [];
  str
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .forEach((part) => {
      const hot = part.startsWith('**');
      for (const wd of part.replace(/\*\*/g, '').split(/\s+/).filter(Boolean)) words.push({ s: wd, hot });
    });
  for (let sz = size; ; sz -= 2) {
    c.removeAll(true);
    const objs = words.map((wd) => scene.add.text(0, 0, wd.s, { fontFamily: FONT, fontSize: `${sz}px`, color: wd.hot ? '#ffd36b' : C.text, fontStyle: wd.hot ? 'bold' : 'normal' }).setOrigin(0, 0.5));
    const space = sz * 0.28;
    const lines: Phaser.GameObjects.Text[][] = [[]];
    let lw = 0;
    for (const o of objs) {
      if (lines[lines.length - 1].length && lw + space + o.width > w) {
        lines.push([]);
        lw = 0;
      }
      lw += (lines[lines.length - 1].length ? space : 0) + o.width;
      lines[lines.length - 1].push(o);
    }
    if (lines.length > 3 && sz > TYPE.caption) {
      for (const o of objs) o.destroy();
      continue;
    }
    const lh = sz * 1.32;
    lines.forEach((ln, i) => {
      const total = ln.reduce((a, o) => a + o.width, 0) + space * (ln.length - 1);
      let x = -total / 2;
      for (const o of ln) {
        o.setPosition(x, (i - (lines.length - 1) / 2) * lh);
        c.add(o);
        x += o.width + space;
      }
    });
    c.setData('ui', { w, h: lh * lines.length, src: str.replace(/\*\*/g, '') });
    return { c, h: lh * lines.length };
  }
}

export class RulesScene extends Phaser.Scene {
  private data0!: RulesData;
  private alive = false;

  constructor() {
    super('Rules');
  }

  init(data: RulesData) {
    this.data0 = { index: 0, ...data };
  }

  create() {
    const { cards, index = 0 } = this.data0;
    const card = RULE_CARDS[cards[index]];
    this.alive = true;
    this.events.once('shutdown', () => (this.alive = false));
    keepFitted(this);
    const view = currentView(this);

    this.add.rectangle(W / 2, H / 2, W * 4, H * 4, 0x120a05, 0.8).setInteractive();
    const title = text(this, W / 2, 0, tk(`rule_${card.id}_title`), TYPE.title * 1.1, C.text, true, { w: PANEL_W - 2 * 130, lines: 1 });
    const body = markText(this, tk(`rule_${card.id}_text`), TYPE.body, TEXT_W);
    const last = index >= cards.length - 1;
    const dotsH = cards.length > 1 ? 30 + GAP : 0;
    const fixed = PAD + title.height + GAP + GAP + body.h + GAP + dotsH + 130 + PAD;
    // Мини-стеллаж занимает, что осталось, но не больше 640 и не меньше 420.
    const rackH = Math.max(420, Math.min(640, view.safeBottom - view.safeTop - 60 - fixed));
    const panelH = fixed + rackH;
    const top = (view.safeTop + view.safeBottom) / 2 - panelH / 2;
    const g = this.add.graphics();
    // Картинками (10В.5) — карточка panel_large (9-slice), заголовок на ленте ribbon.
    const art = uiOn(this, 'panelLarge');
    g.fillStyle(0x000000, 0.4);
    g.fillRoundedRect(W / 2 - PANEL_W / 2 + 8, top + 16, PANEL_W, panelH, 40);
    if (art) plate(this, 'panelLarge', W / 2, top + panelH / 2, PANEL_W, panelH);
    else {
      g.fillStyle(C.woodDark, 1);
      g.fillRoundedRect(W / 2 - PANEL_W / 2, top + 8, PANEL_W, panelH, 40);
      g.fillStyle(C.wood, 1);
      g.fillRoundedRect(W / 2 - PANEL_W / 2, top, PANEL_W, panelH - 6, 40);
      g.fillStyle(C.panel, 1);
      g.fillRoundedRect(W / 2 - PANEL_W / 2 + 24, top + 24, PANEL_W - 48, panelH - 54, 26);
    }
    g.setData('panel', { w: PANEL_W, h: panelH });
    let y = top + PAD;
    title.setY(y + title.height / 2 + 10).setDepth(5);
    if (uiOn(this, 'ribbon')) {
      title.setColor('#fff4dc').setShadow(0, 3, '#4a0d0d', 4, true, true);
      plate(this, 'ribbon', W / 2, title.y + 8, PANEL_W + 40, Math.max(118, title.height + 56)).setDepth(4);
    }
    y += title.height + GAP;

    // Мини-стеллаж с бланком заказа; у магнита — кнопка магнита справа снизу.
    const phase = card.phases[0];
    const rack = new MiniRack(this, demoState(phase), y, y + rackH);
    const magnetPos = phase.steps.some((s) => 'magnet' in s) ? { x: W / 2 + PANEL_W / 2 - 120, y: y + rackH - 70 } : undefined;
    if (magnetPos) {
      if (uiOn(this, 'buttonRound')) uiImage(this, 'buttonRound', magnetPos.x, magnetPos.y - 4, 136).setDepth(4);
      else {
        const mg = this.add.graphics().setDepth(4);
        mg.fillStyle(C.buttonEdge, 1);
        mg.fillRoundedRect(magnetPos.x - 62, magnetPos.y - 56, 124, 118, 24);
        mg.fillStyle(C.button, 1);
        mg.fillRoundedRect(magnetPos.x - 62, magnetPos.y - 62, 124, 112, 24);
      }
      // Магнит картинкой (этап 10Б.3), нет — значок в коде.
      if (hasArt(this, ART.magnet)) {
        const im = this.add.image(magnetPos.x, magnetPos.y - 6, artKey(ART.magnet)).setDepth(5);
        im.setScale(78 / Math.max(im.width, im.height));
      } else drawIcon(this.add.graphics().setPosition(magnetPos.x, magnetPos.y - 6).setDepth(5), 'magnet', 64, 0xfff4dc);
    }
    y += rackH + GAP;
    body.c.setPosition(W / 2, y + body.h / 2).setDepth(5);
    y += body.h + GAP;

    if (cards.length > 1) {
      const dots = this.add.graphics().setDepth(5);
      cards.forEach((_, i) => {
        dots.fillStyle(i === index ? C.primary : C.starEmpty, 1);
        dots.fillCircle(W / 2 + (i - (cards.length - 1) / 2) * 44, y + 15, i === index ? 13 : 10);
      });
      y += 30 + GAP;
    }
    const next = () => (last ? this.close() : this.scene.restart({ ...this.data0, index: index + 1 }));
    new Button(this, W / 2, y + 65, { w: 480, h: 130, label: last ? t('ok') : t('btn_next'), primary: true, fontSize: TYPE.number, onClick: next }).setDepth(6);
    this.input.keyboard?.once('keydown-ENTER', next);
    // Крестик: выйти сразу, не листая все карточки (все считаются показанными).
    new Button(this, W / 2 + PANEL_W / 2 - 82, top + 78, { w: 96, h: 96, icon: 'close', onClick: () => this.close() }).setDepth(6);
    this.input.keyboard?.once('keydown-ESC', () => this.close());

    void this.loop(rack, magnetPos);
  }

  /** Демонстрация по кругу, пока игрок читает: ходы на настоящей логике, звуки — только в первый раз. */
  private async loop(rack: MiniRack, magnetPos?: { x: number; y: number }) {
    const phase = RULE_CARDS[this.data0.cards[this.data0.index ?? 0]].phases[0];
    for (let round = 0; this.alive; round++) {
      rack.setState(demoState(phase));
      await rack.wait(700);
      for (const step of phase.steps) {
        if (!this.alive) return;
        if ('fail' in step) {
          await rack.fail(step.fail[0], step.fail[1]);
          if (round === 0 && this.alive) sfx.invalid();
        } else {
          const merged = await rack.play(demoAction(step), magnetPos);
          if (round === 0 && merged && this.alive) sfx.merge(2);
        }
        await rack.wait(500);
      }
      await rack.wait(1300);
    }
  }

  /** Закрыть карточки (крестик, Esc, кнопка). */
  close() {
    markRulesSeen(this.data0.cards);
    sfx.tap();
    const from = this.data0.from;
    this.scene.resume(from);
    this.game.events.emit(RULES_CLOSED, from);
    this.scene.stop();
  }
}
