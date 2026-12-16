// Вкладка «Мастерская» (этап 6, по образцу VillageScene Glowtrail): двор района, нарисованный в коде, —
// 10 построек на своих ступенях, дороги, украшения, машина мечты. Сверху — район со стрелками, репутация и
// ближайшая цель района; тап по постройке — окно с описанием и покупкой, новая ступень — анимация на карте.
// Первое восстановление бесплатное: рука ведёт к верстаку и к кнопке в окне.

import { ordersReadyCount, ordersUnlocked, repNow, takeNewTier } from '../orders';
import { showOrders, showRepTier } from '../ui/ordersPanel';
import { FACE_TEX, faceKey, myAvatar, raccoonKey } from '../ui/raccoon';
import { raccoonArt } from '../ui/artRaccoon';
import { stageWork } from '../ui/carFrames';

/** Сколько длится работа над этапом машины перед сменой кадра (10В.2). */
const WORK_MS = 1200;
import Phaser from 'phaser';
import { setMusicMood, sfx, worldMood } from '../audio';
import { buildingStep, carReady, carStage, decorPlaced, districtBuildings, districtOpen, nextStep, nextToRestore, roadNextPrice, roadStep } from '../core/workshop';
import { CAR_OF, CAR_STAGES, decorType, DISTRICT_AFTER, DISTRICTS, FREE_FIRST, type DistrictId } from '../core/workshopData';
import { t, tk } from '../i18n';
import { SaveService } from '../save/SaveService';
import { markTip, tipSeen } from '../tutorial';
import { richText } from '../ui/currency';
import { Button, drawIcon, drawStar, HAND_TIP, layoutRow, text } from '../ui/draw';
import { createMapTextures } from '../ui/mapScenery';
import { addComingSoon, addHeader, addTabBackground, addTabBar, type Tab } from '../ui/meta';
import { drawSteelFrame, drawSteelPill, steelWindows } from '../ui/steelPlate';
import type { Modal } from '../ui/Modal';
import { C, W } from '../ui/theme';
import { showTour } from '../ui/tour';
import { SPACE, TYPE } from '../ui/typo';
import { uiText } from '../ui/UIText';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { applyWorkshopArt, artRoadKey, artYardOn, workshopArtNames } from '../ui/artWorkshop';
import { ART, artKey, checkLoaded, queueArt } from '../ui/art';
import { ART_RES, buildingKey, createBuildingTextures, createCarTextures, createDecorTextures, createYardTextures, decorTexKey, dreamCarKey, hasArt, roadKey } from '../ui/workshopArt';
import { ART_H, ART_YARD, badgeRect, BADGE_H, BADGE_W, CODE_YARD, DECOR_H, MAP_W, mapScale, SIGN_H, SIGN_W, YARD_BOTTOM, YARD_K, YARD_SRC, YARD_TOP, type YardLayout } from '../ui/workshopLayout';
import { buildingName, carStageName, drawLampAt, showBuilding, showCar, showDecor, showReputation, showRoad, showTuningGift, type WorkshopHost } from '../ui/workshopPanels';
import { tuningGift, workshopNow } from '../workshopStore';
import { showTools } from '../ui/toolsPanel';
import { goTab } from './MenuScene';
import { SKINS } from '../core/skins';
import { showNewSkin } from '../ui/dailyPanel';
import { logEvent } from '../storage';

/** Районы, у которых уже нарисован двор (остальные — «скоро», даже если открыты). */
const DRAWN: readonly DistrictId[] = ['garage', 'scrapyard', 'factory'];
/** Земля и задняя стена двора по районам: «Гараж» — бетон и кирпич, «Свалка» — земля и гофролист. */
const YARD: Partial<Record<DistrictId, { ground: string; wall: string }>> = { scrapyard: { ground: 'ws_dirt', wall: 'ws_fence' }, factory: { ground: 'ws_factory_floor', wall: 'ws_factory_wall' } };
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
  private carImg?: Phaser.GameObjects.Image;
  private wallet?: { refresh: () => void };
  private hand?: Phaser.GameObjects.Container;
  private goalRect = { x: 0, y: 0 };
  /** Режим «Украсить»: видны слоты украшений и таблички дорог. */
  editMode = false;
  private decorImgs = new Map<number, Phaser.GameObjects.Image>();
  private bottom: Button[] = [];

  constructor() {
    super('Workshop');
  }

  /** Пришли из окна награды испытания — сразу выбор тюнинга. */
  private openGiftOnStart = false;

  /** Раскладка двора: «Гараж» картинкой (этап 10Б.5) — свой двор, иначе — двор в коде. */
  private get Y(): YardLayout {
    return this.district === 'garage' && artYardOn(this) ? ART_YARD : CODE_YARD;
  }

  /** Картинки мастерской догружаются при входе (двор, постройки «Гаража», машины мечты). */
  private artQueued: ReturnType<typeof queueArt> = [];

  preload() {
    this.artQueued = queueArt(this, workshopArtNames());
  }

  init(data: { district?: DistrictId; edit?: boolean; gift?: boolean }) {
    if (data?.district) this.district = data.district;
    this.editMode = !!data?.edit;
    this.openGiftOnStart = !!data?.gift;
  }

  create() {
    setMusicMood(worldMood(this.district));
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
    createDecorTextures(this);
    for (const d of DRAWN) createCarTextures(this, d, this.Y.car.w);
    checkLoaded(this, this.artQueued);
    applyWorkshopArt(this);
    this.bottom = [];
    const go = (k: Tab) => goTab(this, k);
    const h = addHeader(this, topY, go);
    this.wallet = h.wallet;
    this.header = this.add.container(0, 0).setDepth(22);
    this.map = this.add.container(0, 0).setDepth(5);
    this.drawHeader();
    const mapRect = this.drawMap();
    this.drawBottom();
    addTabBar(this, 'Workshop', rowY + 40, go);
    addTabBackground(this, topY, rowY, [mapRect]);
    if (this.openGiftOnStart && tuningGift().pending) {
      this.time.delayedCall(350, () => this.openGift());
    } else this.startTeaching();
    // Новая ступень репутации (например, после заказов клиентов) — окно, когда нет других окон.
    this.time.delayedCall(1200, () => this.scene.isActive() && this.checkTier());
  }

  // -------------------------------------------------------------------------
  // WorkshopHost

  refresh() {
    this.wallet?.refresh();
    this.drawHeader();
    this.drawMap();
    this.drawBottom();
    this.time.delayedCall(700, () => this.scene.isActive() && this.checkTier());
  }

  playDecor(slot: number) {
    const img = this.decorImgs.get(slot);
    if (!img) return;
    const k = img.scale;
    this.tweens.add({ targets: img, scale: { from: k * 0.3, to: k }, duration: 420, ease: 'Back.out' });
  }

  playRoad(i: number) {
    const r = this.Y.roads[i];
    const flash = this.add.rectangle(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, 0xfff1c4, 0.8).setOrigin(0);
    this.map.add(flash);
    this.tweens.add({ targets: flash, alpha: 0, duration: 600, ease: 'Quad.out', onComplete: () => flash.destroy() });
  }

  // -------------------------------------------------------------------------
  // Нижний ряд: «Украсить» / «Готово» и «Инструменты»

  private drawBottom() {
    for (const b of this.bottom) b.destroy();
    this.bottom = [];
    if (this.districtShown()) {
      const b = new Button(this, W / 2, this.rowY - 118, {
        w: 340,
        h: 110,
        icon: this.editMode ? 'check' : undefined,
        label: this.editMode ? t('decor_done') : t('decor_mode'),
        primary: this.editMode,
        fontSize: 40,
        onClick: () => this.toggleEdit(),
      }).setDepth(21);
      // Пока игрок не открывал «Украсить», а первое восстановление уже было, — кнопка зовёт.
      if (!this.editMode && !tipSeen('ws_decor') && tipSeen('ws_first')) b.pulse(true);
      this.bottom.push(b);
    }
    // «Инструменты» (прокачка бустеров) — не зависят от района; в режиме «Украсить» не мешают.
    if (!this.editMode) {
      const tools = new Button(this, W / 2, this.rowY - 118, { w: 340, h: 110, icon: 'wrench', label: t('tools_btn'), fontSize: 40, onClick: () => this.openTools() }).setDepth(21);
      // До первого открытия кнопка зовёт — после первого восстановления, как «Украсить».
      if (!tipSeen('ws_tools') && tipSeen('ws_first')) tools.pulse(true);
      this.bottom.push(tools);
      // «Заказы клиентов» (этап 9.4) — после обучения; число выполненных незабранных — на значке, до первого открытия зовёт.
      if (ordersUnlocked()) {
        const ready = ordersReadyCount();
        const ob = new Button(this, W / 2, this.rowY - 118, { w: 110, h: 110, icon: 'tag', primary: ready > 0, onClick: () => this.openOrders() }).setDepth(21);
        ob.setBadge(ready > 0 ? String(ready) : null);
        ob.pulse(ready > 0 || !tipSeen('orders'));
        this.bottom.push(ob);
      }
    }
    layoutRow(this.bottom, W / 2, 30);
  }

  private openOrders() {
    if (this.modal) return;
    sfx.tap();
    showOrders(this, () => this.drawBottom());
  }

  /** Репутация доросла до новой ступени (покупки, заказы) — окно один раз. */
  private checkTier() {
    if (this.modal) return;
    const tier = takeNewTier();
    if (tier !== null) showRepTier(this, tier, () => this.refresh());
  }

  private openTools() {
    if (this.modal) return;
    sfx.tap();
    if (!tipSeen('ws_tools')) {
      markTip('ws_tools');
      this.drawBottom();
    }
    showTools(this);
  }

  private toggleEdit() {
    if (this.modal) return;
    sfx.tap();
    this.editMode = !this.editMode;
    this.drawMap();
    this.drawBottom();
    if (this.editMode) this.teachDecor();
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
      // «Свалка» открылась, а игрок там ещё не был — стрелка к ней пульсирует.
      else if ((target === 'scrapyard' || target === 'factory') && !tipSeen(`ws_${target}`)) b.pulse(true);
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
    const rep = repNow();
    const w = 620;
    const h = 56;
    const x0 = W / 2 - w / 2;
    const g = this.add.graphics();
    if (steelWindows()) {
      // Рисованная графика (10Б): утопленная стальная шкала, заполнение — жёлтая сталь.
      drawSteelPill(g, x0, y - h / 2, w, h, 'inset');
      g.fillStyle(0xc99a10, 1);
      g.fillRoundedRect(x0 + 3, y - h / 2 + 3, Math.max(h - 6, ((w - 6) * rep.into) / rep.step), h - 6, 18);
      g.fillStyle(0xf2c11d, 1);
      g.fillRoundedRect(x0 + 3, y - h / 2 + 3, Math.max(h - 6, ((w - 6) * rep.into) / rep.step), h - 14, 18);
    } else {
      g.fillStyle(0x000000, 0.45);
      g.fillRoundedRect(x0, y - h / 2, w, h, h / 2);
      g.fillStyle(0xffb347, 0.85);
      g.fillRoundedRect(x0, y - h / 2, Math.max(h, (w * rep.into) / rep.step), h, h / 2);
      g.lineStyle(3, C.brassDark, 0.9);
      g.strokeRoundedRect(x0, y - h / 2, w, h, h / 2);
    }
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
    this.goalRect = { x: W / 2, y };
    // Сначала подарок испытания (если есть кому отдать тюнинг), потом готовый этап машины.
    const gift = tuningGift();
    if (gift.pending && gift.candidates.length) return this.goalPill(y, t('ws_goal_gift'), true, () => this.openGift());
    if (carReady(v.w, d)) return this.goalPill(y, t('ws_goal_car', { stage: carStageName(d, carStage(v.w, d)) }), true, () => this.openCar());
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
    this.goalPill(y, label, can, () => this.openBuilding(goalId));
  }

  /** Плашка цели: доступная — оранжевая и пульсирует, нет — тёмная. */
  private goalPill(y: number, label: string, can: boolean, onTap: () => void) {
    const c = this.add.container(W / 2, y);
    const rt = richText(this, 0, 0, label, TYPE.body - 4, can ? '#3a1d05' : C.textDim, true, W - 260);
    const w = Math.min(W - 120, rt.width + 90);
    const g = this.add.graphics();
    if (steelWindows()) drawSteelPill(g, -w / 2, -GOAL_H / 2, w, GOAL_H, can ? 'yellow' : 'dark');
    else if (can) {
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
    zone.on('pointerup', onTap);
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
    const s = mapScale(yBot - yTop, this.Y.h);
    return { yTop, yBot, s, x: W / 2 - (MAP_W * s) / 2, y: yTop + (yBot - yTop - this.Y.h * s) / 2 };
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
    const ext = Math.max(0, (a.yBot - a.yTop) / a.s - this.Y.h) / 2;
    this.drawYard(ext);
    const v = workshopNow();
    const list = districtBuildings(this.district);
    // Постройки — сзади вперёд (дальние раньше), бирки — поверх всего.
    // Постройки и украшения — по низу (дальние раньше), чтобы ближние их перекрывали.
    type Item = { base: number; add: () => void };
    const items: Item[] = list.map((b, i) => ({
      base: this.Y.spots[i].base,
      add: () => {
        const sp = this.Y.spots[i];
        const step = buildingStep(v.w, b.id);
        const img = this.add.image(sp.x, sp.base, buildingKey(b.id, step)).setOrigin(0.5, 1).setScale(sp.scale / ART_RES);
        img.setInteractive({ useHandCursor: true });
        img.on('pointerup', () => this.openBuilding(b.id));
        map.add(img);
        this.arts.set(b.id, img);
      },
    }));
    this.decorImgs.clear();
    this.Y.slots.forEach((p, slot) => {
      const variant = decorPlaced(v.w, this.district, slot);
      if (variant < 0) return;
      items.push({
        base: p.base,
        add: () => {
          const img = this.add.image(p.x, p.base, decorTexKey(decorType(slot), variant)).setOrigin(0.5, 1).setScale(1 / ART_RES);
          img.setInteractive({ useHandCursor: true });
          img.on('pointerup', () => this.editMode && this.openDecor(slot));
          map.add(img);
          this.decorImgs.set(slot, img);
        },
      });
    });
    items.push({ base: this.Y.car.base, add: () => this.drawCar() });
    items.sort((p, q) => p.base - q.base).forEach((it) => it.add());
    for (const [i, b] of list.entries()) map.add(this.badge(b.id, i));
    if (this.editMode) this.drawEditMarkers();
    return { x: a.x, y: a.y - ext * a.s, w: MAP_W * a.s, h: (this.Y.h + 2 * ext) * a.s };
  }

  /** Двор: бетон, задняя кирпичная стена, дороги, площадка машины. */
  private drawYard(ext: number) {
    const map = this.map;
    const v = workshopNow();
    const art = this.Y === ART_YARD;
    if (art) this.drawArtYard(ext);
    else {
      const yard = YARD[this.district] ?? { ground: 'ws_concrete', wall: 'ws_wall' };
      const ground = this.add.tileSprite(0, -ext, MAP_W, this.Y.h + 2 * ext, yard.ground).setOrigin(0);
      const wall = this.add.tileSprite(0, -ext, MAP_W, 150 + ext, yard.wall).setOrigin(0).setTilePosition(0, (128 - (ext % 128)) % 128);
      const edge = this.add.graphics();
      edge.fillStyle(0x000000, 0.35);
      edge.fillRect(0, 150, MAP_W, 10);
      map.add([ground, wall, edge]);
    }
    // Края карты мягко уходят в фон.
    const frame = this.add.graphics();
    if (steelWindows()) drawSteelFrame(frame, 0, -ext, MAP_W, this.Y.h + 2 * ext);
    else {
      frame.lineStyle(6, C.brassDark, 0.8);
      frame.strokeRoundedRect(0, -ext, MAP_W, this.Y.h + 2 * ext, 18);
    }
    this.Y.roads.forEach((r, i) => {
      const step = Math.min(3, v.w.roads[`${this.district}:${i}`] ?? 0);
      // На дворе-картинке грунтовая дорога уже нарисована землёй — покрытие появляется с первой ступени.
      if (art && step === 0) return;
      if (art) map.add(this.add.image(r.x0 - 8, r.y0 - 8, artRoadKey(this, step, r.x1 - r.x0, r.y1 - r.y0)).setOrigin(0));
      else map.add(this.add.tileSprite(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, roadKey(step)).setOrigin(0));
      const g = this.add.graphics();
      // Бордюр (с асфальта) и разметка (ступень 3).
      const rh = r.y1 - r.y0;
      if (step >= 2 && art) {
        g.lineStyle(4, 0x9b958c, 1);
        g.strokeRoundedRect(r.x0 - 2, r.y0 - 2, r.x1 - r.x0 + 4, rh + 4, rh / 2 + 2);
      } else if (step >= 2) {
        g.fillStyle(0x9b958c, 1);
        g.fillRect(r.x0, r.y0 - 4, r.x1 - r.x0, 4);
        g.fillRect(r.x0, r.y1, r.x1 - r.x0, 4);
      }
      if (step >= 3) {
        g.fillStyle(0xf2efe6, 0.9);
        const cy = (r.y0 + r.y1) / 2;
        const x0 = art ? r.x0 + rh / 2 : r.x0 + 14;
        for (let x = x0; x < r.x1 - (art ? rh / 2 + 34 : 30); x += 64) g.fillRect(x, cy - 3, 34, 6);
        for (const l of this.Y.lamps[i]) drawLampAt(g, l.x, l.y);
      }
      map.add(g);
    });
    if (art) {
      map.add(frame);
      return;
    }
    const pad = this.add.graphics();
    pad.fillStyle(0x3b3835, 1);
    pad.fillRect(this.Y.carPad.x0, this.Y.carPad.y0, this.Y.carPad.x1 - this.Y.carPad.x0, this.Y.carPad.y1 - this.Y.carPad.y0);
    pad.lineStyle(5, 0xe8d27a, 0.8);
    pad.strokeRect(this.Y.carPad.x0 + 10, this.Y.carPad.y0 + 6, this.Y.carPad.x1 - this.Y.carPad.x0 - 20, this.Y.carPad.y1 - this.Y.carPad.y0 - 12);
    map.add([pad, frame]);
  }

  /**
   * Двор «Гаража» картинкой: workshop/garage/yard на ширину карты; на высоком экране показывается больше картинки
   * сверху и снизу (сколько есть), дальше — фон экрана.
   */
  private drawArtYard(ext: number) {
    const top = Math.max(0, YARD_TOP - ext / YARD_K);
    const bot = Math.min(YARD_SRC.h, YARD_BOTTOM + ext / YARD_K);
    const img = this.add.image(0, -YARD_TOP * YARD_K, artKey(ART.yard)).setOrigin(0);
    img.setScale(MAP_W / img.width);
    const k = img.width / YARD_SRC.w;
    img.setCrop(0, top * k, img.width, (bot - top) * k);
    this.map.add(img);
  }

  /** Бирка под постройкой: цена (следующая к восстановлению), замок (руины не по очереди) или ступени. */
  private badge(id: string, i: number) {
    const v = workshopNow();
    const r = badgeRect(this.Y.spots[i]);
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
    if (can && step === 0) this.tweens.add({ targets: c, scale: 1.15, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    return c;
  }

  /** «Украсить»: кружки слотов (пустой — «+», занятый — кольцо) и таблички дорог со ступенью и ценой. */
  private drawEditMarkers() {
    const v = workshopNow();
    this.Y.slots.forEach((p, slot) => {
      const filled = decorPlaced(v.w, this.district, slot) >= 0;
      const c = this.add.container(p.x, p.base - DECOR_H / 2);
      const g = this.add.graphics();
      if (filled) {
        g.lineStyle(4, 0x9be37a, 0.9);
        g.strokeCircle(0, 0, 40);
      } else {
        g.fillStyle(0x000000, 0.45);
        g.fillCircle(0, 0, 30);
        g.lineStyle(4, 0xffd45a, 1);
        g.strokeCircle(0, 0, 30);
        g.fillStyle(0xffd45a, 1);
        g.fillRect(-12, -3, 24, 6);
        g.fillRect(-3, -12, 6, 24);
        this.tweens.add({ targets: c, scale: 1.1, duration: 600 + (slot % 4) * 90, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      }
      const zone = this.add.zone(0, 0, 80, 80).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => this.openDecor(slot));
      c.add([g, zone]);
      this.map.add(c);
    });
    this.Y.signs.forEach((p, i) => {
      const step = roadStep(v.w, this.district, i);
      const c = this.add.container(p.x, p.y);
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.4);
      g.fillRoundedRect(-SIGN_W / 2 + 3, -SIGN_H / 2 + 5, SIGN_W, SIGN_H, 12);
      g.fillStyle(step >= 3 ? 0x3d5a24 : 0x2f6fb0, 1);
      g.fillRoundedRect(-SIGN_W / 2, -SIGN_H / 2, SIGN_W, SIGN_H, 12);
      g.lineStyle(3, 0xf2efe6, 1);
      g.strokeRoundedRect(-SIGN_W / 2 + 5, -SIGN_H / 2 + 5, SIGN_W - 10, SIGN_H - 10, 9);
      c.add(g);
      if (step >= 3) {
        const ok = this.add.graphics();
        drawIcon(ok, 'check', 36, 0xffffff);
        c.add(ok);
      } else {
        for (let k = 0; k < 3; k++) {
          g.fillStyle(k < step ? 0xffd45a : 0x14324f, 1);
          g.fillCircle(-SIGN_W / 2 + 22 + k * 18, 0, 6);
        }
        const price = roadNextPrice(v.w, this.district, i) ?? 0;
        c.add(richText(this, 22, 0, `${price}{coin}`, 26, '#ffffff', true, SIGN_W - 70));
      }
      const zone = this.add.zone(0, 0, SIGN_W, SIGN_H + 10).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => this.openRoad(i));
      c.add(zone);
      this.map.add(c);
    });
  }

  private openDecor(slot: number) {
    if (this.modal) return;
    sfx.tap();
    showDecor(this, slot);
  }

  private openRoad(i: number) {
    if (this.modal) return;
    sfx.tap();
    showRoad(this, i);
  }

  /** Первый вход в «Украсить»: рука показывает слот и табличку дороги. */
  private teachDecor() {
    const toWorld = (x: number, y: number) => ({ x: this.mapX + x * this.mapS, y: this.mapY + y * this.mapS });
    const v = workshopNow();
    const free = this.Y.slots.findIndex((_, k) => decorPlaced(v.w, this.district, k) < 0 && this.Y.slots[k].base > 900);
    const slot = this.Y.slots[free >= 0 ? free : 0];
    const a = toWorld(slot.x, slot.base - DECOR_H / 2);
    const r = toWorld(this.Y.signs[1].x, this.Y.signs[1].y);
    showTour(this, 'ws_decor', [
      { x: a.x, y: a.y, text: t('ws_decor_slot') },
      { x: r.x, y: r.y, text: t('ws_decor_road') },
    ], 250);
  }

  /** Машина мечты на площадке; этап готов — бирка «Собрать!» пульсирует. */
  private drawCar() {
    const v = workshopNow();
    const d = this.district;
    const img = this.add.image(this.Y.car.x, this.Y.car.base, dreamCarKey(d, carStage(v.w, d))).setOrigin(0.5, 1);
    // Кадры картинками выше рисунка в коде (10В.2) — по ширине площадки, но не выше полутора её высот.
    img.setScale(Math.min(this.Y.car.w / img.width, (this.Y.car.h * 1.5) / img.height));
    img.setInteractive({ useHandCursor: true });
    img.on('pointerup', () => !this.editMode && this.openCar());
    this.map.add(img);
    this.carImg = img;
    if (!carReady(v.w, d)) return;
    // Справа от машины, на въезде: оранжевый круг с ключом (машину не закрывает) и сама машина подсвечена.
    const c = this.add.container(this.Y.carBadge.x, this.Y.carBadge.y);
    const g = this.add.graphics();
    g.fillStyle(C.primaryDark, 1);
    g.fillCircle(0, 4, this.Y.carBadge.r);
    g.fillStyle(C.primary, 1);
    g.fillCircle(0, 0, this.Y.carBadge.r);
    const icon = this.add.graphics();
    drawIcon(icon, 'wrench', 30, 0x3a1d05);
    const z = this.add.zone(0, 0, this.Y.carBadge.r * 2 + 16, this.Y.carBadge.r * 2 + 16).setInteractive({ useHandCursor: true });
    z.on('pointerup', () => this.openCar());
    c.add([g, icon, z]);
    this.map.add(c);
    img.setTint(0xfff1c4);
    this.tweens.add({ targets: c, scale: 1.15, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  private openCar() {
    if (this.modal) return;
    sfx.tap();
    showCar(this);
  }

  private openGift() {
    if (this.modal) return;
    sfx.tap();
    showTuningGift(this);
  }

  /**
   * Новый этап машины (10В.2): сначала 1,2 с работы на прежнем кадре (сварка — искры, покраска — облако краски,
   * остальное — пыль и ключ), потом плавная смена кадра, звёздочки, надпись этапа и енот радуется; последний этап —
   * машина уезжает за край двора и возвращается на площадку.
   */
  playCar(stage: number) {
    const img = this.carImg;
    if (!img) return;
    const d = this.district;
    const k = img.scale;
    const ch = img.displayHeight;
    const cy = this.Y.car.base - ch / 2;
    img.setTexture(dreamCarKey(d, stage - 1)).clearTint();
    this.carWork(stageWork(CAR_OF[d], stage - 1), img, WORK_MS);
    this.time.delayedCall(WORK_MS, () => {
      if (!this.scene.isActive()) return;
      sfx.merge(3);
      // Плавная смена кадра: новый кадр проявляется поверх прежнего (кадры выровнены — без сдвигов).
      const next = this.add.image(img.x, img.y, dreamCarKey(d, stage)).setOrigin(0.5, 1).setScale(k).setAlpha(0);
      this.map.addAt(next, this.map.getIndex(img) + 1);
      this.tweens.add({ targets: next, alpha: 1, duration: 500, ease: 'Sine.inOut', onComplete: () => (img.setTexture(dreamCarKey(d, stage)), next.destroy()) });
      for (let i = 0; i < 10; i++) {
        const st = this.add.graphics();
        drawStar(st, 0, 0, 14, C.star);
        st.setPosition(this.Y.car.x + (i - 4.5) * 28, cy);
        this.map.add(st);
        this.tweens.add({ targets: st, y: cy - 120 - (i % 3) * 30, x: st.x + (i - 4.5) * 16, alpha: 0, angle: 180, duration: 900, delay: 300, ease: 'Quad.out', onComplete: () => st.destroy() });
      }
      const label = text(this, this.Y.car.x, this.Y.car.base - this.Y.car.h - 10, `${carStageName(d, stage - 1)}!`, 54, '#ffe08a').setShadow(0, 4, '#000', 8, true, true).setAlpha(0);
      this.map.add(label);
      this.tweens.add({ targets: label, alpha: 1, y: label.y - 40, delay: 300, duration: 400, ease: 'Back.out', hold: 700, yoyo: true, onComplete: () => label.destroy() });
      this.cheer(img, ch);
      if (stage < CAR_STAGES.length) return;
      this.driveOut(img, cy);
    });
  }

  /** Енот радуется рядом с машиной (поза cheer; у аватаров не по умолчанию — енот в коде). */
  private cheer(car: Phaser.GameObjects.Image, ch: number) {
    const key = raccoonArt(this, 'cheer') ?? raccoonKey(myAvatar().id);
    const left = car.x - car.displayWidth / 2 > 160;
    const x = left ? car.x - car.displayWidth / 2 - 30 : car.x + car.displayWidth / 2 + 30;
    const r = this.add.image(x, car.y + 6, key).setOrigin(0.5, 1).setFlipX(!left);
    const s = Math.max(ch * 1.05, 170) / r.height;
    r.setScale(0);
    this.map.add(r);
    this.tweens.chain({
      targets: r,
      tweens: [
        { scale: s, duration: 320, ease: 'Back.out' },
        { y: r.y - 26, duration: 220, yoyo: true, repeat: 2, ease: 'Quad.out' },
        { alpha: 0, duration: 300, delay: 600 },
      ],
      onComplete: () => r.destroy(),
    });
  }

  /** Работа над этапом: машина подрагивает, сверху — искры сварки, облако краски или пыль с качающимся ключом. */
  private carWork(kind: 'weld' | 'paint' | 'dust', car: Phaser.GameObjects.Image, ms: number) {
    const x0 = car.x;
    const w = car.displayWidth;
    const h = car.displayHeight;
    const by = car.y;
    this.tweens.add({ targets: car, x: { from: x0 - 3, to: x0 + 3 }, duration: 70, yoyo: true, repeat: Math.floor(ms / 140) - 1, onComplete: () => car.setX(x0) });
    const rnd = Phaser.Math.FloatBetween;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.map.add(o), o);
    if (kind === 'weld') {
      // Сварка: точка у кузова вспыхивает белым, искры летят веером и падают.
      const px = x0 + rnd(-0.15, 0.15) * w;
      const py = by - h * 0.5;
      const flash = add(this.add.image(px, py, 'glow').setTint(0xbfe6ff).setBlendMode(Phaser.BlendModes.ADD).setScale(1.4));
      this.tweens.add({ targets: flash, alpha: { from: 1, to: 0.3 }, duration: 60, yoyo: true, repeat: Math.floor(ms / 120) - 1, onComplete: () => flash.destroy() });
      this.time.addEvent({
        delay: 40,
        repeat: Math.floor(ms / 40) - 1,
        callback: () => {
          const sp = add(this.add.rectangle(px, py, 10, 3, Phaser.Math.RND.pick([0xffe08a, 0xffb347, 0xffffff])));
          const a = rnd(-Math.PI * 0.95, -Math.PI * 0.05);
          const v = rnd(80, 190);
          sp.setRotation(a);
          this.tweens.add({ targets: sp, x: px + Math.cos(a) * v, y: py + Math.sin(a) * v + 90, alpha: 0, duration: rnd(320, 520), ease: 'Quad.in', onComplete: () => sp.destroy() });
        },
      });
      sfx.tap();
      return;
    }
    if (kind === 'paint') {
      // Покраска: облачка краски наплывают на кузов и тают.
      const color = 0xd9483b;
      this.time.addEvent({
        delay: 90,
        repeat: Math.floor(ms / 90) - 1,
        callback: () => {
          const c = add(this.add.circle(x0 + rnd(-0.45, 0.45) * w, by - rnd(0.2, 0.8) * h, rnd(18, 34), color, 0.55));
          this.tweens.add({ targets: c, scale: { from: 0.4, to: 2.2 }, alpha: 0, duration: 700, ease: 'Sine.out', onComplete: () => c.destroy() });
        },
      });
      return;
    }
    // Остальное: пыль из-под машины и гаечный ключ над ней качается.
    this.time.addEvent({
      delay: 110,
      repeat: Math.floor(ms / 110) - 1,
      callback: () => {
        const c = add(this.add.circle(x0 + rnd(-0.5, 0.5) * w, by - rnd(0, 0.15) * h, rnd(14, 26), 0xcdb89a, 0.5));
        this.tweens.add({ targets: c, y: c.y - rnd(20, 60), scale: 2, alpha: 0, duration: 650, ease: 'Sine.out', onComplete: () => c.destroy() });
      },
    });
    const wrench = this.add.graphics();
    drawIcon(wrench, 'wrench', 56, 0xe8edf2);
    wrench.setPosition(x0, by - h - 40);
    add(wrench);
    this.tweens.add({ targets: wrench, angle: { from: -35, to: 35 }, duration: 150, yoyo: true, repeat: Math.floor(ms / 300) - 1, ease: 'Sine.inOut', onComplete: () => wrench.destroy() });
  }

  /** Выезд: разгон вправо за край двора, надпись, потом машина въезжает обратно на площадку; затем — скин района. */
  private driveOut(img: Phaser.GameObjects.Image, cy: number) {
    this.time.delayedCall(900, () => sfx.win());
    this.tweens.chain({
      targets: img,
      tweens: [
        { x: MAP_W + this.Y.car.w, duration: 900, delay: 1200, ease: 'Quad.in' },
        { x: -this.Y.car.w, duration: 0 },
        { x: this.Y.car.x, duration: 1000, delay: 1300, ease: 'Quad.out' },
      ],
    });
    this.time.delayedCall(2000, () => {
      if (!this.scene.isActive()) return;
      const out = text(this, W / 2, this.mapY + cy * this.mapS - 80, t('car_out'), 52, '#ffd45a', true, { w: W - 120, lines: 2 }).setDepth(30).setShadow(0, 0, '#ff8a00', 16, true, true);
      this.tweens.add({ targets: out, alpha: { from: 0, to: 1 }, scale: { from: 0.6, to: 1 }, duration: 400, ease: 'Back.out', hold: 1300, yoyo: true, onComplete: () => out.destroy() });
    });
    // Награда района (этап 11.2): скин за собранную машину мечты — окно «надеть сейчас?».
    const reward = SKINS.find((x) => x.source === 'district' && x.district === this.district);
    if (reward)
      this.time.delayedCall(4600, () => {
        if (!this.scene.isActive() || this.modal) return;
        logEvent({ ev: 'skin_grant', item: reward.id, source: 'district' });
        showNewSkin(this, reward.id, () => this.scene.isActive() && this.scene.restart({ district: this.district }), t('skin_district_text', { district: tk(`world.${this.district}`) }));
      });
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
    const sp = this.Y.spots[i];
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
        ...this.carTourStep(),
      ], 200);
    } else this.teachCar();
  }

  /** Шаг знакомства с машиной мечты (один раз, когда её первый этап можно собрать). */
  private carTourStep() {
    if (tipSeen('ws_car') || !carReady(workshopNow().w, this.district)) return [];
    markTip('ws_car');
    return [{ x: this.mapX + this.Y.car.x * this.mapS, y: this.mapY + (this.Y.car.base - this.Y.car.h / 2) * this.mapS, text: t('ws_car_tip') }];
  }

  private teachCar() {
    if (!this.districtShown() || !tipSeen('ws_tour') || tipSeen('ws_car') || !carReady(workshopNow().w, this.district)) return;
    const p = { x: this.mapX + this.Y.car.x * this.mapS, y: this.mapY + (this.Y.car.base - this.Y.car.h / 2) * this.mapS };
    showTour(this, 'ws_car', [{ ...p, text: t('ws_car_tip') }], 300);
  }

  // -------------------------------------------------------------------------
  // Обучение: первое восстановление бесплатное, его показывает рука

  private startTeaching() {
    // Первый вход в «Свалку» (этап 8.3) и «Завод» (этап 10.3): цель района и машина мечты (пикап, болид).
    const d = this.district;
    if ((d === 'scrapyard' || d === 'factory') && this.districtShown() && !tipSeen(`ws_${d}`)) {
      const car = { x: this.mapX + this.Y.car.x * this.mapS, y: this.mapY + (this.Y.car.base - this.Y.car.h / 2) * this.mapS };
      return showTour(this, `ws_${d}`, [
        { x: this.goalRect.x, y: this.goalRect.y, text: t(`ws_${d}_goal`) },
        { ...car, text: t(`ws_${d}_car`) },
      ]);
    }
    if (this.district !== 'garage' || tipSeen('ws_first') || buildingStep(workshopNow().w, FREE_FIRST) > 0) return this.teachCar();
    this.teachFirst = true;
    const i = districtBuildings('garage').findIndex((b) => b.id === FREE_FIRST);
    const sp = this.Y.spots[i];
    const x = this.mapX + sp.x * this.mapS;
    const y = this.mapY + (sp.base - (ART_H * sp.scale) / 2) * this.mapS;
    const c = this.add.container(0, 0).setDepth(40);
    const label = uiText(this, 0, 0, t('ws_first'), { w: 560, lines: 2, size: TYPE.body, color: '#3a1d05' });
    const FACE = 96;
    const bw = label.width + 70 + FACE + 16;
    const bh = Math.max(label.height + 44, FACE + 20);
    const bx = Phaser.Math.Clamp(x + 120, bw / 2 + 30, W - bw / 2 - 30);
    const by = y - (ART_H * sp.scale * this.mapS) / 2 - bh / 2 - 40;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(bx - bw / 2 + 6, by - bh / 2 + 8, bw, bh, 26);
    g.fillStyle(C.paper, 1);
    g.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 26);
    g.fillTriangle(x - 22, by + bh / 2 - 2, x + 22, by + bh / 2 - 2, x, by + bh / 2 + 26);
    label.setPosition(bx + (FACE + 16) / 2, by);
    // Говорит енот-механик (этап 9.1).
    const face = this.add.image(bx - bw / 2 + 26 + FACE / 2, by + 4, faceKey(myAvatar().id)).setScale((FACE * 1.15) / FACE_TEX);
    const hand = this.add.image(x + 20, y + 10, 'hand').setOrigin(HAND_TIP.x, HAND_TIP.y).setScale(0.75);
    c.add([g, face, label, hand]);
    this.tweens.add({ targets: hand, scale: 0.64, duration: 160, yoyo: true, hold: 120, repeat: -1, repeatDelay: 500 });
    this.hand = c;
    // Под окном рука на карте не нужна.
    const sync = () => this.hand?.setVisible(!this.modal);
    this.events.on('update', sync);
    this.events.once('shutdown', () => this.events.off('update', sync));
  }
}
