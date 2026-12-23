// Вкладка «Мастерская» (этап 6, по образцу VillageScene Glowtrail): двор района, нарисованный в коде, —
// 10 построек на своих ступенях, дороги, украшения, машина мечты. Сверху — район со стрелками, репутация и
// ближайшая цель района; тап по постройке — окно с описанием и покупкой, новая ступень — анимация на карте.
// Первое восстановление бесплатное: рука ведёт к верстаку и к кнопке в окне.

import { ordersReadyCount, ordersUnlocked, repNow, takeRepUp } from '../orders';
import { showOrders, showRepUp } from '../ui/ordersPanel';
import { faceImage, myAvatar, raccoonKey } from '../ui/raccoon';
import { raccoonArt } from '../ui/artRaccoon';
import { stageWork } from '../ui/carFrames';

/** Сколько длится работа над этапом машины перед сменой кадра (10В.2). */
const WORK_MS = 1200;
import Phaser from 'phaser';
import { setMusicMood, sfx, worldMood } from '../audio';
import { buildingDef, buildingFlipped, buildingStep, carNextBlock, carReady, carStage, districtBuildings, districtOpen, nextStep, nextToRestore, roadNextPrice, roadSteps } from '../core/workshop';
import { CAR_OF, CAR_STAGES, DISTRICT_AFTER, DISTRICTS, FREE_FIRST, type DistrictId } from '../core/workshopData';
import { t, tk } from '../i18n';
import { SaveService } from '../save/SaveService';
import { markTip, tipSeen } from '../tutorial';
import { newDistrict, visitDistrict } from '../district';
import { richText } from '../ui/currency';
import { Button, drawIcon, drawStar, HAND_TIP, layoutRow, text } from '../ui/draw';
import { createMapTextures } from '../ui/mapScenery';
import { stepStars } from '../ui/stepStars';
import { addComingSoon, addHeader, addTabBackground, addTabBar, TAB_BAR_HALF, toast, type Tab } from '../ui/meta';
import { drawSteelPill, steelWindows } from '../ui/steelPlate';
import type { Modal } from '../ui/Modal';
import { C, W } from '../ui/theme';
import { showTour } from '../ui/tour';
import { TYPE } from '../ui/typo';
import { uiText } from '../ui/UIText';
import { currentView, edgeRows, popupArea, stretchLayout } from '../ui/viewport';
import { applyWorkshopArt, releaseWorkshopArt, showcaseKey, SHOWCASE_FADE, artYardOn, workshopArtNames, yardArt } from '../ui/artWorkshop';
import { artInFlight, artKey, checkLoaded, hasArt as artReady, loadArt, queueArt, releaseTrackArt } from '../ui/art';
import {
  ART_RES,
  buildingKey,
  createBuildingTextures,
  createCarTextures,
  createYardTextures,
  dreamCarKey,
  hasArt,
  roadKey,
} from '../ui/workshopArt';
import { ART_H, artYardOf, badgeRect, BADGE_H, BADGE_W, CODE_YARD, MAP_W, PATH_W, placeRect, roadPart, signRect, type YardLayout } from '../ui/workshopLayout';
import { yardRoadKey } from '../ui/yardRoad';
import { decorAt, decorFlipped, decorInStock, decorItem, decorPrice, freePlaces } from '../core/decor';
import { decorOnPlace } from '../ui/decorArt';
import { decorName, showDecorCatalog, showDecorMenu } from '../ui/decorPanels';
import { buildingName, carStageName, drawLampAt, showBuilding, showStepDone, showCar, showReputation, showRoad, showTuningGift, type WorkshopHost } from '../ui/workshopPanels';
import { premiumDecor, relocateDecor, setDecor, tuningGift, turnBuilding, workshopNow } from '../workshopStore';
import { showTools } from '../ui/toolsPanel';
import { goTab } from './MenuScene';
import { SKINS } from '../core/skins';
import { showNewSkin } from '../ui/dailyPanel';
import { logEvent } from '../storage';
import { bubble as bubbleArt, card, plate, progressBar, uiImage, uiOn } from '../ui/uiArt';

/** Районы, у которых уже нарисован двор (остальные — «скоро», даже если открыты). */
const DRAWN: readonly DistrictId[] = ['garage', 'scrapyard', 'factory'];
/** Земля и задняя стена двора по районам: «Гараж» — бетон и кирпич, «Свалка» — земля и гофролист. */
const YARD: Partial<Record<DistrictId, { ground: string; wall: string }>> = { scrapyard: { ground: 'ws_dirt', wall: 'ws_fence' }, factory: { ground: 'ws_factory_floor', wall: 'ws_factory_wall' } };
const GOAL_H = 96;
/** Переключатель районов: высота кнопки и зазор между ними. */
const CHIP_H = 96;
const CHIP_GAP = 12;
/** Полоса репутации с званием — во всю ширину под переключателем. */
const REP_H = 52;

/** Радиус кружка слота в режиме «Украсить» (единицы экрана). */
const MARK_R = 36;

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
  /** Прокрутка двора (10В.3): пределы, перетаскивание и было ли движение (тогда тап не открывает окно). */
  private scrollMin = 0;
  private scrollMax = 0;
  private scrolled = false;
  private dragMoved = false;
  private dragFrom: { y: number; map: number } | null = null;
  private arts = new Map<string, Phaser.GameObjects.Image>();
  private carImg?: Phaser.GameObjects.Image;
  private wallet?: { refresh: () => void };
  private hand?: Phaser.GameObjects.Container;
  private goalRect = { x: 0, y: 0 };
  /** Режим «Украсить»: тап по украшению — меню, видна табличка дороги, внизу — «Каталог». */
  editMode = false;
  /** Выбираем место украшению: подсвечены свободные подходящие места; from — откуда переставляем. */
  private placing: { id: string; from?: number } | null = null;
  private placeOnStart: string | null = null;
  private decorImgs = new Map<number, Phaser.GameObjects.Container>();
  private hint?: Phaser.GameObjects.Container;
  /** Репутация, которую показывает шапка, пока «+1» летит к звезде (потом — настоящая). */
  private repHold?: ReturnType<typeof repNow>;
  private repStar = { x: 0, y: 0 };
  private bottom: Button[] = [];
  /** Отметки режима «Украсить» (места украшений и табличка дороги) с центром в единицах карты и радиусом на экране. */
  private marks: { obj: Phaser.GameObjects.Container; y: number; r: number }[] = [];
  /** Бирки построек: под шапкой или нижним рядом кнопок прячутся (не торчат из-под них наполовину). */
  private tags: { obj: Phaser.GameObjects.Container; y: number; r: number }[] = [];

  constructor() {
    super('Workshop');
  }

  /** Пришли из окна награды испытания — сразу выбор тюнинга. */
  private openGiftOnStart = false;

  /** Раскладка двора: «Гараж» картинкой (этап 10Б.5) — свой двор, иначе — двор в коде. */
  private get Y(): YardLayout {
    // Двор картинкой (10В.3; «Свалка» и «Завод» — 10В.0): есть картинка двора, все постройки и площадки pads.json.
    const art = artYardOf(this.district);
    return art && artYardOn(this, this.district) ? art : CODE_YARD;
  }

  /** Картинки мастерской догружаются при входе (двор, постройки «Гаража», машины мечты). */
  private artQueued: ReturnType<typeof queueArt> = [];

  preload() {
    // Трасса и мастерская в памяти не вместе (сборка 64): картинки трассы освобождаем, она догрузит их при возврате.
    releaseTrackArt(this);
    this.artQueued = queueArt(this, this.artNames());
  }

  /** Картинки района: закрытый район показывает только вывеску «скоро» — его двор и постройки не нужны. */
  private artNames(): string[] {
    return this.districtShown() ? workshopArtNames(this.district) : [];
  }

  init(data: { district?: DistrictId; edit?: boolean; gift?: boolean; place?: string }) {
    if (data?.district) this.district = data.district;
    // Из магазина «Поставить сейчас»: сразу выбор места (закрытый район — «Гараж»).
    this.placeOnStart = data?.place ?? null;
    if (this.placeOnStart && !this.districtShown()) this.district = 'garage';
    this.placing = null;
    this.editMode = !!data?.edit || !!this.placeOnStart;
    this.openGiftOnStart = !!data?.gift;
    // Каждый вход и смена района — снова с машины мечты: прокрутка прошлого захода не переносится.
    this.scrolled = false;
  }

  create() {
    setMusicMood(worldMood(this.district));
    const b = stretchLayout(this);
    const { topY, rowY } = edgeRows(b);
    this.topY = topY;
    this.rowY = rowY;
    this.modal = undefined;
    this.hand = undefined;
    this.repHold = undefined;
    if (this.districtShown()) visitDistrict(this.district);
    this.cameras.main.fadeIn(200, 34, 21, 13);
    createYardTextures(this);
    createMapTextures(this);
    // Только открытый район (сборка 64): постройки и машины всех трёх районов — ~150 холстов и ~110 МБ, на iPhone
    // WebView с ними и трассой выгружался. Уходим со сцены — холсты и картинки мастерской удаляются.
    createBuildingTextures(this, districtBuildings(this.district).map((x) => x.id).filter(hasArt));
    createCarTextures(this, this.district, this.Y.car.w);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => releaseWorkshopArt(this));
    checkLoaded(this, this.artQueued);
    applyWorkshopArt(this);
    // Часть картинок ещё догружает другая сцена (седан витрины на трассе) — когда придут, двор перерисуется.
    // Не дождались (та сцена не успела начать файл) — догружаем сами.
    artInFlight(this.artNames())?.then(() => (this.scene.isActive() ? loadArt(this, this.artNames()) : undefined)).then(() => {
      if (!this.scene.isActive()) return;
      applyWorkshopArt(this);
      createCarTextures(this, this.district, this.Y.car.w);
      if (!this.modal) this.refresh();
    });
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
    // Двор района закрывает весь экран (10В.3) — фон гаража нужен только под вывеской закрытого района.
    if (!this.districtShown()) addTabBackground(this, topY, rowY, [mapRect]);
    else this.addShades();
    this.enableScroll();
    if (this.openGiftOnStart && tuningGift().pending) {
      this.time.delayedCall(350, () => this.openGift());
    } else if (this.placeOnStart) this.startPlacing(this.placeOnStart);
    else this.startTeaching();
    // Новая ступень репутации (например, после заказов клиентов) — окно, когда нет других окон.
    this.time.delayedCall(1200, () => this.scene.isActive() && this.checkTier());
  }

  /** Мягкое затемнение двора под шапкой и над нижним рядом кнопок — надписи читаются поверх картинки. */
  private addShades() {
    const { x, y, w } = currentView(this);
    const v = { x, y, width: w };
    const g = this.add.graphics().setDepth(15);
    // Подложка шапки (после аудита сборки 65): плотная тёмная до низа цели района, дальше мягко тает.
    const end = this.rows.bottom + 14;
    g.fillStyle(0x120a05, 0.78);
    g.fillRect(v.x, v.y, v.width, end - v.y);
    g.fillGradientStyle(0x120a05, 0x120a05, 0x120a05, 0x120a05, 0.78, 0.78, 0, 0);
    g.fillRect(v.x, end, v.width, 70);
    const b0 = this.rowY - 260;
    const b1 = this.rowY + 40 - TAB_BAR_HALF;
    g.fillGradientStyle(0x120a05, 0x120a05, 0x120a05, 0x120a05, 0, 0, 0.6, 0.6);
    g.fillRect(v.x, b0, v.width, b1 - b0);
  }

  /** Прокрутка двора пальцем и колесом (двор выше экрана); сдвиг больше 12 единиц — не тап. */
  private enableScroll() {
    const set = (y: number) => this.scrollTo(y);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragMoved = false;
      this.dragFrom = this.modal || this.scrollMin >= this.scrollMax ? null : { y: p.worldY, map: this.mapY };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.dragFrom;
      if (!d || !p.isDown) return;
      if (Math.abs(p.worldY - d.y) > 12) this.dragMoved = true;
      if (this.dragMoved) set(d.map + p.worldY - d.y);
    });
    this.input.on('pointerup', () => {
      this.dragFrom = null;
      // Тап после перетаскивания уже отменён (dragMoved); следующий тап — снова тап.
      this.time.delayedCall(0, () => (this.dragMoved = false));
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => !this.modal && set(this.mapY - dy));
  }

  private scrollTo(y: number) {
    this.mapY = Phaser.Math.Clamp(y, this.scrollMin, this.scrollMax);
    this.map.setY(this.mapY);
    this.scrolled = true;
    this.updateMarks();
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
    this.tweens.add({ targets: img, scale: { from: 0.3, to: 1 }, duration: 420, ease: 'Back.out' });
  }

  playRoad(i: number) {
    const p = this.Y.road;
    if (p) {
      // Дорога картинкой: вспышка по уложенному участку.
      const flash = this.add.graphics();
      flash.lineStyle(PATH_W + 10, 0xfff1c4, 0.8);
      flash.strokePoints(roadPart(p, i).map(([x, y]) => new Phaser.Math.Vector2(x, y)));
      this.map.add(flash);
      this.tweens.add({ targets: flash, alpha: 0, duration: 700, ease: 'Quad.out', onComplete: () => flash.destroy() });
      return;
    }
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
    this.drawPlaceHint();
    const add = (o: { label: string; icon?: 'check' | 'close'; primary?: boolean; onClick: () => void }) => {
      const b = new Button(this, W / 2, this.rowY - 118, { w: 340, h: 110, fontSize: 40, ...o }).setDepth(21);
      this.bottom.push(b);
      return b;
    };
    if (this.placing) add({ label: t('cancel'), icon: 'close', onClick: () => this.stopPlacing() });
    else if (this.editMode) {
      add({ label: t('decor_catalog'), primary: true, onClick: () => this.openCatalog() });
      add({ label: t('decor_done'), icon: 'check', onClick: () => this.toggleEdit() });
    } else if (this.districtShown()) {
      const b = add({ label: t('decor_mode'), onClick: () => this.toggleEdit() });
      // Пока игрок не открывал «Украсить», а первое восстановление уже было, — кнопка зовёт.
      if (!tipSeen('ws_decor2') && tipSeen('ws_first')) b.pulse(true);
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
    if (this.modal || this.repHold || this.placing) return;
    const up = takeRepUp();
    if (up) showRepUp(this, up, () => this.refresh());
  }

  /**
   * Репутация на виду (1.1.0): над постройкой или украшением — «+1 к репутации», звезда летит к звезде в шапке, и
   * только тогда полоса прибавляет. n — сколько очков прибавилось; звать до refresh
   * (шапка пока показывает прежнее).
   */
  private flyRep(x: number, y: number, n: number) {
    if (n <= 0) return;
    this.repHold = repNow(n);
    const area = popupArea(this);
    const c = this.add.container(Phaser.Math.Clamp(x, 230, W - 230), Phaser.Math.Clamp(y, area.top + 50, this.rowY - 260)).setDepth(40);
    const star = this.add.graphics();
    drawStar(star, 0, 0, 34, C.star);
    const label = text(this, 0, 0, t('rep_plus', { n }), 44, '#ffe08a').setStroke('#2a1405', 10);
    const half = (label.width + 80) / 2;
    star.setX(-half + 34);
    label.setX(-half + 80 + label.width / 2);
    c.add([label, star]).setScale(0.4);
    this.tweens.add({ targets: c, scale: 1, y: c.y - 30, duration: 320, ease: 'Back.out' });
    this.tweens.add({ targets: label, alpha: 0, delay: 1000, duration: 220 });
    this.tweens.add({
      targets: star,
      x: this.repStar.x - c.x,
      y: this.repStar.y - (c.y - 30),
      angle: 360,
      delay: 900,
      duration: 620,
      ease: 'Cubic.in',
      onComplete: () => {
        c.destroy();
        if (!this.scene.isActive()) return;
        this.repHold = undefined;
        this.drawHeader();
        sfx.repPoint();
        const ring = this.add.circle(this.repStar.x, this.repStar.y, 40).setStrokeStyle(8, C.star, 1).setDepth(40);
        this.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 450, ease: 'Quad.out', onComplete: () => ring.destroy() });
        this.time.delayedCall(450, () => this.scene.isActive() && this.checkTier());
      },
    });
  }

  goBuilding(id: string) {
    const i = districtBuildings(this.district).findIndex((b) => b.id === id);
    if (i < 0) return;
    const sp = this.Y.spots[i];
    const mid = (this.rows.bottom + this.marksBottom()) / 2 - (sp.base - (ART_H * sp.scale) / 2) * this.mapS;
    const at = { y: this.mapY };
    this.tweens.add({ targets: at, y: mid, duration: 320, ease: 'Sine.inOut', onUpdate: () => this.scrollTo(at.y), onComplete: () => this.openBuilding(id) });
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
    if (!this.editMode) return;
    // «Украсить» — сразу каталог; в самый первый раз сначала облачка енота.
    if (tipSeen('ws_decor2')) this.openCatalog();
    else this.teachDecor();
  }

  private openCatalog() {
    if (this.modal || this.placing) return;
    showDecorCatalog(this);
  }

  // -------------------------------------------------------------------------
  // Расстановка украшений: выбрали в каталоге — подсвечены свободные места

  startPlacing(id: string, from?: number) {
    const free = freePlaces(workshopNow().w.decor, this.district, id);
    this.editMode = true;
    this.placing = free.length ? { id, from } : null;
    this.drawMap();
    this.drawBottom();
    if (!free.length) return void toast(this, t('decor_no_place'));
    // Ни одного места не видно — двор прокручивается к ближайшему.
    if (this.marks.some((m) => m.obj.visible)) return;
    const mid = (this.rows.bottom + this.marksBottom()) / 2;
    const to = this.marks.map((m) => mid - m.y * this.mapS).sort((a, b) => Math.abs(a - this.mapY) - Math.abs(b - this.mapY))[0];
    const at = { y: this.mapY };
    this.tweens.add({ targets: at, y: to, duration: 350, ease: 'Sine.inOut', onUpdate: () => this.scrollTo(at.y) });
  }

  private stopPlacing() {
    if (!this.placing) return;
    sfx.tap();
    this.placing = null;
    this.drawMap();
    this.drawBottom();
  }

  private placeAt(slot: number) {
    const p = this.placing;
    if (!p || this.dragMoved || this.modal) return;
    this.placing = null;
    const before = repNow().points;
    const ok = p.from !== undefined ? relocateDecor(this.district, p.from, slot) : typeof setDecor(this.district, slot, p.id) !== 'string';
    if (ok) sfx.place(2);
    else sfx.invalid();
    const pr = placeRect(this.Y.places[slot], this.Y.decorK);
    this.flyRep(this.mapX + this.Y.places[slot].x * this.mapS, this.mapY + pr.y0 * this.mapS, repNow().points - before);
    this.refresh();
    if (ok) this.playDecor(slot);
  }

  /** Плашка над кнопками: что ставим и сколько это стоит (платим, когда украшение встало). */
  private drawPlaceHint() {
    this.hint?.destroy();
    this.hint = undefined;
    const p = this.placing;
    if (!p) return;
    const d = workshopNow().w.decor;
    const price = p.from === undefined && !decorInStock(d, p.id, premiumDecor()) ? decorPrice(decorItem(p.id)!) : null;
    const name = decorName(p.id);
    const label = price ? t('decor_place_buy', { name, price: `${price.amount} {${price.currency === 'coins' ? 'coin' : 'bolt'}}` }) : t('decor_place_hint', { name });
    const c = this.add.container(W / 2, this.rowY - 232).setDepth(21);
    const rt = richText(this, 0, 0, label, TYPE.caption, '#ffffff', true, W - 200, 2);
    const w = rt.width + 90;
    const h = rt.height + 34;
    if (uiOn(this, 'pill')) c.add(plate(this, 'pill', 0, 0, w, Math.max(80, h)));
    else c.add(this.add.graphics().fillStyle(0x120a05, 0.85).fillRoundedRect(-w / 2, -h / 2, w, h, 30));
    c.add(rt);
    this.hint = c;
  }

  // -------------------------------------------------------------------------
  // Шапка: район со стрелками, репутация, цель района

  private get rows() {
    const y = this.topY;
    // Переключатель районов, под ним — репутация со званием одной строкой, ниже — цель района.
    return { chips: y + 130, rep: y + 208, goal: y + 288, bottom: y + 288 + GOAL_H / 2 };
  }

  private drawHeader() {
    const hd = this.header;
    this.tweens.killTweensOf(hd.list);
    hd.removeAll(true);
    const r = this.rows;
    const shown = this.districtShown();
    // Шапка мастерской — до низа цели района: тосты и облачка — ниже (popupArea).
    this.data.set('headerBottom', shown ? r.bottom : r.chips + CHIP_H / 2);
    this.drawChips(r.chips);
    if (!shown) return;
    this.drawRep(r.rep);
    this.drawGoal(r.goal);
  }

  /**
   * Переключатель районов «Гараж · Свалка · Завод» (1.1.0, вместо названия со стрелками): открытый сейчас — золотая
   * подпись; новый, где игрок ещё не был, — жёлтая кнопка «Свалка →», пульсирует; закрытый — замок и «после уровня N».
   */
  private drawChips(y: number) {
    const w = (W - 2 * 30 - CHIP_GAP * (DISTRICTS.length - 1)) / DISTRICTS.length;
    const fresh = newDistrict();
    DISTRICTS.forEach((d, i) => {
      const c = this.add.container(30 + w / 2 + i * (w + CHIP_GAP), y).setName(`district:${d}`);
      const open = districtOpen(d, SaveService.load().progress);
      const on = d === this.district;
      const hot = d === fresh;
      const g = this.add.graphics();
      const art = hot ? 'buttonYellow' : 'buttonSteel';
      if (uiOn(this, art)) c.add(plate(this, art, 0, 3, w, CHIP_H * 1.06).setAlpha(open || on ? 1 : 0.8));
      else if (steelWindows()) drawSteelPill(g, -w / 2, -CHIP_H / 2, w, CHIP_H, hot ? 'yellow' : 'dark');
      else {
        g.fillStyle(hot ? C.primary : 0x2a1c12, 0.95).fillRoundedRect(-w / 2, -CHIP_H / 2, w, CHIP_H, 26);
        g.lineStyle(3, C.brass, 0.5).strokeRoundedRect(-w / 2, -CHIP_H / 2, w, CHIP_H, 26);
      }
      if (on) g.lineStyle(5, 0xffc23d, 1).strokeRoundedRect(-w / 2 + 4, -CHIP_H / 2 + 4, w - 8, CHIP_H - 8, 22);
      c.add(g);
      const name = tk(`world.${d}`);
      if (open || on) {
        const color = hot ? '#3a1d05' : on ? '#ffd84a' : '#f2f4f5';
        c.add(text(this, 0, hot ? -4 : 0, hot ? `${name} →` : name, 42, color, true, { w: w - 44, lines: 1 }));
      } else {
        const label = text(this, 20, -19, name, 36, '#c9d0d6', true, { w: w - 90, lines: 1 });
        const lock = this.add.graphics().setPosition(20 - (label.width * label.scaleX) / 2 - 26, -19);
        drawIcon(lock, 'lock', 32, 0xc9d0d6);
        c.add([label, lock, text(this, 0, 21, t('ws_after_level', { n: DISTRICT_AFTER[d] }), 34, '#c9d0d6', false, { w: w - 26, lines: 1 })]);
      }
      if (!on) {
        const zone = this.add.zone(0, 0, w, CHIP_H + 10).setInteractive({ useHandCursor: true });
        zone.on('pointerup', () => this.switchDistrict(d));
        c.add(zone);
      }
      this.header.add(c);
      if (hot) this.tweens.add({ targets: c, scale: 1.05, duration: 560, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    });
  }

  /** Репутация: звезда с уровнем, на полосе — звание и сколько очков до следующего уровня (тап — окно репутации). */
  private drawRep(y: number) {
    const rep = this.repHold ?? repNow();
    const sx = 30 + 40;
    const x0 = sx + 40 + 10;
    const w = W - 30 - x0;
    const h = REP_H;
    this.repStar = { x: sx, y };
    const g = this.add.graphics();
    if (uiOn(this, 'progressFrame')) {
      // Картинками (10В.5) — рамка progress_frame и заполнение progress_fill.
      const bar = progressBar(this, x0 + w / 2, y, w, h + 14);
      bar.set(rep.into / rep.step);
      this.header.add(bar);
    } else if (steelWindows()) {
      // Рисованная графика (10Б): утопленная стальная шкала, заполнение — жёлтая сталь.
      drawSteelPill(g, x0, y - h / 2, w, h, 'inset');
      g.fillStyle(0xc99a10, 1);
      g.fillRoundedRect(x0 + 3, y - h / 2 + 3, Math.max(h - 6, ((w - 6) * rep.into) / rep.step), h - 6, 18);
    } else {
      g.fillStyle(0x000000, 0.45);
      g.fillRoundedRect(x0, y - h / 2, w, h, h / 2);
      g.fillStyle(0xffb347, 0.85);
      g.fillRoundedRect(x0, y - h / 2, Math.max(h, (w * rep.into) / rep.step), h, h / 2);
      g.lineStyle(3, C.brassDark, 0.9);
      g.strokeRoundedRect(x0, y - h / 2, w, h, h / 2);
    }
    // Уровень репутации — числом на звезде.
    const star = this.add.graphics();
    drawStar(star, sx, y, 40, C.star);
    const label = text(this, sx, y + 3, String(rep.level), TYPE.caption, '#3a1d05', true);
    const val = richText(this, 0, y, `${rep.into}/${rep.step} {bolt}`, TYPE.caption, '#ffffff', true, 260);
    val.setX(x0 + w - 40 - val.width / 2);
    const tier = text(this, x0 + 40, y, tk(`rep_tier_${rep.tier}`), TYPE.caption, '#fff4dc', true, { w: w - val.width - 120, lines: 1 }).setOrigin(0, 0.5);
    tier.setStroke('#1a0e06', 8);
    const zone = this.add.zone((sx - 40 + x0 + w) / 2, y, x0 + w - sx + 40, h + 18).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => !this.modal && showReputation(this));
    this.header.add([g, star, label, tier, val, zone]);
  }

  /** Ближайшая цель района: восстановить следующую постройку, иначе — самая дешёвая следующая ступень. */
  private drawGoal(y: number) {
    const v = workshopNow();
    const d = this.district;
    this.goalRect = { x: W / 2, y };
    // Открылся район, где игрок ещё не был, — сначала туда (1.1.0): иначе о нём можно не узнать.
    const fresh = newDistrict();
    if (fresh) return this.goalPill(y, t('ws_goal_new', { name: tk(`world.${fresh}`) }), true, () => this.switchDistrict(fresh));
    // Сначала подарок испытания (если есть кому отдать тюнинг), потом готовый этап машины.
    const gift = tuningGift();
    if (gift.pending && gift.candidates.length) return this.goalPill(y, t('ws_goal_gift'), true, () => this.openGift());
    if (carReady(v.w, d)) return this.goalPill(y, t('ws_goal_car', { stage: carStageName(d, carStage(v.w, d)) }), true, () => this.openCar());
    // Этап машины ждёт ★★★ постройки, и она уже восстановлена — цель: прокачать её.
    const tune = carNextBlock(v.w, d)?.building;
    if (tune && buildingStep(v.w, tune) > 0) {
      const n = nextStep(v.w, tune)!;
      const can = v.bolts >= n.bolts;
      const name = buildingName(tune);
      return this.goalPill(y, can ? t('ws_goal_tune', { name, n: n.bolts }) : t('ws_goal_more', { name, n: n.bolts - v.bolts }), can, () => this.openBuilding(tune));
    }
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
    const rt = richText(this, 0, 0, label, TYPE.body - 4, can ? '#3a1d05' : uiOn(this, 'buttonSteel') ? '#f2f4f5' : C.textDim, true, W - 260);
    const w = Math.min(W - 120, rt.width + 90);
    const g = this.add.graphics();
    // Картинками (10В.5) — доступная цель на жёлтой кнопке button_yellow, недоступная — на стальной button_steel.
    if (uiOn(this, can ? 'buttonYellow' : 'buttonSteel')) {
      c.add(plate(this, can ? 'buttonYellow' : 'buttonSteel', 0, 4, w, GOAL_H * 1.18));
      rt.setY(can ? -5 : -2);
    } else if (steelWindows()) drawSteelPill(g, -w / 2, -GOAL_H / 2, w, GOAL_H, can ? 'yellow' : 'dark');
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

  /**
   * Двор на весь экран (10В.3): от верха экрана до панели вкладок, по ширине — cover; двор выше экрана — прокрутка
   * по вертикали (сначала — подъезд с машиной над кнопками и первые постройки). Шапка и кнопки лежат поверх двора.
   */
  private mapArea() {
    // Видимая область — из раскладки камеры (worldView камеры в create ещё не посчитан).
    const v = currentView(this);
    const yTop = v.y;
    const yBot = this.rowY + 40 - TAB_BAR_HALF;
    const left = Math.max(v.x, -W);
    const vw = Math.min(v.x + v.w, 2 * W) - left;
    const x0 = left + vw / 2;
    if (this.Y !== CODE_YARD) {
      // Картинка двора закрывает всё (cover по ширине); выше экрана — прокрутка.
      const s = Math.max(vw / MAP_W, (yBot - yTop) / this.Y.h);
      const minY = Math.min(yTop, yBot - this.Y.h * s);
      // Верх двора можно опустить под шапку (район, репутация, цель): самая верхняя бирка, табличка, дорога или слот
      // украшения выходят из-под неё; над картинкой тогда видна её зеркальная копия (drawArtYard).
      const bs = this.Y.badge ?? { w: BADGE_W, h: BADGE_H, font: 30 };
      // Рисунки построек выше своих бирок — двор опускается так, чтобы и они целиком выходили из-под шапки.
      const v = workshopNow();
      const spriteTop = (i: number) => {
        const sp = this.Y.spots[i];
        const id = districtBuildings(this.district)[i]?.id;
        const key = id && buildingKey(id, buildingStep(v.w, id));
        const tex = key && this.textures.exists(key) ? this.textures.get(key).getSourceImage() : null;
        return tex ? sp.base - (tex.height * sp.scale) / ART_RES : badgeRect(sp, bs).y0;
      };
      const highest = Math.min(
        ...this.Y.spots.map((sp, i) => Math.min(badgeRect(sp, bs).y0, spriteTop(i))),
        signRect(this.Y.sign).y0,
        ...(this.Y.road ?? []).map(([, y]) => y - PATH_W / 2),
        ...this.Y.places.map((p) => placeRect(p, this.Y.decorK).y0),
      );
      const maxY = Math.max(yTop, this.rows.bottom + 24 - highest * s);
      // Двор поднимается ещё выше, чтобы нижние украшения (в «Украсить» — все места и табличка дороги) вышли из-под
      // кнопок (под низом двора — продолжение тёмного пола витрины, drawArtYard). При входе прокрутка — прежняя (first).
      const shown = this.Y.places.filter((_, slot) => this.editMode || decorAt(workshopNow().w.decor, this.district, slot));
      const lowest = Math.max(this.editMode ? this.Y.sign.y : 0, ...shown.map((p) => p.base));
      const need = this.marksBottom() - 90 - lowest * s;
      return { yTop, yBot, s, x: x0 - (MAP_W * s) / 2, minY: Math.min(minY, need), first: minY, maxY, ext: { top: 0, bottom: 0, side: 0 } };
    }
    // Двор в коде — между шапкой и нижним рядом кнопок, края до экрана добиты стеной и землёй (ext).
    const cTop = this.rows.bottom + 30;
    const cBot = this.rowY - 190;
    const s = Math.min(vw / MAP_W, Math.max(0.5, (cBot - cTop) / this.Y.h));
    const y = Math.max(cTop, (cTop + cBot) / 2 - (this.Y.h * s) / 2);
    const ext = { top: (y - yTop) / s, bottom: Math.max(0, (yBot - y) / s - this.Y.h), side: (vw / s - MAP_W) / 2 };
    return { yTop, yBot, s, x: x0 - (MAP_W * s) / 2, minY: y, first: y, maxY: y, ext };
  }

  /** Прямоугольник карты в мировых координатах (для фона: декор стены его не задевает). */
  private drawMap() {
    const map = this.map;
    map.removeAll(true);
    this.arts.clear();
    const a = this.mapArea();
    this.mapS = a.s;
    this.mapX = a.x;
    this.scrollMin = a.minY;
    this.scrollMax = a.maxY;
    // Прокрутка сохраняется между перерисовками (покупка, «Украсить»); в первый раз — низ двора.
    // При входе над нижним рядом кнопок — машина мечты на витрине (двор выше — прокруткой вверх); до первого
    // восстановления — бирка первой постройки (верстак), её показывает рука.
    const firstBadge = badgeRect(this.Y.spots[0], this.Y.badge).y1;
    const carY = this.rowY - 250 - (this.Y.car.base + 50) * a.s;
    const first = tipSeen('ws_first') ? carY : Math.max(carY, this.rowY - 185 - firstBadge * a.s);
    this.mapY = Phaser.Math.Clamp(this.scrolled ? this.mapY : Math.max(first, a.first), a.minY, a.maxY);
    map.setPosition(a.x, this.mapY).setScale(a.s);
    if (!this.districtShown()) {
      const d = this.district;
      const open = districtOpen(d, SaveService.load().progress);
      const sign = addComingSoon(this, (a.yTop + a.yBot) / 2, 'Workshop', tk(`world.${d}`), open ? t('ws_soon') : t('ws_locked', { n: DISTRICT_AFTER[d] }));
      return { x: sign.x, y: sign.y, w: sign.w, h: sign.h };
    }
    this.drawYard(a.ext);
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
        const img = this.add.image(sp.x, sp.base, buildingKey(b.id, step)).setOrigin(0.5, 1).setScale(sp.scale / ART_RES).setFlipX(buildingFlipped(v.w, b.id));
        img.setInteractive({ useHandCursor: true });
        // В «Украсить» — только украшения: окно постройки не открывается.
        img.on('pointerup', () => !this.editMode && this.openBuilding(b.id));
        map.add(img.setName(`building:${b.id}`));
        this.arts.set(b.id, img);
      },
    }));
    this.decorImgs.clear();
    this.Y.places.forEach((p, slot) => {
      const id = decorAt(v.w.decor, this.district, slot);
      if (!id) return;
      items.push({
        base: p.base,
        add: () => {
          const c = decorOnPlace(this, id, p, this.Y.decorK, decorFlipped(v.w.decor, this.district, slot)).setName(`decor:${slot}`);
          // Переставляем это украшение — на старом месте оно бледное.
          if (this.placing?.from === slot) c.setAlpha(0.4);
          map.add(c);
          this.decorImgs.set(slot, c);
        },
      });
    });
    items.push({ base: this.Y.car.base, add: () => this.drawCar() });
    items.sort((p, q) => p.base - q.base).forEach((it) => it.add());
    // В «Украсить» бирок построек нет: режим про украшения, бирки закрывали кружки слотов.
    this.tags = [];
    if (!this.editMode)
      for (const [i, b] of list.entries()) {
        const tag = this.badge(b.id, i).setName(`tag:${b.id}`);
        map.add(tag);
        const bs = this.Y.badge ?? { w: BADGE_W, h: BADGE_H, font: 30 };
        this.tags.push({ obj: tag, y: tag.y, r: (bs.h * 0.6 * this.mapS) });
      }
    this.marks = [];
    if (this.editMode) this.drawEditMarkers();
    this.updateMarks();
    return { x: a.x, y: this.mapY, w: MAP_W * a.s, h: this.Y.h * a.s };
  }

  /** Двор: бетон, задняя кирпичная стена, дороги, площадка машины. */
  private drawYard(ext: { top: number; bottom: number; side: number }) {
    const map = this.map;
    const v = workshopNow();
    const art = this.Y !== CODE_YARD;
    if (art) this.drawArtYard();
    else {
      // Двор в коде: стена уходит вверх под шапку, земля — вниз под кнопки и в стороны до краёв экрана.
      const yard = YARD[this.district] ?? { ground: 'ws_concrete', wall: 'ws_wall' };
      const x0 = -Math.ceil(ext.side);
      const w = MAP_W + 2 * Math.ceil(ext.side);
      const top = Math.ceil(ext.top);
      const ground = this.add.tileSprite(x0, -top, w, this.Y.h + top + Math.ceil(ext.bottom), yard.ground).setOrigin(0).setTilePosition(x0, -top);
      const wall = this.add.tileSprite(x0, -top, w, 150 + top, yard.wall).setOrigin(0).setTilePosition(x0, (128 - (top % 128)) % 128);
      const edge = this.add.graphics();
      edge.fillStyle(0x000000, 0.35);
      edge.fillRect(x0, 150, w, 10);
      map.add([ground, wall, edge]);
    }
    if (art) return;
    this.Y.roads.forEach((r, i) => {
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
        for (const l of this.Y.lamps[i]) drawLampAt(g, l.x, l.y);
      }
      map.add(g);
    });
    const pad = this.add.graphics();
    pad.fillStyle(0x3b3835, 1);
    pad.fillRect(this.Y.carPad.x0, this.Y.carPad.y0, this.Y.carPad.x1 - this.Y.carPad.x0, this.Y.carPad.y1 - this.Y.carPad.y0);
    pad.lineStyle(5, 0xe8d27a, 0.8);
    pad.strokeRect(this.Y.carPad.x0 + 10, this.Y.carPad.y0 + 6, this.Y.carPad.x1 - this.Y.carPad.x0 - 20, this.Y.carPad.y1 - this.Y.carPad.y0 - 12);
    map.add(pad);
  }

  /** Двор района картинкой (10В.3, 10В.0): workshop/<район>/yard целиком на ширину карты — фон всего экрана. */
  private drawArtYard() {
    const img = this.add.image(0, 0, artKey(yardArt(this.district))).setOrigin(0);
    img.setScale(MAP_W / img.width);
    // Над картинкой — её зеркало: двор прокручен под шапку (mapArea), стык бесшовный.
    const mirror = this.add.image(0, 0, img.texture.key).setOrigin(0, 1).setFlipY(true).setScale(img.scaleX);
    this.map.add([mirror, img]);
    // Дорога двора (10В.6) — по земле картинки, под «витриной» (её край плавно закрывает въезд) и постройками.
    const road = this.Y.road;
    if (road) {
      const v = workshopNow();
      const steps = roadSteps(v.w, this.district);
      const key = yardRoadKey(this, this.district, road, steps);
      const o = this.textures.get(key).customData as { x: number; y: number };
      this.map.add(this.add.image(o.x, o.y, key).setOrigin(0));
      const g = this.add.graphics();
      steps.forEach((s, i) => s >= 3 && this.Y.lamps[i].forEach((l) => drawLampAt(g, l.x, l.y)));
      this.map.add(g);
    }
    // «Витрина» под картинкой: двор плавно уходит в тёмный пол бокса, сверху — свет лампы, машина мечты стоит на
    // стальном подиуме с полосой «осторожно» (showcaseKey).
    const top = this.Y.img ?? this.Y.h;
    if (top >= this.Y.h) return;
    const key = showcaseKey(this, this.Y.h - top, this.Y.car.base - top);
    this.map.add(this.add.image(0, top - SHOWCASE_FADE, key).setOrigin(0));
    // Пол витрины ниже двора — видно, когда в «Украсить» двор поднят над кнопкой «Готово».
    this.map.add(this.add.rectangle(0, this.Y.h, MAP_W, 900, 0x16110e).setOrigin(0));
  }

  /** Бирка под постройкой: цена (следующая к восстановлению), замок (руины не по очереди) или ступени. */
  private badge(id: string, i: number) {
    const v = workshopNow();
    const bs = this.Y.badge ?? { w: BADGE_W, h: BADGE_H, font: 30 };
    const BW = bs.w;
    const BH = bs.h;
    const r = badgeRect(this.Y.spots[i], bs);
    const cx = (r.x0 + r.x1) / 2;
    const cy = (r.y0 + r.y1) / 2;
    const c = this.add.container(cx, cy);
    const g = this.add.graphics();
    const step = buildingStep(v.w, id);
    const next = nextStep(v.w, id);
    const isNext = step === 0 && nextToRestore(v.w, this.district)?.id === id;
    const can = !!next && v.bolts >= next.bolts && (step > 0 || isNext);
    // Картинками (10В.5) — бирка на плашке pill, доступная покупка — на жёлтой кнопке button_yellow.
    const art = uiOn(this, can ? 'buttonYellow' : 'pill');
    if (art) c.add(plate(this, can ? 'buttonYellow' : 'pill', 0, can ? 3 : 0, BW, can ? BH * 1.15 : BH));
    else {
      g.fillStyle(0x000000, 0.35);
      g.fillRoundedRect(-BW / 2 + 3, -BH / 2 + 5, BW, BH, BH / 2);
      g.fillStyle(can ? C.primary : 0x2a1c12, 0.95);
      g.fillRoundedRect(-BW / 2, -BH / 2, BW, BH, BH / 2);
      g.lineStyle(3, can ? C.primaryDark : C.brassDark, 1);
      g.strokeRoundedRect(-BW / 2, -BH / 2, BW, BH, BH / 2);
    }
    c.add(g);
    if (step === 0 && !isNext) {
      if (art && artReady(this, 'ui/padlock')) c.add(this.add.image(0, 0, artKey('ui/padlock')).setDisplaySize(BH * 0.62, BH * 0.62 * 1.1));
      else {
        const lock = this.add.graphics();
        drawIcon(lock, 'lock', 30, 0xcfb58a);
        c.add(lock);
      }
    } else if (step === 0) {
      const label = next!.bolts ? `${next!.bolts} {bolt}` : t('ws_free');
      c.add(richText(this, 0, 0, label, bs.font, can ? '#3a1d05' : C.text, true, BW - 20));
    } else {
      // Ступени (после аудита сборки 65): пройденные — яркие золотые звёзды с тёмной обводкой, непройденные — тусклые
      // серые (stepStars), рядом цена следующей. Хватает болтов — жёлтая плашка, не хватает — тёмная; «Тюнинг» —
      // три золотые звезды по центру.
      const row = this.add.container(0, 0);
      const r = BH * 0.24;
      const stars = stepStars(this, step, r);
      row.add(stars.c);
      let w = stars.w;
      if (next) {
        const col = can ? '#3a1d05' : '#e6d8c4';
        w += r * 0.7;
        const price = richText(this, 0, 0, `${next.bolts} {bolt}`, Math.max(34, bs.font * 0.82), col, true);
        price.setX(w + price.width / 2);
        row.add(price);
        w += price.width;
      }
      row.each((o: Phaser.GameObjects.Components.Transform) => (o.x -= w / 2));
      row.setScale(Math.min(1, (BW - 24) / w));
      c.add(row);
    }
    const zone = this.add.zone(0, 0, BW, BH + 10).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => this.openBuilding(id));
    c.add(zone);
    if (can && step === 0) this.tweens.add({ targets: c, scale: 1.15, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    return c;
  }

  /** «Украсить»: кольца вокруг украшений (тап — меню) и табличка дороги; выбираем место — только свободные места. */
  private drawEditMarkers() {
    const v = workshopNow();
    // Отметки — в размере экрана, а не двора (на узком экране двор мельче): зона нажатия ≥ 44 pt, цена на табличке
    // не мельче 34.
    const k = 1 / this.mapS;
    if (this.placing) return this.drawFreePlaces(k);
    this.drawTurnButtons(k);
    this.Y.places.forEach((p, slot) => {
      if (!decorAt(v.w.decor, this.district, slot)) return;
      const r = placeRect(p, this.Y.decorK);
      const y = (r.y0 + r.y1) / 2;
      const c = this.add.container(p.x, y).setName(`mark:${slot}`);
      const g = this.add.graphics().lineStyle(4, 0x9be37a, 0.9);
      g.strokeRoundedRect(r.x0 - p.x - 6, r.y0 - y - 6, r.x1 - r.x0 + 12, r.y1 - r.y0 + 12, 16);
      const zone = this.add.zone(0, 0, Math.max(132 * k, r.x1 - r.x0), Math.max(132 * k, r.y1 - r.y0)).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => this.openDecorMenu(slot));
      this.map.add(c.add([g, zone]));
      this.marks.push({ obj: c, y, r: ((r.y1 - r.y0) / 2) * this.mapS });
    });
    {
      // Табличка дороги двора (одна на район): участки кружками по покрытию и цена следующего.
      const p = this.Y.sign;
      const steps = roadSteps(v.w, this.district);
      const step = Math.min(...steps);
      const SW = 200;
      const SH = 76;
      const c = this.add.container(p.x, p.y).setScale(k);
      const g = this.add.graphics();
      // Картинками (10В.5) — табличка на карточке panel_small, готовая дорога — зелёный оттенок, иначе синий.
      const pl = card(this, 0, 0, SW, SH, 0.35);
      if (pl) c.add(pl.setTint(step >= 3 ? 0x9fd88a : 0x8fb8ee));
      else {
        g.fillStyle(0x000000, 0.4);
        g.fillRoundedRect(-SW / 2 + 3, -SH / 2 + 5, SW, SH, 12);
        g.fillStyle(step >= 3 ? 0x3d5a24 : 0x2f6fb0, 1);
        g.fillRoundedRect(-SW / 2, -SH / 2, SW, SH, 12);
        g.lineStyle(3, 0xf2efe6, 1);
        g.strokeRoundedRect(-SW / 2 + 5, -SH / 2 + 5, SW - 10, SH - 10, 9);
      }
      c.add(g);
      if (step >= 3) {
        const ok = this.add.graphics();
        drawIcon(ok, 'check', 40, 0xffffff);
        c.add(ok);
      } else {
        const SEG = [0x14324f, 0xb9a184, 0x5c5752, 0xffd45a];
        steps.forEach((s, i) => {
          g.fillStyle(SEG[s], 1);
          g.fillCircle(-SW / 2 + 32 + (i % 2) * 20, i < 2 ? -10 : 10, 7);
        });
        const price = roadNextPrice(v.w, this.district) ?? 0;
        c.add(richText(this, 26, 0, `${price}{coin}`, 36, '#ffffff', true, SW - 84));
      }
      const zone = this.add.zone(0, 0, SW, 132).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => this.openRoad());
      c.add(zone);
      this.map.add(c);
      this.marks.push({ obj: c, y: p.y, r: 66 });
    }
    this.updateMarks();
  }

  /** «Украсить»: под каждой постройкой, на месте бирки, — круглая кнопка, она разворачивает постройку. */
  private drawTurnButtons(k: number) {
    districtBuildings(this.district).forEach((b, i) => {
      const r = badgeRect(this.Y.spots[i], this.Y.badge ?? { w: BADGE_W, h: BADGE_H, font: 30 });
      const y = (r.y0 + r.y1) / 2;
      const c = this.add.container((r.x0 + r.x1) / 2, y).setScale(k).setName(`turn:${b.id}`);
      if (uiOn(this, 'buttonRound')) c.add(uiImage(this, 'buttonRound', 0, 0, 92));
      else c.add(this.add.graphics().fillStyle(0x2a1c12, 0.95).fillCircle(0, 0, 44).lineStyle(4, C.brassDark, 1).strokeCircle(0, 0, 44));
      const icon = this.add.graphics();
      drawIcon(icon, 'flip', 60, 0xffe8b0);
      const zone = this.add.zone(0, 0, 132, 132).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => this.turn(b.id));
      this.map.add(c.add([icon, zone]));
      this.marks.push({ obj: c, y, r: 46 });
    });
  }

  /** Развернуть постройку: сжимается в линию и раскрывается другой стороной. */
  private turn(id: string) {
    const img = this.arts.get(id);
    if (this.modal || this.dragMoved || !img || this.tweens.isTweening(img)) return;
    sfx.tap();
    turnBuilding(id);
    const s = img.scaleY;
    this.tweens.add({
      targets: img,
      scaleX: 0,
      duration: 120,
      ease: 'Sine.in',
      onComplete: () => {
        img.setFlipX(buildingFlipped(workshopNow().w, id));
        this.tweens.add({ targets: img, scaleX: s, duration: 180, ease: 'Back.out' });
      },
    });
  }

  /** Свободные места под выбранное украшение: пятно света на земле и «+»; тап мимо — отмена. */
  private drawFreePlaces(k: number) {
    const id = this.placing!.id;
    const back = this.add.zone(MAP_W / 2, this.Y.h / 2, MAP_W * 3, this.Y.h * 3).setInteractive();
    back.on('pointerup', () => !this.dragMoved && !this.modal && this.stopPlacing());
    this.map.add(back);
    for (const slot of freePlaces(workshopNow().w.decor, this.district, id)) {
      const p = this.Y.places[slot];
      const r = placeRect(p, this.Y.decorK);
      const w = r.x1 - r.x0;
      const y = (r.y0 + r.y1) / 2;
      const c = this.add.container(p.x, y).setName(`free:${slot}`);
      const g = this.add.graphics();
      g.fillStyle(0xffd45a, 0.28).fillRoundedRect(-w / 2, r.y0 - y, w, r.y1 - r.y0, 16);
      g.lineStyle(5, 0xffd45a, 1).strokeRoundedRect(-w / 2, r.y0 - y, w, r.y1 - r.y0, 16);
      const plus = this.add.graphics().setScale(k);
      plus.fillStyle(0x120a05, 0.7).fillCircle(0, 0, MARK_R);
      plus.fillStyle(0xffd45a, 1).fillRect(-16, -4, 32, 8).fillRect(-4, -16, 8, 32);
      const zone = this.add.zone(0, 0, Math.max(132 * k, w), Math.max(132 * k, r.y1 - r.y0)).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => this.placeAt(slot));
      this.map.add(c.add([g, plus, zone]));
      this.tweens.add({ targets: plus, scale: k * 1.18, duration: 560 + (slot % 4) * 80, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      this.marks.push({ obj: c, y, r: MARK_R });
    }
    this.updateMarks();
  }

  /** Верх нижнего ряда кнопок (в мировых координатах). */
  private marksBottom() {
    return this.rowY - 118 - 55 - 10 - (this.placing ? 110 : 0);
  }


  /** Отметки «Украсить» под шапкой или под кнопкой «Готово» прячутся: прокрутка выводит их на открытое место. */
  private updateMarks() {
    const top = this.rows.bottom + 10;
    const bottom = this.marksBottom();
    for (const m of [...this.marks, ...this.tags]) {
      const y = this.mapY + m.y * this.mapS;
      const show = y - m.r > top && y + m.r < bottom;
      m.obj.setVisible(show);
      const z = m.obj.list.find((o) => o instanceof Phaser.GameObjects.Zone) as Phaser.GameObjects.Zone | undefined;
      if (z?.input) z.input.enabled = show;
    }
  }

  private openDecorMenu(slot: number) {
    if (this.modal || this.dragMoved) return;
    sfx.tap();
    showDecorMenu(this, slot);
  }

  private openRoad() {
    if (this.modal || this.dragMoved) return;
    sfx.tap();
    showRoad(this);
  }

  /** Первый вход в «Украсить»: рука показывает табличку дороги, разворот постройки и «Каталог», потом каталог открывается сам. */
  private teachDecor() {
    const cat = this.bottom[0];
    // Табличка — у въезда, внизу двора: сначала прокрутить к ней.
    this.scrollTo((this.rows.bottom + this.marksBottom()) / 2 - this.Y.sign.y * this.mapS);
    const r = { x: this.mapX + this.Y.sign.x * this.mapS, y: this.mapY + this.Y.sign.y * this.mapS };
    const turn = this.marks.find((m) => m.obj.visible && m.obj.name.startsWith('turn:'));
    showTour(this, 'ws_decor2', [
      { x: r.x, y: r.y, text: t('ws_decor_road') },
      ...(turn ? [{ x: this.mapX + turn.obj.x * this.mapS, y: this.mapY + turn.y * this.mapS, text: t('ws_decor_flip') }] : []),
      { x: cat.x, y: cat.y, text: t('ws_decor_catalog') },
    ], 250, [], () => this.scene.isActive() && this.editMode && this.openCatalog());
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
    if (this.modal || this.dragMoved) return;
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
      this.time.delayedCall(2600, () => this.scene.isActive() && this.teachTune());
      if (stage < CAR_STAGES.length) return;
      this.driveOut(img, cy);
    });
  }

  /** Енот радуется рядом с машиной (поза cheer; у аватаров не по умолчанию — енот в коде). */
  private cheer(car: Phaser.GameObjects.Image, ch: number) {
    const key = raccoonArt(this, 'cheer', true) ?? raccoonKey(myAvatar().id);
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
    if (this.modal || this.dragMoved) return;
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
    if (!img || i < 0) return this.afterStep(from, id);
    // Рука первого восстановления больше не нужна — сразу убираем, чтобы не мешала анимации.
    this.hand?.destroy();
    this.hand = undefined;
    const sp = this.Y.spots[i];
    const s = sp.scale / ART_RES;
    const next = this.add.image(sp.x, sp.base, buildingKey(id, to)).setOrigin(0.5, 1).setScale(s).setAlpha(0).setFlipX(img.flipX);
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
    // Потом — яркое окно «Восстановлено!» с постройкой крупно (надпись над постройкой на краю экрана не помещалась).
    this.time.delayedCall(900, () => {
      if (!this.scene.isActive()) return;
      showStepDone(this, id, to, raccoonArt(this, 'cheer', true), () => this.afterStep(from, id));
    });
  }

  private afterStep(from: number, id: string) {
    if (!this.scene.isActive()) return;
    const wasFirst = this.teachFirst;
    this.teachFirst = false;
    this.hand?.destroy();
    this.hand = undefined;
    const sp = this.Y.spots[buildingDef(id)?.index ?? 0];
    // Новая ступень — одно очко репутации.
    this.flyRep(this.mapX + sp.x * this.mapS, this.mapY + (sp.base - ART_H * sp.scale) * this.mapS, 1);
    this.refresh();
    if (wasFirst && from === 0) {
      markTip('ws_first');
      // После первого восстановления — где цель района и откуда болты.
      showTour(this, 'ws_tour', [
        { x: this.goalRect.x, y: this.goalRect.y, text: t('tour_workshop') },
        { x: W / 2 + 60, y: this.topY, text: t('tour_workshop_bolts') },
        ...this.carTourStep(),
      ], 2200);
    } else this.teachCar();
  }

  /** Шаг знакомства с машиной мечты (один раз, когда её первый этап можно собрать). */
  private carTourStep() {
    if (tipSeen('ws_car') || !carReady(workshopNow().w, this.district)) return [];
    markTip('ws_car');
    return [{ x: this.mapX + this.Y.car.x * this.mapS, y: this.mapY + (this.Y.car.base - this.Y.car.h / 2) * this.mapS, text: t('ws_car_tip') }];
  }

  /** Машине впервые нужна постройка на ★★★ (1.1.0) — облачко у цели района, один раз. */
  private teachTune() {
    const id = carNextBlock(workshopNow().w, this.district)?.building;
    if (!id || this.modal || this.editMode || tipSeen('ws_car_tune') || !this.districtShown() || newDistrict()) return;
    showTour(this, 'ws_car_tune', [{ x: this.goalRect.x, y: this.goalRect.y, text: t('ws_car_tune_tip', { name: buildingName(id) }) }], 200);
  }

  private teachCar() {
    if (tipSeen('ws_car')) return this.teachTune();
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
    const art = uiOn(this, 'bubble');
    // Картинками (10В.5) — облачко bubble: хвостик у левого края — облачко правее постройки (у края — отражено).
    const flip = art && x + bw > W - 30;
    const bx = Phaser.Math.Clamp(art ? (flip ? x - bw / 2 + 30 : x + bw / 2 - 30) : x + 120, bw / 2 + 30, W - bw / 2 - 30);
    // Облачко над верстаком, но не выше шапки и безопасной зоны (popupArea).
    const by = Math.max(popupArea(this).top + bh / 2, y - (ART_H * sp.scale * this.mapS) / 2 - bh / 2 - 40);
    const g = this.add.graphics();
    c.setName('popup');
    const bub = art ? bubbleArt(this, bx, by, bw, bh, { flipX: flip }) : null;
    if (bub) c.add(bub.plate);
    else {
      g.fillStyle(0x000000, 0.3);
      g.fillRoundedRect(bx - bw / 2 + 6, by - bh / 2 + 8, bw, bh, 26);
      g.fillStyle(C.paper, 1);
      g.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 26);
      g.fillTriangle(x - 22, by + bh / 2 - 2, x + 22, by + bh / 2 - 2, x, by + bh / 2 + 26);
    }
    label.setPosition(bx + (FACE + 16) / 2, by);
    // Говорит енот-механик (этап 9.1).
    const face = faceImage(this, bx - bw / 2 + 26 + FACE / 2, by + 4, FACE);
    const hand = this.add
      .image(x + 20, y + 10, 'hand')
      .setOrigin(HAND_TIP.x, HAND_TIP.y)
      .setScale(0.75);
    c.add([g, face, label, hand]);
    this.tweens.add({ targets: hand, scale: 0.64, duration: 160, yoyo: true, hold: 120, repeat: -1, repeatDelay: 500 });
    this.hand = c;
    // Под окном рука на карте не нужна.
    const sync = () => this.hand?.setVisible(!this.modal);
    this.events.on('update', sync);
    this.events.once('shutdown', () => this.events.off('update', sync));
  }
}
