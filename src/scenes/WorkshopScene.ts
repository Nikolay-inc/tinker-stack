// Вкладка «Мастерская» (этап 6, по образцу VillageScene Glowtrail): двор района, нарисованный в коде, —
// 10 построек на своих ступенях, дороги, украшения, машина мечты. Сверху — район со стрелками, репутация и
// ближайшая цель района; тап по постройке — окно с описанием и покупкой, новая ступень — анимация на карте.
// Первое восстановление бесплатное: рука ведёт к верстаку и к кнопке в окне.

import Phaser from 'phaser';
import { sfx } from '../audio';
import { buildingStep, districtBuildings, districtOpen, nextStep, nextToRestore, reputation } from '../core/workshop';
import { DISTRICT_AFTER, DISTRICTS, FREE_FIRST, type DistrictId } from '../core/workshopData';
import { t, tk } from '../i18n';
import { SaveService } from '../save/SaveService';
import { markTip, tipSeen } from '../tutorial';
import { richText } from '../ui/currency';
import { Button, drawIcon, drawStar, HAND_TIP, text } from '../ui/draw';
import { createMapTextures } from '../ui/mapScenery';
import { addComingSoon, addHeader, addTabBackground, addTabBar, type Tab } from '../ui/meta';
import type { Modal } from '../ui/Modal';
import { C, W } from '../ui/theme';
import { showTour } from '../ui/tour';
import { SPACE, TYPE } from '../ui/typo';
import { uiText } from '../ui/UIText';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { ART_RES, buildingKey, createBuildingTextures, createYardTextures, hasArt, roadKey } from '../ui/workshopArt';
import { ART_H, badgeRect, BADGE_H, BADGE_W, CAR_PAD, MAP_H, MAP_W, mapScale, ROADS, SPOTS } from '../ui/workshopLayout';
import { buildingName, showBuilding, showReputation, type WorkshopHost } from '../ui/workshopPanels';
import { workshopNow } from '../workshopStore';
import { goTab } from './MenuScene';

/** Районы, у которых уже нарисован двор (остальные — «скоро», даже если открыты). */
const DRAWN: readonly DistrictId[] = ['garage'];
const GOAL_H = 96;

export class WorkshopScene extends Phaser.Scene implements WorkshopHost {
  district: DistrictId = 'garage';
  modal?: Modal;
  teachFirst = false;
  private topY = 0;
  private rowY = 0;
  private header!: Phaser.GameObjects.Container;
  private map!: Phaser.GameObjects.Container;
  private mapS = 1;
  private mapX = 0;
  private mapY = 0;
  private arts = new Map<string, Phaser.GameObjects.Image>();
  private wallet?: { refresh: () => void };
  private hand?: Phaser.GameObjects.Container;
  private goalRect = { x: 0, y: 0 };

  constructor() {
    super('Workshop');
  }

  init(data: { district?: DistrictId }) {
    if (data?.district) this.district = data.district;
  }

  create() {
    const b = stretchLayout(this);
    const { topY, rowY } = edgeRows(b);
    this.topY = topY;
    this.rowY = rowY;
    this.modal = undefined;
    this.hand = undefined;
    this.cameras.main.fadeIn(200, 34, 21, 13);
    createYardTextures(this);
    createMapTextures(this);
    createBuildingTextures(this, DISTRICTS.flatMap((d) => districtBuildings(d).map((x) => x.id)).filter(hasArt));
    const go = (k: Tab) => goTab(this, k);
    const h = addHeader(this, topY, go);
    this.wallet = h.wallet;
    this.header = this.add.container(0, 0).setDepth(22);
    this.map = this.add.container(0, 0).setDepth(5);
    this.drawHeader();
    const mapRect = this.drawMap();
    addTabBar(this, 'Workshop', rowY + 40, go);
    addTabBackground(this, topY, rowY, [mapRect]);
    this.startTeaching();
  }

  // -------------------------------------------------------------------------
  // WorkshopHost

  refresh() {
    this.wallet?.refresh();
    this.drawHeader();
    this.drawMap();
  }

  // -------------------------------------------------------------------------
  // Шапка: район со стрелками, репутация, цель района

  private get rows() {
    const y = this.topY;
    return { title: y + 135, rep: y + 222, goal: y + 318, bottom: y + 318 + GOAL_H / 2 };
  }

  private drawHeader() {
    const hd = this.header;
    hd.removeAll(true);
    const r = this.rows;
    const d = this.district;
    const idx = DISTRICTS.indexOf(d);
    hd.add(text(this, W / 2, r.title, tk(`world.${d}`), 60, C.text, true, { w: W - 2 * (SPACE.pad + 130) }).setShadow(0, 0, '#ffb347', 18, true, true));
    const arrow = (dir: -1 | 1) => {
      const target = DISTRICTS[idx + dir];
      const b = new Button(this, dir < 0 ? SPACE.pad + 55 : W - SPACE.pad - 55, r.title, { w: 104, h: 96, icon: 'back', onClick: () => this.switchDistrict(target) });
      // Стрелка вправо — та же «назад», отражённая (только значок, не доска кнопки).
      if (dir > 0) (b.list[1] as Phaser.GameObjects.Graphics).setScale(-1, 1);
      if (!districtOpen(target, SaveService.load().progress)) b.setAlpha(0.6);
      hd.add(b);
    };
    if (idx > 0) arrow(-1);
    if (idx < DISTRICTS.length - 1) arrow(1);
    if (!this.districtShown()) return;
    this.drawRep(r.rep);
    this.drawGoal(r.goal);
  }

  /** Полоса репутации: «Репутация N» и сколько покупок до следующих болтов. */
  private drawRep(y: number) {
    const rep = reputation(workshopNow().w);
    const w = 620;
    const h = 56;
    const x0 = W / 2 - w / 2;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.45);
    g.fillRoundedRect(x0, y - h / 2, w, h, h / 2);
    g.fillStyle(0xffb347, 0.85);
    g.fillRoundedRect(x0, y - h / 2, Math.max(h, (w * rep.into) / rep.step), h, h / 2);
    g.lineStyle(3, C.brassDark, 0.9);
    g.strokeRoundedRect(x0, y - h / 2, w, h, h / 2);
    const star = this.add.graphics();
    drawStar(star, x0 + 34, y, 20, C.star);
    const label = uiText(this, x0 + 66, y, t('ws_rep', { n: rep.level }), { w: w - 230, lines: 1, size: TYPE.caption, color: '#ffffff', originX: 0, align: 'left' }).setShadow(0, 2, '#000', 4, true, true);
    const val = richText(this, x0 + w - 90, y, `${rep.into}/${rep.step} {bolt}`, TYPE.caption, '#ffffff', true, 150);
    const zone = this.add.zone(W / 2, y, w, h + 20).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => !this.modal && showReputation(this));
    this.header.add([g, star, label, val, zone]);
  }

  /** Ближайшая цель района: восстановить следующую постройку, иначе — самая дешёвая следующая ступень. */
  private drawGoal(y: number) {
    const v = workshopNow();
    const d = this.district;
    const next = nextToRestore(v.w, d);
    let id: string | null = next?.id ?? null;
    let step = 1;
    let price = 0;
    if (next) price = nextStep(v.w, next.id)!.bolts;
    else {
      const ups = districtBuildings(d)
        .map((x) => ({ id: x.id, n: nextStep(v.w, x.id) }))
        .filter((x) => x.n)
        .sort((a, z) => a.n!.bolts - z.n!.bolts);
      if (ups.length) ({ id } = ups[0]), (step = ups[0].n!.step), (price = ups[0].n!.bolts);
      else id = null;
    }
    this.goalRect = { x: W / 2, y };
    if (!id) {
      this.header.add(text(this, W / 2, y, t('ws_goal_done'), TYPE.body, '#ffd45a', true, { w: W - 120, lines: 2 }));
      return;
    }
    const goalId = id;
    const name = buildingName(goalId);
    const can = v.bolts >= price;
    const label = price === 0 ? t('ws_goal_free', { name }) : can ? tk(`ws_goal_${step}`, { name, n: price }) : t('ws_goal_more', { name, n: price - v.bolts });
    const c = this.add.container(W / 2, y);
    const rt = richText(this, 0, 0, label, TYPE.body - 4, can ? '#3a1d05' : C.textDim, true, W - 260);
    const w = Math.min(W - 120, rt.width + 90);
    const g = this.add.graphics();
    if (can) {
      g.fillStyle(C.primaryDark, 1);
      g.fillRoundedRect(-w / 2, -GOAL_H / 2 + 6, w, GOAL_H, GOAL_H / 2);
      g.fillStyle(C.primary, 1);
      g.fillRoundedRect(-w / 2, -GOAL_H / 2, w, GOAL_H - 4, GOAL_H / 2);
    } else {
      g.fillStyle(0x2a1c12, 0.92);
      g.fillRoundedRect(-w / 2, -GOAL_H / 2, w, GOAL_H, GOAL_H / 2);
      g.lineStyle(3, C.brass, 0.4);
      g.strokeRoundedRect(-w / 2, -GOAL_H / 2, w, GOAL_H, GOAL_H / 2);
    }
    const zone = this.add.zone(0, 0, w, GOAL_H).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => this.openBuilding(goalId));
    c.add([g, rt, zone]);
    this.header.add(c);
    if (can) this.tweens.add({ targets: c, scale: 1.03, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  // -------------------------------------------------------------------------
  // Карта района

  /** Двор этого района уже нарисован и открыт. */
  private districtShown() {
    return DRAWN.includes(this.district) && districtOpen(this.district, SaveService.load().progress);
  }

  private mapArea() {
    const yTop = this.rows.bottom + 30;
    const yBot = this.rowY - 190;
    const s = mapScale(yBot - yTop);
    return { yTop, yBot, s, x: W / 2 - (MAP_W * s) / 2, y: yTop + (yBot - yTop - MAP_H * s) / 2 };
  }

  /** Прямоугольник карты в мировых координатах (для фона: декор стены его не задевает). */
  private drawMap() {
    const map = this.map;
    map.removeAll(true);
    this.arts.clear();
    const a = this.mapArea();
    this.mapS = a.s;
    this.mapX = a.x;
    this.mapY = a.y;
    map.setPosition(a.x, a.y).setScale(a.s);
    if (!this.districtShown()) {
      const d = this.district;
      const open = districtOpen(d, SaveService.load().progress);
      const sign = addComingSoon(this, (a.yTop + a.yBot) / 2, 'Workshop', tk(`world.${d}`), open ? t('ws_soon') : t('ws_locked', { n: DISTRICT_AFTER[d] }));
      return { x: sign.x, y: sign.y, w: sign.w, h: sign.h };
    }
    // На высоком экране двор продолжается вверх (стена) и вниз (бетон) — без пустой полосы.
    const ext = Math.max(0, (a.yBot - a.yTop) / a.s - MAP_H) / 2;
    this.drawYard(ext);
    const v = workshopNow();
    const list = districtBuildings(this.district);
    // Постройки — сзади вперёд (дальние раньше), бирки — поверх всего.
    const order = list.map((b, i) => ({ b, i })).sort((p, q) => SPOTS[p.i].base - SPOTS[q.i].base);
    for (const { b, i } of order) {
      const sp = SPOTS[i];
      const step = buildingStep(v.w, b.id);
      const img = this.add.image(sp.x, sp.base, buildingKey(b.id, step)).setOrigin(0.5, 1).setScale(sp.scale / ART_RES);
      img.setInteractive({ useHandCursor: true, pixelPerfect: false });
      img.on('pointerup', () => this.openBuilding(b.id));
      map.add(img);
      this.arts.set(b.id, img);
    }
    for (const [i, b] of list.entries()) map.add(this.badge(b.id, i));
    return { x: a.x, y: a.y - ext * a.s, w: MAP_W * a.s, h: (MAP_H + 2 * ext) * a.s };
  }

  /** Двор: бетон, задняя кирпичная стена, дороги, площадка машины. */
  private drawYard(ext: number) {
    const map = this.map;
    const v = workshopNow();
    const ground = this.add.tileSprite(0, -ext, MAP_W, MAP_H + 2 * ext, 'ws_concrete').setOrigin(0);
    const wall = this.add.tileSprite(0, -ext, MAP_W, 150 + ext, 'ws_wall').setOrigin(0).setTilePosition(0, (128 - (ext % 128)) % 128);
    const edge = this.add.graphics();
    edge.fillStyle(0x000000, 0.35);
    edge.fillRect(0, 150, MAP_W, 10);
    // Края карты мягко уходят в фон.
    const frame = this.add.graphics();
    frame.lineStyle(6, C.brassDark, 0.8);
    frame.strokeRoundedRect(0, -ext, MAP_W, MAP_H + 2 * ext, 18);
    map.add([ground, wall, edge]);
    ROADS.forEach((r, i) => {
      const step = Math.min(3, v.w.roads[`${this.district}:${i}`] ?? 0);
      map.add(this.add.tileSprite(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, roadKey(step)).setOrigin(0));
      const g = this.add.graphics();
      // Бордюр (с асфальта) и разметка (ступень 3).
      if (step >= 2) {
        g.fillStyle(0x9b958c, 1);
        g.fillRect(r.x0, r.y0 - 4, r.x1 - r.x0, 4);
        g.fillRect(r.x0, r.y1, r.x1 - r.x0, 4);
      }
      if (step >= 3) {
        g.fillStyle(0xf2efe6, 0.9);
        const cy = (r.y0 + r.y1) / 2;
        for (let x = r.x0 + 14; x < r.x1 - 30; x += 64) g.fillRect(x, cy - 3, 34, 6);
      }
      map.add(g);
    });
    const pad = this.add.graphics();
    pad.fillStyle(0x3b3835, 1);
    pad.fillRect(CAR_PAD.x0, CAR_PAD.y0, CAR_PAD.x1 - CAR_PAD.x0, CAR_PAD.y1 - CAR_PAD.y0);
    pad.lineStyle(5, 0xe8d27a, 0.8);
    pad.strokeRect(CAR_PAD.x0 + 10, CAR_PAD.y0 + 6, CAR_PAD.x1 - CAR_PAD.x0 - 20, CAR_PAD.y1 - CAR_PAD.y0 - 12);
    map.add([pad, frame]);
  }

  /** Бирка под постройкой: цена (следующая к восстановлению), замок (руины не по очереди) или ступени. */
  private badge(id: string, i: number) {
    const v = workshopNow();
    const r = badgeRect(SPOTS[i]);
    const cx = (r.x0 + r.x1) / 2;
    const cy = (r.y0 + r.y1) / 2;
    const c = this.add.container(cx, cy);
    const g = this.add.graphics();
    const step = buildingStep(v.w, id);
    const next = nextStep(v.w, id);
    const isNext = step === 0 && nextToRestore(v.w, this.district)?.id === id;
    const can = !!next && v.bolts >= next.bolts && (step > 0 || isNext);
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-BADGE_W / 2 + 3, -BADGE_H / 2 + 5, BADGE_W, BADGE_H, BADGE_H / 2);
    g.fillStyle(can ? C.primary : 0x2a1c12, 0.95);
    g.fillRoundedRect(-BADGE_W / 2, -BADGE_H / 2, BADGE_W, BADGE_H, BADGE_H / 2);
    g.lineStyle(3, can ? C.primaryDark : C.brassDark, 1);
    g.strokeRoundedRect(-BADGE_W / 2, -BADGE_H / 2, BADGE_W, BADGE_H, BADGE_H / 2);
    c.add(g);
    if (step === 0 && !isNext) {
      const lock = this.add.graphics();
      drawIcon(lock, 'lock', 30, 0xcfb58a);
      c.add(lock);
    } else if (step === 0) {
      const label = next!.bolts ? `${next!.bolts} {bolt}` : t('ws_free');
      c.add(richText(this, 0, 0, label, 30, can ? '#3a1d05' : C.text, true, BADGE_W - 20));
    } else {
      const pips = this.add.graphics();
      for (let k = 0; k < 3; k++) {
        pips.fillStyle(k < step ? 0xffc23d : 0x5a4636, 1);
        pips.fillCircle((k - 1) * 34, 0, 11);
      }
      if (can) {
        pips.setX(-18);
        const up = this.add.graphics();
        up.fillStyle(0x3a1d05, 1);
        up.fillTriangle(54, 9, 70, 9, 62, -9);
        c.add(up);
      }
      c.add(pips);
    }
    const zone = this.add.zone(0, 0, BADGE_W, BADGE_H + 10).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => this.openBuilding(id));
    c.add(zone);
    if (can && step === 0) this.tweens.add({ targets: c, scale: 1.08, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    return c;
  }

  private openBuilding(id: string) {
    if (this.modal) return;
    sfx.tap();
    showBuilding(this, id);
  }

  private switchDistrict(d: DistrictId | undefined) {
    if (!d || this.modal) return;
    sfx.tap();
    this.scene.restart({ district: d });
  }

  // -------------------------------------------------------------------------
  // Анимация новой ступени

  playStep(id: string, from: number, to: number) {
    const img = this.arts.get(id);
    const i = districtBuildings(this.district).findIndex((b) => b.id === id);
    if (!img || i < 0) return this.afterStep(from);
    // Рука первого восстановления больше не нужна — сразу убираем, чтобы не мешала анимации.
    this.hand?.destroy();
    this.hand = undefined;
    const sp = SPOTS[i];
    const s = sp.scale / ART_RES;
    const next = this.add.image(sp.x, sp.base, buildingKey(id, to)).setOrigin(0.5, 1).setScale(s).setAlpha(0);
    this.map.addAt(next, this.map.getIndex(img) + 1);
    sfx.merge(to === 3 ? 3 : 2);
    // Пыль из-под постройки.
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const puff = this.add.circle(sp.x + Math.cos(a) * 40, sp.base - 20 + Math.sin(a) * 10, 18 + (k % 3) * 6, from === 0 ? 0x8a7a68 : 0xfff1c4, 0.75);
      this.map.add(puff);
      this.tweens.add({ targets: puff, x: sp.x + Math.cos(a) * 140 * sp.scale, y: sp.base - 30 - Math.abs(Math.sin(a)) * 80, scale: 1.8, alpha: 0, duration: 650, ease: 'Quad.out', onComplete: () => puff.destroy() });
    }
    this.tweens.add({ targets: img, x: { from: sp.x - 6, to: sp.x + 6 }, duration: 50, yoyo: true, repeat: 3 });
    this.tweens.add({ targets: img, alpha: 0, delay: 250, duration: 250 });
    this.tweens.add({
      targets: next,
      alpha: 1,
      scale: { from: s * 1.15, to: s },
      delay: 250,
      duration: 420,
      ease: 'Back.out',
      onComplete: () => {
        img.destroy();
        this.arts.set(id, next);
      },
    });
    // Искры-звёздочки и надпись ступени.
    for (let k = 0; k < 8; k++) {
      const st = this.add.graphics();
      drawStar(st, 0, 0, 14, C.star);
      st.setPosition(sp.x + (k - 3.5) * 22, sp.base - ART_H * sp.scale * 0.5);
      this.map.add(st);
      this.tweens.add({ targets: st, y: st.y - 120 - (k % 3) * 30, x: st.x + (k - 3.5) * 18, alpha: 0, angle: 180, delay: 300, duration: 900, ease: 'Quad.out', onComplete: () => st.destroy() });
    }
    const label = text(this, sp.x, sp.base - ART_H * sp.scale - 10, `${tk(`ws_step_${to}`)}!`, 54, '#ffe08a').setShadow(0, 4, '#000', 8, true, true).setAlpha(0);
    this.map.add(label);
    this.tweens.add({ targets: label, alpha: 1, y: label.y - 40, delay: 350, duration: 400, ease: 'Back.out', hold: 700, yoyo: true, onComplete: () => label.destroy() });
    this.time.delayedCall(1500, () => this.afterStep(from));
  }

  private afterStep(from: number) {
    if (!this.scene.isActive()) return;
    const wasFirst = this.teachFirst;
    this.teachFirst = false;
    this.hand?.destroy();
    this.hand = undefined;
    this.refresh();
    if (wasFirst && from === 0) {
      markTip('ws_first');
      // После первого восстановления — где цель района и откуда болты.
      showTour(this, 'ws_tour', [
        { x: this.goalRect.x, y: this.goalRect.y, text: t('tour_workshop') },
        { x: W / 2 + 60, y: this.topY, text: t('tour_workshop_bolts') },
      ], 200);
    }
  }

  // -------------------------------------------------------------------------
  // Обучение: первое восстановление бесплатное, его показывает рука

  private startTeaching() {
    if (this.district !== 'garage' || tipSeen('ws_first') || buildingStep(workshopNow().w, FREE_FIRST) > 0) return;
    this.teachFirst = true;
    const i = districtBuildings('garage').findIndex((b) => b.id === FREE_FIRST);
    const sp = SPOTS[i];
    const x = this.mapX + sp.x * this.mapS;
    const y = this.mapY + (sp.base - (ART_H * sp.scale) / 2) * this.mapS;
    const c = this.add.container(0, 0).setDepth(40);
    const label = uiText(this, 0, 0, t('ws_first'), { w: 560, lines: 2, size: TYPE.body, color: '#3a1d05' });
    const bw = label.width + 70;
    const bh = label.height + 44;
    const bx = Phaser.Math.Clamp(x + 120, bw / 2 + 30, W - bw / 2 - 30);
    const by = y - (ART_H * sp.scale * this.mapS) / 2 - bh / 2 - 40;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(bx - bw / 2 + 6, by - bh / 2 + 8, bw, bh, 26);
    g.fillStyle(C.paper, 1);
    g.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 26);
    g.fillTriangle(x - 22, by + bh / 2 - 2, x + 22, by + bh / 2 - 2, x, by + bh / 2 + 26);
    label.setPosition(bx, by);
    const hand = this.add.image(x + 20, y + 10, 'hand').setOrigin(HAND_TIP.x, HAND_TIP.y).setScale(0.75);
    c.add([g, label, hand]);
    this.tweens.add({ targets: hand, scale: 0.64, duration: 160, yoyo: true, hold: 120, repeat: -1, repeatDelay: 500 });
    this.hand = c;
    // Под окном рука на карте не нужна.
    const sync = () => this.hand?.setVisible(!this.modal);
    this.events.on('update', sync);
    this.events.once('shutdown', () => this.events.off('update', sync));
  }
}
