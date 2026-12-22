// Вкладка «Трасса» — вертикальная карта уровней (по образцу MenuScene из Glowtrail): асфальтовая дорога
// с разметкой петляет снизу вверх, на ней кружки-шайбы всех 90 мест. Текущий уровень пульсирует, стоит
// посередине экрана, рядом — машинка. Прокрутка пальцем с инерцией, колесом и стрелками; «Играть» —
// текущий уровень. Сверху — шапка (профиль, монеты и болты, «Войти») и название мира, снизу — вкладки.

import { dailyAvailable } from '../daily';
import { shiftAvailable, shiftPick, shiftUnlocked } from '../shift';
import { showShiftPanel } from '../ui/shiftPanel';
import { showTour } from '../ui/tour';
import { showDaily } from '../ui/dailyPanel';
import Phaser from 'phaser';
import { carDone } from '../core/workshop';
import { SaveService } from '../save/SaveService';
import { CAR_STAGES } from '../core/workshopData';
import { faceImage, myAvatar, raccoonKey } from '../ui/raccoon';
import { createCarTextures, dreamCarKey } from '../ui/workshopArt';
import { showCarDone } from '../ui/workshopPanels';
import { setMusicMood, sfx, worldMood } from '../audio';
import { Account } from '../cloud/account';
import { LEVELS, levelByNum, SLOTS, WORLDS, type Slot } from '../levels/index';
import { loadProgress, type Progress } from '../storage';
import { Button, drawIcon, drawStar, HAND_TIP, text } from '../ui/draw';
import { currentView, edgeRows, keepFitted, stretchLayout, type ViewRect } from '../ui/viewport';
import { t, tk } from '../i18n';
import { C, W } from '../ui/theme';
import { addHeader, addTabBar, showCurrencyIntro, TAB_BAR_HALF, tabCenter, type Tab } from '../ui/meta';
import { markTip, tipSeen, tutorialDone } from '../tutorial';
import { districtOpen } from '../core/workshop';
import { takeNewDistrict } from '../district';
import { showNewDistrict } from '../ui/districtPanel';
import { uiText } from '../ui/UIText';
import { Modal } from '../ui/Modal';
import { richText } from '../ui/currency';
import { TYPE } from '../ui/typo';
import {
  carSpot,
  CHALLENGE_R,
  currentLevel,
  mapLayout,
  NODE_R,
  nodeState,
  roadX,
  sceneryPlan,
  STEP,
  type MapLayout,
  type NodeState,
  type Prop,
  type Zone,
} from '../ui/mapLayout';
import { createMapTextures, groundKey, LIGHT_AT, propKey } from '../ui/mapScenery';
import { WORLD_SIZE } from '../levels/worlds';
import { ART, artKey, checkLoaded, hasArt, loadArt, queueArt, trackArtNames, type ArtFile } from '../ui/art';
import { applyWorkshopArt, carArtNames } from '../ui/artWorkshop';
import { BLEND, BOX_H, CHALLENGE_BOX_H, decorName, decorPlan, GROUND, groundScale, roadCx, ROAD_W as ART_ROAD_W, ROAD_X, trackLayout, type CurvePoint } from '../ui/trackArt';
import { raccoonArt } from '../ui/artRaccoon';
import { iconObj } from '../ui/currency';
import { pushBack } from '../backNav';
import { bubble as bubbleArt, plate, uiOn } from '../ui/uiArt';

/** Переход между вкладками (общий для экранов с вкладками). */
export function goTab(scene: Phaser.Scene, key: Tab) {
  scene.scene.start(key);
}

/** Ширина асфальта и бордюра. */
const ROAD_W = 190;
const CURB_W = 214;
const HUD_BG = 0x1d130c;
/** Сколько строк плитки мира заходит на мир ниже и тает (переход на границе миров), в пикселях картинки. */
/** «Играть» и кнопка смены — над панелью вкладок с зазором (низ кнопки — на 70 выше её верхней кромки). */
const PLAY_UP = 145;

type Cullable = { obj: Phaser.GameObjects.GameObject & { setVisible: (v: boolean) => unknown }; y0: number; y1: number };

export class MenuScene extends Phaser.Scene {
  private openDaily?: () => void;
  private map!: Phaser.GameObjects.Container;
  private layout!: MapLayout;
  private hudTop = 0;
  private hudBottom = 0;
  /** Готовая машина мечты «Гаража» на трассе: центр и полуразмеры зоны тапа (координаты карты). */
  private carTap: { x: number; y: number; w: number; h: number } | null = null;
  private drag: { y0: number; map0: number; moved: boolean; lastY: number; lastT: number; v: number } | null = null;
  private velocity = 0;
  private culled: Cullable[] = [];
  private worldTitle!: Phaser.GameObjects.Text;
  private worldRibbon?: ReturnType<typeof plate>;
  private shownWorld = '';
  private current = 1;
  private syncedOnce = false;
  /** Трасса картинками (10В.4): земля track/ground_*, прямая дорога, боксы по сторонам, декор, ворота на дороге. */
  private art = false;
  /** Ось дороги трассы картинками (змейка между боксами); пусто — дорога прямая (рендер без WebGL). */
  private curve: CurvePoint[] = [];
  private gateX: number[] = [];

  constructor() {
    super('Menu');
  }

  /** Картинки трассы, если их освободила мастерская (`releaseTrackArt`); обычно уже загружены — очередь пустая. */
  private trackQueued: ArtFile[] = [];
  preload() {
    this.trackQueued = queueArt(this, trackArtNames());
  }

  create() {
    checkLoaded(this, this.trackQueued);
    this.carTap = null;
    // «Свалка» открылась (уровень 30 пройден или пропущен) и в ней есть уровни — сначала сцена въезда (один раз).
    const prog = loadProgress();
    if (!tipSeen('world_scrapyard') && districtOpen('scrapyard', prog) && LEVELS.some((l) => l.id > 30 && l.id <= 60)) {
      this.scene.start('ScrapyardIntro');
      return;
    }
    // Так же — «Завод» (после уровня 60).
    if (!tipSeen('world_factory') && districtOpen('factory', prog) && LEVELS.some((l) => l.id > 60 && l.id <= 90)) {
      this.scene.start('FactoryIntro');
      return;
    }
    this.velocity = 0;
    this.drag = null;
    this.culled = [];
    this.shownWorld = '';
    // Высокий экран: шапка — к верху безопасной зоны, «Играть» и вкладки — к низу.
    const b = stretchLayout(this);
    const { topY, rowY } = edgeRows(b);
    const ground = this.add.graphics().setDepth(-100);
    keepFitted(this, (v) => this.paintGround(ground, v));
    this.paintGround(ground, currentView(this));
    this.cameras.main.fadeIn(220, 29, 19, 12);
    const p = loadProgress();
    const go = (k: Tab) => goTab(this, k);
    this.current = currentLevel(LEVELS.map((l) => l.id), p);

    // Карта прокручивается между шапкой и кнопкой «Играть».
    this.hudTop = topY + 150;
    this.hudBottom = rowY - 285;
    this.buildMap(p);

    // Подложки шапки и низа: карта уходит под них с мягким краем.
    const hud = this.add.graphics().setDepth(20);
    const paintHud = (v: ViewRect) => {
      hud.clear();
      const headEnd = topY + 150;
      hud.fillStyle(HUD_BG, 1);
      hud.fillRect(v.x, v.y, v.w, headEnd - v.y);
      hud.fillGradientStyle(HUD_BG, HUD_BG, HUD_BG, HUD_BG, 1, 1, 0, 0);
      hud.fillRect(v.x, headEnd, v.w, 60);
      // Низ: сплошная подложка чуть выше «Играть» и мягкое затемнение над ней — кружки уходят под кнопку.
      const footStart = rowY - 230;
      hud.fillGradientStyle(HUD_BG, HUD_BG, HUD_BG, HUD_BG, 0, 0, 0.96, 0.96);
      hud.fillRect(v.x, footStart - 170, v.w, 170);
      hud.fillStyle(HUD_BG, 0.96);
      hud.fillRect(v.x, footStart, v.w, v.y + v.h - footStart);
      // Широкий экран: продолжение трассы по бокам от поля притушено — взгляд держится на дороге с уровнями.
      if (this.art && v.x < 0) {
        const fade = Math.min(-v.x, 240);
        hud.fillGradientStyle(HUD_BG, HUD_BG, HUD_BG, HUD_BG, 0.65, 0, 0.65, 0);
        hud.fillRect(-fade, v.y, fade, v.h);
        hud.fillGradientStyle(HUD_BG, HUD_BG, HUD_BG, HUD_BG, 0, 0.65, 0, 0.65);
        hud.fillRect(W, v.y, fade, v.h);
        hud.fillStyle(HUD_BG, 0.65);
        hud.fillRect(v.x, v.y, -fade - v.x, v.h);
        hud.fillRect(W + fade, v.y, v.x + v.w - W - fade, v.h);
      }
    };
    paintHud(currentView(this));
    const onResize = () =>
      this.time.delayedCall(0, () => {
        paintHud(currentView(this));
        this.setMapY(this.map.y);
      });
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    const header = addHeader(this, topY, go);
    // Кнопка-подарок — календарь на 7 дней (этап 9.2): награда не забрана — пульсирует и окно открывается само.
    const gift = new Button(this, 212, topY, { w: 104, h: 104, icon: 'gift', art: ART.ui.gift, primary: dailyAvailable() !== null, onClick: () => openDaily() }).setDepth(21);
    gift.pulse(dailyAvailable() !== null);
    const openDaily = () => {
      sfx.tap();
      showDaily(this, () => {
        header.wallet.refresh();
        gift.pulse(false);
        if (this.scene.isActive()) this.scene.restart();
      });
    };
    this.openDaily = openDaily;
    // Название мира (после сборки 89 сливалось с фоном): картинками — на ленте ui/ribbon, иначе — с тёмной обводкой.
    this.worldTitle = text(this, W / 2, topY + 100, '', 44, uiOn(this, 'ribbon') ? '#fff4dc' : C.text, true, { w: W - 260 }).setDepth(21);
    this.worldTitle.setStroke('#1a0e06', 10).setShadow(0, 3, '#000', 8, true, true);
    this.worldRibbon = uiOn(this, 'ribbon') ? plate(this, 'ribbon', W / 2, topY + 102, 360, 92).setDepth(20) : undefined;
    this.worldRibbon?.setVisible(false);

    // Все готовые уровни пройдены — «Играть» не повторяет последний, а говорит, что новые уровни скоро.
    const playNext = () => {
      const p = loadProgress();
      if (LEVELS.every((l) => (p.stars[l.id] ?? 0) > 0 || p.skipped[l.id])) return this.showInfo(t('soon_levels_title'), t('soon_levels_text'));
      this.play(this.current);
    };
    new Button(this, W / 2, rowY - PLAY_UP, { w: 420, h: 136, icon: 'play', label: t('map_play'), primary: true, fontSize: 54, onClick: playNext }).setDepth(21);
    // «Смена из 14 заказов» (этап 9.3): после обучения — кнопка-планшет справа от «Играть»; заказ дня не закрыт — пульсирует.
    const shiftX = W / 2 + 330;
    const shiftY = rowY - PLAY_UP - 18;
    if (shiftUnlocked()) {
      const open = shiftAvailable();
      // Кнопка чуть выше «Играть» — под ней подпись, до панели вкладок.
      const sb = new Button(this, shiftX, shiftY, {
        w: 120,
        h: 120,
        icon: 'clipboard',
        primary: open,
        onClick: () => {
          sfx.tap();
          showShiftPanel(this, { onGo: () => shiftPick() && this.scene.start('Game', { daily: true }) });
        },
      }).setDepth(21);
      sb.pulse(open);
      // Подпись — что открывает кнопка; бейдж — сегодняшняя награда смены ещё не получена (10В.1).
      if (open) sb.setBadge('1');
      const cap = text(this, shiftX, shiftY + 84, t('map_shift'), 28, '#f2e3b0', true, { w: 200 }).setDepth(21);
      cap.setShadow(0, 2, '#000000', 6, true, true);
    }
    const barY = rowY + 40;
    addTabBar(this, 'Menu', barY, go);

    // Прокрутка: палец (с инерцией), колесо, стрелки; Enter — играть.
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    const onWheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      this.velocity = 0;
      this.setMapY(this.map.y - dy);
    };
    this.input.on('wheel', onWheel);
    const up = () => this.scrollBy(STEP);
    const down = () => this.scrollBy(-STEP);
    this.input.keyboard?.on('keydown-UP', up);
    this.input.keyboard?.on('keydown-DOWN', down);
    this.input.keyboard?.on('keydown-ENTER', playNext);
    this.events.once('shutdown', () => {
      this.input.off('pointerdown', this.onDown, this);
      this.input.off('pointermove', this.onMove, this);
      this.input.off('pointerup', this.onUp, this);
      this.input.off('wheel', onWheel);
      this.input.keyboard?.off('keydown-UP', up);
      this.input.keyboard?.off('keydown-DOWN', down);
      this.input.keyboard?.off('keydown-ENTER', playNext);
    });

    // Карта открыта на текущем уровне: он посередине между шапкой и «Играть».
    this.setMapY((this.hudTop + this.hudBottom) / 2 - this.nodePos(this.current).y);

    // Вошли/вышли или облако подтянуло прогресс с другого устройства — обновляем экран.
    const off = Account.on((e) => {
      if (e.type === 'changed' || (e.type === 'sync' && e.status === 'synced' && !this.syncedOnce)) {
        this.syncedOnce = e.type === 'sync';
        if (this.scene.isActive()) this.scene.restart();
      }
    });
    this.events.once('shutdown', off);

    // Новый район мастерской, о котором игрок ещё не знает (прошёл 30 или 60 до обновления или пропустил уровень), — окно.
    const district = tipSeen('tabs') ? takeNewDistrict() : null;
    if (district)
      this.time.delayedCall(600, () => {
        if (!this.scene.isActive()) return;
        showNewDistrict(this, district, { onGo: () => this.scene.start('Workshop', { district }), onClose: () => this.scene.isActive() && this.scene.restart() });
      });
    else if (!tipSeen('tabs')) this.time.delayedCall(700, () => this.showTabsTip(barY));
    // Смена открылась — один раз енот показывает кнопку (не вместе с другими окнами: знакомство с валютами — раньше).
    else if (shiftUnlocked() && tipSeen('currency') && !tipSeen('shift')) showTour(this, 'shift', [{ x: shiftX, y: shiftY, text: t('tour_shift') }], 700);
    // Обучение пройдено — один раз знакомим с валютами (дальше они только значками). Не вместе с подсказкой вкладок.
    else if (tutorialDone() && !tipSeen('currency')) {
      this.time.delayedCall(600, () => {
        if (!this.scene.isActive()) return;
        markTip('currency');
        showCurrencyIntro(this, () => undefined);
      });
    }
    // Награда дня не забрана — окно открывается само (не вместе с подсказкой вкладок и знакомством с валютами).
    else if (dailyAvailable() !== null) this.time.delayedCall(500, () => this.scene.isActive() && this.openDaily?.());
  }

  update(_time: number, delta: number) {
    // Инерция после броска пальцем.
    if (!this.drag && Math.abs(this.velocity) > 0.02) {
      this.setMapY(this.map.y + this.velocity * delta);
      this.velocity *= Math.pow(0.992, delta);
    }
  }

  // -------------------------------------------------------------------------
  // Карта

  private nodePos(num: number) {
    return this.layout.pos[num - 1];
  }

  /** Радиус кружка: испытания (10, 20, 30 мира) крупнее. */
  private nodeR(num: number) {
    return SLOTS[num - 1].challenge ? CHALLENGE_R : NODE_R;
  }

  /** Фон всей видимой области (под картой). */
  private paintGround(g: Phaser.GameObjects.Graphics, v: ViewRect) {
    g.clear();
    g.fillStyle(0x24170e, 1);
    g.fillRect(v.x - 10, v.y - 10, v.w + 20, v.h + 20);
  }

  private buildMap(p: Progress) {
    const breaks = [WORLD_SIZE, WORLD_SIZE * 2];
    this.layout = mapLayout(SLOTS.length, breaks);
    this.curve = [];
    this.map = this.add.container(0, 0).setDepth(0);
    createMapTextures(this);
    this.art = WORLDS.every((w) => hasArt(this, ART.ground(w.id))) && Object.values(ART.box).every((n) => hasArt(this, n));
    if (this.art) {
      // Трасса картинками (10В.4): земля плиткой мира, дорога змейкой между боксами (полоса по кривой — только
      // WebGL, иначе прямая), боксы по сторонам, декор — спрайтами.
      const challenge = (n: number) => SLOTS[n - 1].challenge;
      const zigzag = this.game.renderer.type === Phaser.WEBGL;
      const art = trackLayout(this.layout, challenge, zigzag);
      this.layout = art;
      this.gateX = art.gateX;
      if (zigzag) this.curve = art.curve;
      const zones = WORLDS.map((w) => w.id as Zone);
      const edges = [this.layout.height + 900, ...this.layout.gates, -900];
      zones.forEach((zone, k) => this.drawGround(zone, edges[k + 1], edges[k], k > 0));
      for (const d of decorPlan(art, zones, challenge)) {
        const name = decorName(d.zone, d.name);
        if (!hasArt(this, name)) continue;
        const img = this.add.image(d.x, d.base, artKey(name)).setOrigin(0.5, 1);
        img.setDisplaySize(d.w, d.h).setFlipX(d.side > 0);
        this.addCulled(img, d.base - d.h, d.base);
      }
    } else this.buildCodeMap();
    this.layout.gates.forEach((gy, k) => this.drawGate(gy, k, p));
    SLOTS.forEach((slot) => this.drawNode(slot, nodeState(slot.num, !!slot.level, p), p));
    this.addRaccoon();
  }

  /** Трасса в графике в коде: земля участков, асфальт с разметкой, постройки вдоль дороги. */
  private buildCodeMap() {
    const { pos, height } = this.layout;
    this.gateX = this.layout.gates.map((gy) => roadX(this.layout, gy));

    // Земля участков (кирпич, утоптанная земля, бетон): одна полоса мира от ворот до ворот.
    const edges = [height + 600, ...this.layout.gates, -600];
    for (let wi = 0; wi < edges.length - 1; wi++) {
      const zone = SLOTS[wi * WORLD_SIZE].world.id as Zone;
      const y0 = edges[wi + 1];
      const ts = this.add.tileSprite(-W, y0, W * 3, edges[wi] - y0, groundKey(zone)).setOrigin(0, 0);
      ts.tilePositionY = y0;
      this.addCulled(ts, y0, edges[wi]);
    }

    this.buildRoad(pos);
    const zones = SLOTS.map((sl) => sl.world.id as Zone);
    for (const prop of sceneryPlan(this.layout, zones, (n) => SLOTS[n - 1].challenge)) this.drawProp(prop);
  }

  /**
   * Текстуры мира из плитки track/ground_<мир> (один раз за запуск): земля без дороги — боковая полоса плитки
   * и её зеркало рядом (бесшовно и по ширине, и по высоте) и дорога — средняя полоса с бордюрами.
   */
  private groundTextures(zone: Zone): { ground: string; road: string } {
    const ground = `track_ground_${zone}`;
    const road = `track_road_${zone}`;
    if (this.textures.exists(ground)) return { ground, road };
    const img = this.textures.get(artKey(ART.ground(zone))).getSourceImage() as HTMLImageElement;
    const spec = GROUND[zone];
    const sw = spec.side[1] - spec.side[0];
    const gt = this.textures.createCanvas(ground, sw * 2, spec.h)!;
    gt.context.drawImage(img, spec.side[0], 0, sw, spec.h, 0, 0, sw, spec.h);
    gt.context.save();
    gt.context.translate(sw * 2, 0);
    gt.context.scale(-1, 1);
    gt.context.drawImage(img, spec.side[0], 0, sw, spec.h, 0, 0, sw, spec.h);
    gt.context.restore();
    gt.refresh();
    const rw = spec.road[1] - spec.road[0];
    const rt = this.textures.createCanvas(road, rw, spec.h)!;
    rt.context.drawImage(img, spec.road[0], 0, rw, spec.h, 0, 0, rw, spec.h);
    rt.refresh();
    return { ground, road };
  }

  /**
   * Участок мира от y0 до y1: земля плиткой на всю ширину одной полосой, и дорога —
   * змейкой по кривой (`drawCurvedRoad`) или прямая по оси. Над воротами (blend) земля и дорога мира выше заходят
   * на мир ниже и тают за BLEND — у ворот дорога прямая, поэтому полоса перехода тоже прямая.
   */
  private drawGround(zone: Zone, y0: number, y1: number, blend: boolean) {
    const { ground, road } = this.groundTextures(zone);
    const k = groundScale(zone);
    const strip = (yA: number, h: number, withRoad: boolean, alpha?: [number, number]) => {
      const g = this.add.tileSprite(-W, yA, W * 3, h, ground).setOrigin(0).setTileScale(k);
      g.setTilePosition(-W / k, yA / k);
      const parts = [g];
      if (withRoad) {
        const r = this.add.tileSprite(ROAD_X - ART_ROAD_W / 2, yA, ART_ROAD_W, h, road).setOrigin(0).setTileScale(k);
        r.setTilePosition(0, yA / k);
        parts.push(r);
      }
      for (const o of parts) {
        if (alpha) o.setAlpha(alpha[0], alpha[0], alpha[1], alpha[1]);
        this.addCulled(o, yA, yA + h);
      }
    };
    const curved = this.curve.length > 0;
    // Одна полоса на мир: у каждого TileSprite своя копия плитки в видеопамяти (~8 МБ у плитки земли), полосы по
    // высоте экрана на всю трассу стоили ~200 МБ. GPU рисует только видимую часть полосы — резать её незачем.
    strip(y0, y1 - y0, !curved);
    if (curved) this.drawCurvedRoad(zone, y0, y1);
    if (blend) strip(y1, BLEND, true, [1, 0]);
  }

  /**
   * Дорога змейкой: полоса дороги мира (Phaser Rope — текстура вдоль точек) от y1 вверх до y0. Точки — через равные
   * отрезки длины дороги, поэтому разметка и бордюры не тянутся на изгибах. Текстура — дорога плитки, повёрнутая
   * вдоль и повторённая ROAD_REPEAT раз; куски по её длине стыкуются (выше y0 кусок заходит под землю мира выше).
   */
  private drawCurvedRoad(zone: Zone, y0: number, y1: number) {
    const REPEAT = 4;
    const PER = 24;
    const { road } = this.groundTextures(zone);
    const key = `${road}_along`;
    const k = groundScale(zone);
    const src = this.textures.get(road).getSourceImage() as HTMLCanvasElement;
    const len = src.height * k;
    if (!this.textures.exists(key)) {
      const t = this.textures.createCanvas(key, Math.round(len * REPEAT), ART_ROAD_W)!;
      for (let j = 0; j < REPEAT; j++) {
        // Перестановка осей: вдоль плитки (y) — вдоль текстуры (x).
        t.context.setTransform(0, (ART_ROAD_W / src.width), k, 0, j * len, 0);
        t.context.drawImage(src, 0, 0);
      }
      t.refresh();
    }
    // Ось дороги снизу вверх с длиной пути.
    const ys: number[] = [];
    const xs: number[] = [];
    const ss: number[] = [];
    let acc = 0;
    for (let y = y1; ; y -= 2) {
      const x = roadCx(this.curve, y);
      if (ys.length) acc += Math.hypot(x - xs[xs.length - 1], 2);
      ys.push(y);
      xs.push(x);
      ss.push(acc);
      if (y < y0 - len * REPEAT) break;
    }
    const at = (s: number) => {
      let i = 0;
      while (i < ss.length - 2 && ss[i + 1] < s) i++;
      const f = (s - ss[i]) / (ss[i + 1] - ss[i] || 1);
      return { x: xs[i] + (xs[i + 1] - xs[i]) * f, y: ys[i] + (ys[i + 1] - ys[i]) * f };
    };
    const chunk = len * REPEAT;
    const curve = this.curve;
    for (let s0 = 0; ; s0 += chunk) {
      const pts = Array.from({ length: PER * REPEAT + 1 }, (_, m) => at(s0 + (m * chunk) / (PER * REPEAT)));
      const rope = this.add.rope(0, 0, key, undefined, pts, true);
      // Края полосы — по касательной к оси дороги, а не по соседним точкам: у Phaser на концах куска перпендикуляр
      // считается по одному соседу, и на изгибе между кусками видна щель-клин.
      const half = ART_ROAD_W / 2;
      rope.updateVertices = function (this: Phaser.GameObjects.Rope) {
        this.dirty = false;
        pts.forEach((p, m) => {
          const tx = roadCx(curve, p.y - 1) - roadCx(curve, p.y + 1);
          const len = Math.hypot(tx, 2);
          // Ось идёт вверх: касательная (tx, −2); перпендикуляр как у Phaser — (ty, −tx).
          const px = (-2 / len) * half;
          const py = (-tx / len) * half;
          this.vertices[m * 4] = p.x + px;
          this.vertices[m * 4 + 1] = p.y + py;
          this.vertices[m * 4 + 2] = p.x - px;
          this.vertices[m * 4 + 3] = p.y - py;
        });
        return this;
      };
      rope.dirty = true;
      const top = Math.min(...pts.map((p) => p.y));
      this.addCulled(rope, top - ART_ROAD_W, Math.max(...pts.map((p) => p.y)) + ART_ROAD_W);
      if (top <= y0) break;
    }
  }

  /** Енот-механик — маркер текущего уровня; рядом машина мечты «Гаража», если собрана. */
  private addRaccoon() {
    // Енот-механик — маркер текущего уровня (этап 9.1): стоит у кружка со стороны, где больше места.
    const spot = carSpot(this.layout, this.current, this.nodeR(this.current));
    const side = spot.flip ? -1 : 1;
    // Машина мечты «Гаража» собрана (этап 6.4) — стоит за енотом, дальше от дороги.
    if (carDone(SaveService.load().economy.workshop, 'garage')) {
      createCarTextures(this, 'garage');
      // Седан картинкой (этап 10Б.5): догружается, текстура перерисовывается на месте.
      void loadArt(this, carArtNames('sedan')).then(() => applyWorkshopArt(this));
      const car = this.add.image(spot.x + side * 30, spot.y + 10, dreamCarKey('garage', CAR_STAGES.length)).setFlipX(spot.flip);
      car.setScale(150 / car.width);
      this.map.add(car);
      // Тап по готовой машине — окно «Готово» (после сборки 89): лента этапов и награда района.
      this.carTap = { x: car.x, y: car.y, w: car.displayWidth / 2 + 20, h: car.displayHeight / 2 + 20 };
    }
    // Рисованный енот (этап 10Б.4) — поза «idle»; у аватаров не по умолчанию — енот в коде.
    const idle = raccoonArt(this, 'idle');
    const raccoon = this.add.image(spot.x - side * 28, spot.y + 50, idle ?? raccoonKey(myAvatar().id)).setOrigin(0.5, 0.97).setFlipX(spot.flip);
    raccoon.setScale((idle ? 230 : 185) / raccoon.height);
    // Енот машет ключом: покачивается и подпрыгивает.
    this.tweens.add({ targets: raccoon, angle: { from: -4, to: 4 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: raccoon, scaleY: raccoon.scaleY * 0.96, duration: 350, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.map.add(raccoon);
  }

  private addCulled(obj: Cullable['obj'], y0: number, y1: number) {
    this.map.add(obj as unknown as Phaser.GameObjects.GameObject);
    this.culled.push({ obj, y0, y1 });
  }

  /** Дорога: гладкая кривая через кружки, бордюр, асфальт и прерывистая разметка; куски — для отсечения. */
  private buildRoad(pos: { x: number; y: number }[]) {
    const pts = [
      new Phaser.Math.Vector2(pos[0].x, pos[0].y + 700),
      ...pos.map((q) => new Phaser.Math.Vector2(q.x, q.y)),
      new Phaser.Math.Vector2(pos[pos.length - 1].x, pos[pos.length - 1].y - 700),
    ];
    const spline = new Phaser.Curves.Spline(pts);
    const samples = spline.getSpacedPoints(Math.ceil(spline.getLength() / 12));
    const CHUNK = 160;
    let dist = 0;
    for (let s = 0; s < samples.length - 1; s += CHUNK) {
      const part = samples.slice(s, Math.min(samples.length, s + CHUNK + 1));
      const g = this.add.graphics();
      g.lineStyle(CURB_W + 24, 0x000000, 0.25);
      g.strokePoints(part);
      g.lineStyle(CURB_W, 0xcfc8b6, 1);
      g.strokePoints(part);
      g.lineStyle(ROAD_W, 0x3b3834, 1);
      g.strokePoints(part);
      // Разметка: штрихи по 44, промежутки по 36.
      g.lineStyle(9, 0xf2e3b0, 0.9);
      for (let k = 1; k < part.length; k++) {
        const d = Phaser.Math.Distance.BetweenPoints(part[k - 1], part[k]);
        if (dist % 80 < 44) g.lineBetween(part[k - 1].x, part[k - 1].y, part[k].x, part[k].y);
        dist += d;
      }
      const ys = part.map((q) => q.y);
      this.addCulled(g, Math.min(...ys) - CURB_W, Math.max(...ys) + CURB_W);
    }
  }

  /** Предмет у дороги; у фонарей и прожекторов — тёплый свет, у гаража — номер уровня на табличке. */
  private drawProp(prop: Prop) {
    const { x, y, h, flip } = prop;
    const parts: Phaser.GameObjects.GameObject[] = [];
    parts.push(this.add.image(x, y, propKey(prop.kind)).setOrigin(0.5, 1).setFlipX(flip));
    const light = LIGHT_AT[prop.kind];
    if (light) {
      const lx = x + (flip ? -light.x : light.x);
      const ly = y + light.y;
      if (prop.kind === 'floodlight') {
        const beam = this.add.image(lx, ly, 'map_beam').setOrigin(flip ? 0 : 1, 0).setFlipX(flip).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.2);
        parts.push(beam);
      }
      const glow = this.add.image(lx, ly, 'glow').setTint(0xffd27a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.85).setAlpha(0.6);
      this.tweens.add({ targets: glow, alpha: 0.4, duration: 1400 + (prop.num % 5) * 230, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      parts.push(glow);
    }
    if (prop.kind === 'garage') parts.push(text(this, x, y - h + 70, String(prop.num), 22, '#3b2414'));
    for (const o of parts) this.addCulled(o as Cullable['obj'], y - h - 40, y + 260);
  }

  /**
   * Ворота перед следующим миром: два столба, перекладина с названием мира и шлагбаум.
   * Мир ещё закрыт (или его уровней пока нет) — шлагбаум опущен и висит замок; открыт — шлагбаум поднят.
   */
  private drawGate(gy: number, k: number, p: Progress) {
    const next = WORLDS[k + 1];
    const open = !!levelByNum(next.first) && next.first <= p.unlocked;
    const rx = this.gateX[k];
    if (this.art) return this.drawGateArt(rx, gy, next.id, open);
    const c = this.add.container(rx, gy);
    const g = this.add.graphics();
    // Шов между участками.
    g.fillStyle(0x000000, 0.35);
    g.fillRect(-W * 2, -16, W * 4, 32);
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(0, 56, 420, 40);
    const px = CURB_W / 2 + 46;
    for (const sx of [-1, 1]) {
      const x = sx * px;
      g.fillStyle(0x3a3f45, 1);
      g.fillRect(x - 32, -230, 64, 284);
      g.fillStyle(0x4b525a, 1);
      g.fillRect(x - 32, -230, 12, 284);
      // Жёлто-чёрная полоса на столбе.
      for (let i = 0; i < 4; i++) {
        g.fillStyle(i % 2 ? 0x1d1d1d : 0xe3a72f, 1);
        g.fillRect(x - 32, -40 + i * 18, 64, 18);
      }
      g.fillStyle(0x2b2f34, 1);
      g.fillRect(x - 40, -244, 80, 18);
      g.fillRect(x - 40, 44, 80, 14);
    }
    // Перекладина с вывеской.
    g.fillStyle(0x2f2a27, 1);
    g.fillRoundedRect(-px - 50, -300, (px + 50) * 2, 64, 10);
    g.lineStyle(4, 0xd9a441, 1);
    g.strokeRoundedRect(-px - 50, -300, (px + 50) * 2, 64, 10);
    for (const sx of [-1, 1]) {
      g.fillStyle(0xffd98a, 1);
      g.fillCircle(sx * (px + 28), -268, 7);
    }
    // Шлагбаум: красно-белые полосы.
    const bar = this.add.graphics();
    const len = px * 2 - 64;
    for (let i = 0; i < 8; i++) {
      bar.fillStyle(i % 2 ? 0xf2efe8 : C.bad, 1);
      bar.fillRect((i * len) / 8, -12, len / 8 + 0.5, 24);
    }
    bar.lineStyle(3, 0x000000, 0.35);
    bar.strokeRect(0, -12, len, 24);
    bar.setPosition(-px + 32, -6);
    if (open) bar.setAngle(-80);
    c.add([g, bar]);
    if (!open) {
      // Замок на шлагбауме.
      const lock = this.add.graphics();
      lock.lineStyle(11, 0xaeb4ba, 1);
      lock.beginPath();
      lock.arc(0, -30, 24, Math.PI, Math.PI * 2, false);
      lock.strokePath();
      lock.fillStyle(0x000000, 0.3);
      lock.fillRoundedRect(-36, -26, 76, 62, 12);
      lock.fillStyle(0xd9a441, 1);
      lock.fillRoundedRect(-38, -30, 76, 60, 12);
      lock.fillStyle(0xf2c766, 1);
      lock.fillRoundedRect(-38, -30, 76, 14, { tl: 12, tr: 12, bl: 0, br: 0 });
      lock.fillStyle(0x3b2414, 1);
      lock.fillCircle(0, -4, 8);
      lock.fillTriangle(-6, 0, 6, 0, 0, 16);
      c.add(lock);
    }
    c.add(text(this, 0, -268, tk(`world.${next.id}`), 34, '#f2e3b0', true, { w: px * 2 }));
    this.addCulled(c, gy - 320, gy + 80);
  }

  /**
   * Ворота картинками: закрыт — шлагбаум с замком между двумя столбами (gate_closed), открыт — столб с поднятым
   * шлагбаумом слева и столб справа. Над воротами — вывеска с названием мира.
   */
  private drawGateArt(x: number, gy: number, world: string, open: boolean) {
    const c = this.add.container(x, gy);
    const base = 60;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const shadow = this.add.graphics();
    shadow.fillStyle(0x000000, 0.35);
    shadow.fillEllipse(0, base, 500, 46);
    parts.push(shadow);
    if (open) {
      const boom = this.add.image(-215, base, artKey(ART.gate.boom)).setOrigin(0.12, 1).setScale(1.15);
      const pillar = this.add.image(215, base, artKey(ART.gate.pillar)).setOrigin(0.5, 1).setScale(1.15 * 0.65);
      parts.push(boom, pillar);
    } else parts.push(this.add.image(0, base, artKey(ART.gate.closed)).setOrigin(0.5, 1).setScale(1.25));
    const g = this.add.graphics();
    // Вывеска мира — перед воротами (ниже них: игрок едет вверх), не наезжает на боксы соседних уровней.
    const sw = 420;
    const sy = base + 70;
    // Картинками (10В.5) — название мира на ленте ribbon.
    if (uiOn(this, 'ribbon')) {
      parts.push(plate(this, 'ribbon', 0, sy + 32, sw + 120, 96));
      parts.push(text(this, 0, sy + 26, tk(`world.${world}`), 34, '#fff4dc', true, { w: sw - 60 }).setShadow(0, 2, '#4a0d0d', 3, true, true));
    } else {
      g.fillStyle(0x000000, 0.35);
      g.fillRoundedRect(-sw / 2 + 6, sy + 6, sw, 64, 12);
      g.fillStyle(0x2f2a27, 1);
      g.fillRoundedRect(-sw / 2, sy, sw, 64, 12);
      g.lineStyle(4, 0xd9a441, 1);
      g.strokeRoundedRect(-sw / 2, sy, sw, 64, 12);
      parts.push(g, text(this, 0, sy + 32, tk(`world.${world}`), 34, '#f2e3b0', true, { w: sw - 40 }));
    }
    c.add(parts);
    this.addCulled(c, gy - 340, gy + 200);
  }

  /** Бокс уровня картинкой (этап 10Б.4): закрыт, открыт (свет из ворот), пройден, испытание; номер — на табличке. */
  private drawNodeArt(slot: Slot, state: NodeState, p: Progress, current: boolean) {
    const { x, y } = this.nodePos(slot.num);
    const c = this.add.container(x, y);
    // Бокс крупнее дороги (10В.4: дорога ROAD_W 210, бокс BOX_H 280) — уровень главное на трассе; k — масштаб подписей.
    const h = slot.challenge ? CHALLENGE_BOX_H : BOX_H;
    const k = h / 184;
    if (current) {
      const glow = this.add.image(0, 10, 'glow').setTint(C.primary).setBlendMode(Phaser.BlendModes.ADD).setScale((h * 2.2) / 128).setAlpha(0.6);
      c.add(glow);
      this.tweens.add({ targets: glow, alpha: 0.25, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const closed = state === 'locked' || state === 'soon';
    const name = closed ? ART.box.locked : slot.challenge ? ART.box.challenge : state === 'passed' && !current ? ART.box.done : ART.box.open;
    const sh = this.add.graphics();
    sh.fillStyle(0x000000, 0.4);
    sh.fillEllipse(0, h * 0.47, h * 0.95, h * 0.16);
    const box = this.add.image(0, 0, artKey(name)).setOrigin(0.5, 0.55);
    box.setScale(h / box.height);
    if (state === 'soon') box.setTint(0x6e6258);
    c.add([sh, box]);
    // Табличка над воротами — в верхней части картинки (19 % высоты).
    const plateY = (0.19 - 0.55) * h;
    if (state === 'locked') {
      const lg = this.add.graphics().setPosition(0, plateY);
      drawIcon(lg, 'lock', 30 * k, 0x6e5644);
      c.add(lg);
    } else c.add(text(this, 0, plateY + 1, String(slot.num), Math.round(34 * k), state === 'soon' ? '#8a7a6a' : '#3b2414'));
    if (slot.challenge && closed) {
      // Закрытое испытание — значок гаечного ключа (полосы «осторожно» видны, только когда бокс открыт).
      const wg = this.add.graphics().setPosition(-h * 0.36, -h * 0.42);
      wg.fillStyle(0x2f2a27, 1);
      wg.fillCircle(0, 0, 28);
      wg.lineStyle(4, 0xd9a441, 1);
      wg.strokeCircle(0, 0, 28);
      drawIcon(wg, 'wrench', 40, 0xf2c766);
      c.add(wg);
    }
    // Под боксом: звёзды, «Скоро» или значок пропуска — на тёмной подложке.
    const below = h * 0.45 + 22 * k;
    // Картинками (10В.5) — плашка pill.
    const pillOn = uiOn(this, 'pill');
    const under = (w: number, ph: number) => {
      if (pillOn) return void c.add(plate(this, 'pill', 0, below, w + 16, ph + 12));
      const pg = this.add.graphics();
      pg.fillStyle(0x1d130c, 0.82);
      pg.fillRoundedRect(-w / 2, below - ph / 2, w, ph, ph / 2);
      c.add(pg);
    };
    if (state === 'soon') {
      const label = text(this, 0, below, t('map_soon'), Math.round(28 * k), '#c9a57a', false, { w: 200 * k });
      under(Math.min(220 * k, label.width * label.scaleX + 30), 40 * k);
      c.add(label);
    } else if (state === 'skipped') {
      const k = this.add.graphics().setPosition(h * 0.36, -h * 0.42);
      k.fillStyle(C.bad, 1);
      k.fillCircle(0, 0, 24);
      drawIcon(k, 'skip', 30, 0xffffff);
      c.add(k);
    } else if (state !== 'locked') {
      const stars = p.stars[slot.num] ?? 0;
      under(150 * k, 52 * k);
      for (let i = 0; i < 3; i++) c.add(iconObj(this, i < stars ? 'star' : 'starEmpty', (i - 1) * 42 * k, below + (i === 1 ? -3 : 0), (i === 1 ? 20 : 17) * k));
    }
    if (state === 'passed' && (p.stars[slot.num] ?? 0) < 3) {
      const ig = this.add.graphics().setPosition(h * 0.38, -h * 0.42);
      ig.fillStyle(0x000000, 0.4);
      ig.fillCircle(0, 4, 24);
      ig.fillStyle(0x3f9a52, 1);
      ig.fillCircle(0, 0, 24);
      ig.lineStyle(4, 0xc8ffb0, 1);
      ig.strokeCircle(0, 0, 24);
      ig.fillStyle(0xffffff, 1);
      ig.fillTriangle(-11, 2, 11, 2, 0, -13);
      ig.fillRect(-4.5, 1, 9, 11);
      c.add(ig);
    }
    if (current) this.tweens.add({ targets: c, scale: 1.06, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    c.setData('num', slot.num).setData('state', state);
    this.addCulled(c, y - h, y + h * 0.5 + 60);
  }

  /** Кружок-шайба: стальное кольцо с отверстием, номер в отверстии; звёзды или значок пропуска под ним. */
  private drawNode(slot: Slot, state: NodeState, p: Progress) {
    if (this.art) return this.drawNodeArt(slot, state, p, slot.num === this.current && (state === 'open' || state === 'passed' || state === 'skipped'));
    const { x, y } = this.nodePos(slot.num);
    const r = this.nodeR(slot.num);
    const current = slot.num === this.current && (state === 'open' || state === 'passed' || state === 'skipped');
    const c = this.add.container(x, y);
    if (current) {
      const glow = this.add.image(0, 0, 'glow').setTint(C.primary).setBlendMode(Phaser.BlendModes.ADD).setScale((r * 4.2) / 128).setAlpha(0.6);
      c.add(glow);
      this.tweens.add({ targets: glow, alpha: 0.25, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const ring = { soon: 0x3a2a1f, locked: 0x5b4636, open: 0xaeb4ba, passed: 0xd9a441, skipped: 0x9a7a4a }[state];
    const face = { soon: 0x4a3627, locked: 0x6e5644, open: 0xd5dade, passed: 0xf2c766, skipped: 0xbf9a5c }[state];
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(0, r * 0.9, r * 2.1, r * 0.5);
    if (slot.challenge) {
      // Испытание: зубчатый венец, как у звёздочки цепи.
      g.fillStyle(current ? C.primaryDark : ring, 1);
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        const at = (da: number, k2: number) => ({ x: Math.cos(a + da) * r * k2, y: 4 + Math.sin(a + da) * r * k2 });
        g.fillPoints([at(-0.11, 0.9), at(-0.07, 1.16), at(0.07, 1.16), at(0.11, 0.9)], true);
      }
    }
    g.fillStyle(current ? C.primaryDark : ring, 1);
    g.fillCircle(0, 4, r);
    g.fillStyle(current ? C.primary : face, 1);
    g.fillCircle(0, 0, r * 0.94);
    g.fillStyle(0xffffff, state === 'soon' || state === 'locked' ? 0.06 : 0.35);
    g.fillEllipse(-r * 0.34, -r * 0.5, r * 0.6, r * 0.24);
    g.fillStyle(0x1f1712, 1);
    g.fillCircle(0, 0, r * 0.6);
    g.lineStyle(4, 0x000000, 0.35);
    g.strokeCircle(0, 0, r * 0.6);
    c.add(g);
    if (state === 'locked') {
      const lg = this.add.graphics();
      drawIcon(lg, 'lock', 48, 0x8a6a4d);
      c.add(lg);
    } else {
      const color = state === 'soon' ? '#6e5644' : state === 'passed' ? '#ffe6a8' : C.text;
      c.add(text(this, 0, -1, String(slot.num), (slot.num >= 10 ? 42 : 48) * (r / NODE_R), color));
    }
    if (slot.challenge) {
      // Значок испытания — гаечный ключ.
      const wg = this.add.graphics().setPosition(-r * 0.74, -r * 0.74);
      wg.fillStyle(0x000000, 0.3);
      wg.fillCircle(2, 4, 30);
      wg.fillStyle(0x2f2a27, 1);
      wg.fillCircle(0, 0, 30);
      wg.lineStyle(4, 0xd9a441, 1);
      wg.strokeCircle(0, 0, 30);
      drawIcon(wg, 'wrench', 44, 0xf2c766);
      c.add(wg);
    }
    // Под кружком: звёзды, значок пропуска или «Скоро».
    // Подложка под подписью и звёздами — чтобы не сливались с разметкой дороги.
    const plate = (w: number, h: number) => {
      const pg = this.add.graphics();
      pg.fillStyle(0x1d130c, 0.78);
      pg.fillRoundedRect(-w / 2, r + 28 - h / 2, w, h, h / 2);
      c.add(pg);
    };
    if (state === 'soon') {
      const label = text(this, 0, r + 28, t('map_soon'), 28, '#c9a57a', false, { w: 200 });
      plate(Math.min(220, label.width * label.scaleX + 30), 40);
      c.add(label);
    } else if (state === 'skipped') {
      const k = this.add.graphics().setPosition(r * 0.72, -r * 0.72);
      k.fillStyle(C.bad, 1);
      k.fillCircle(0, 0, 24);
      drawIcon(k, 'skip', 30, 0xffffff);
      c.add(k);
    } else if (state !== 'locked') {
      const stars = p.stars[slot.num] ?? 0;
      plate(140, 48);
      const sg = this.add.graphics();
      for (let k = 0; k < 3; k++) drawStar(sg, (k - 1) * 40, r + 26 + (k === 1 ? 4 : 0), k === 1 ? 20 : 17, k < stars ? C.star : C.starEmpty);
      c.add(sg);
    }
    // «Можно улучшить»: пройден меньше чем на 3 звезды — зелёный значок со стрелкой вверх (такие уровни советует
    // «Где заработать»). У испытаний слева ключ — значок справа.
    if (state === 'passed' && (p.stars[slot.num] ?? 0) < 3) {
      const side = slot.challenge ? 1 : -1;
      const ig = this.add.graphics().setPosition(side * r * 0.74, -r * 0.74);
      ig.fillStyle(0x000000, 0.4);
      ig.fillCircle(0, 4, 24);
      ig.fillStyle(0x3f9a52, 1);
      ig.fillCircle(0, 0, 24);
      ig.lineStyle(4, 0xc8ffb0, 1);
      ig.strokeCircle(0, 0, 24);
      ig.fillStyle(0xffffff, 1);
      ig.fillTriangle(-11, 2, 11, 2, 0, -13);
      ig.fillRect(-4.5, 1, 9, 11);
      c.add(ig);
    }
    if (current) this.tweens.add({ targets: c, scale: 1.08, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    c.setData('num', slot.num).setData('state', state);
    this.addCulled(c, y - r - 60, y + r + 60);
  }

  // -------------------------------------------------------------------------
  // Прокрутка

  /** Двигает карту, не давая уехать за верх и низ: крайние кружки остаются между шапкой и «Играть». */
  private setMapY(y: number) {
    const { pos } = this.layout;
    const maxY = this.hudTop + 160 - pos[pos.length - 1].y;
    const minY = this.hudBottom - 160 - pos[0].y;
    const clamped = Phaser.Math.Clamp(y, minY, maxY);
    if (clamped !== y) this.velocity = 0;
    this.map.y = clamped;
    this.applyCull();
    this.updateWorld();
  }

  /** Показываем только то, что рядом с экраном (90 кружков и длинная дорога). */
  private applyCull() {
    const v = currentView(this);
    const top = v.y - this.map.y - 200;
    const bottom = v.y + v.h - this.map.y + 200;
    for (const it of this.culled) it.obj.setVisible(it.y1 >= top && it.y0 <= bottom);
  }

  /** Название мира в шапке — меняется, когда ворота мира пересекают середину экрана (10В.1). */
  private updateWorld() {
    const midY = (this.hudTop + this.hudBottom) / 2 - this.map.y;
    const k = this.layout.gates.filter((gy) => midY < gy).length;
    const id = WORLDS[Math.min(k, WORLDS.length - 1)].id;
    if (id !== this.shownWorld) {
      this.shownWorld = id;
      this.worldTitle.setText(tk(`world.${id}`));
      this.worldRibbon?.resize(Math.min(W - 160, this.worldTitle.displayWidth + 200), 92).setVisible(true);
      // Радио — в настроении мира, который сейчас посередине экрана (этап 10.4).
      setMusicMood(worldMood(id));
    }
  }

  private scrollBy(dy: number) {
    this.velocity = 0;
    const target = { y: this.map.y };
    this.tweens.add({ targets: target, y: this.map.y + dy, duration: 250, ease: 'Sine.easeOut', onUpdate: () => this.setMapY(target.y) });
  }

  private onDown(ptr: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) {
    if (over.length > 0) return; // нажали кнопку шапки, вкладку или подсказку
    if (ptr.worldY < this.hudTop - 60 || ptr.worldY > this.hudBottom + 110) return;
    this.velocity = 0;
    this.drag = { y0: ptr.worldY, map0: this.map.y, moved: false, lastY: ptr.worldY, lastT: this.time.now, v: 0 };
  }

  private onMove(ptr: Phaser.Input.Pointer) {
    const d = this.drag;
    if (!d || !ptr.isDown) return;
    if (Math.abs(ptr.worldY - d.y0) > 18) d.moved = true;
    if (!d.moved) return;
    const now = this.time.now;
    const dt = Math.max(1, now - d.lastT);
    d.v = d.v * 0.6 + ((ptr.worldY - d.lastY) / dt) * 0.4;
    d.lastY = ptr.worldY;
    d.lastT = now;
    this.setMapY(d.map0 + (ptr.worldY - d.y0));
  }

  private onUp(ptr: Phaser.Input.Pointer) {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.moved) {
      this.velocity = Phaser.Math.Clamp(d.v, -4, 4);
      return;
    }
    // Тап: кружок под пальцем.
    const lx = ptr.worldX;
    const ly = ptr.worldY - this.map.y;
    const car = this.carTap;
    if (car && Math.abs(lx - car.x) < car.w && Math.abs(ly - car.y) < car.h) {
      sfx.tap();
      showCarDone(this, 'garage', 90);
      return;
    }
    // Тап по воротам мира — что откроет следующий мир.
    const gate = this.layout.gates.findIndex((gy) => Math.abs(ly - (gy - 120)) < 200 && Math.abs(lx - this.gateX[this.layout.gates.indexOf(gy)]) < 260);
    if (gate >= 0) return this.gateInfo(gate);
    const hit = this.layout.pos.findIndex((q, i) => Math.hypot(q.x - lx, q.y - ly) <= this.nodeR(i + 1) + 24);
    if (hit < 0) return;
    const slot = SLOTS[hit];
    const state = nodeState(slot.num, !!slot.level, loadProgress());
    if (state === 'open' || state === 'passed' || state === 'skipped') this.play(slot.num);
    else {
      // Закрытый или «Скоро» — кружок вздрагивает.
      sfx.invalid();
      const c = this.culled.find((it) => (it.obj as Phaser.GameObjects.Container).getData?.('num') === slot.num)?.obj as Phaser.GameObjects.Container | undefined;
      if (c) this.tweens.add({ targets: c, x: c.x + 10, duration: 45, yoyo: true, repeat: 2 });
    }
  }

  /** Окно с заголовком, текстом (значки {star} и валюты) и «Понятно». */
  private showInfo(title: string, body: string) {
    sfx.tap();
    const m = new Modal(this, { w: 880, depth: 90 });
    m.title(title);
    const rt = richText(this, 0, 0, body, TYPE.body, C.textDim, false, m.inner, 4);
    m.add(rt, rt.height);
    m.buttons([new Button(this, 0, 0, { w: 420, h: 120, label: t('ok'), primary: true, onClick: () => m.close() })]);
    m.open();
  }

  /** Ворота: следующий мир откроется после последнего уровня этого (или его уровни ещё в работе). */
  private gateInfo(k: number) {
    const next = WORLDS[k + 1];
    const world = tk(`world.${next.id}`);
    const p = loadProgress();
    if (levelByNum(next.first) && next.first <= p.unlocked) return this.showInfo(world, t('gate_open', { world }));
    if (!levelByNum(next.first)) {
      // Уровней следующего мира ещё нет: прошёл последний уровень этого — «скоро», иначе — после какого откроется.
      const done = (p.stars[next.first - 1] ?? 0) > 0 || !!p.skipped[next.first - 1];
      return this.showInfo(world, done ? t('gate_coming', { world }) : t('gate_soon', { world, n: next.first - 1 }));
    }
    this.showInfo(world, t('gate_locked', { world, n: next.first - 1 }));
  }

  private play(num: number) {
    const index = LEVELS.findIndex((l) => l.id === num);
    if (index < 0) return;
    sfx.tap();
    this.scene.start('Game', { levelIndex: index });
  }

  // -------------------------------------------------------------------------
  // Обучение

  /**
   * Обучение (один раз): облачко над панелью вкладок и рука, которая показывает вкладки по очереди.
   * Закрывается тапом в любом месте.
   */
  private showTabsTip(barY: number) {
    if (!this.scene.isActive()) return;
    markTip('tabs');
    const c = this.add.container(0, 0).setDepth(80);
    const dim = this.add.rectangle(W / 2, barY, W * 4, 4000, 0x120a05, 0.45).setInteractive();
    // Облачко — над кнопкой «Играть» (не закрывает её); хвостик сбоку от кнопки, пунктиром к вкладкам.
    const label = uiText(this, W / 2, 0, t('tip_tabs'), { w: W - 320, lines: 2, size: TYPE.body, color: '#3a1d05' });
    const FACE = 104;
    const bw = Math.min(W - 80, label.width + 90 + FACE + 20);
    const bh = Math.max(label.height + 60, FACE + 24);
    const playTop = barY - 150 - 68;
    const bubbleY = playTop - 60 - bh / 2;
    label.setPosition(W / 2 + (FACE + 20) / 2, bubbleY);
    // Подсказку говорит енот-механик (этап 9.1).
    const face = faceImage(this, W / 2 - bw / 2 + 30 + FACE / 2, bubbleY + 4, FACE);
    let tailX = W / 2 + 300;
    let tipY = bubbleY + bh / 2 + 28;
    const g = this.add.graphics();
    // Картинками (10В.5) — облачко bubble, хвостик справа вниз; иначе бумажное в коде.
    const art = bubbleArt(this, W / 2, bubbleY, bw, bh, { flipX: true });
    if (art) {
      tailX = art.tip.x;
      tipY = art.tip.y;
    } else {
      g.fillStyle(0x000000, 0.3);
      g.fillRoundedRect(W / 2 - bw / 2 + 6, bubbleY - bh / 2 + 10, bw, bh, 28);
      g.fillStyle(C.paper, 1);
      g.fillRoundedRect(W / 2 - bw / 2, bubbleY - bh / 2, bw, bh, 28);
      g.fillTriangle(tailX - 24, bubbleY + bh / 2 - 2, tailX + 24, bubbleY + bh / 2 - 2, tailX, tipY);
    }
    g.fillStyle(C.paper, 0.9);
    for (let y = tipY + 16; y < barY - TAB_BAR_HALF - 10; y += 26) g.fillCircle(tailX, y, 6);
    const hand = this.add.image(0, 0, 'hand').setOrigin(HAND_TIP.x, HAND_TIP.y).setScale(0.75);
    c.add([dim, ...(art ? [art.plate] : []), g, face, label, hand]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 250 });
    // Рука по очереди «нажимает» на «Мастерскую», «Магазин» и «Профиль».
    const points = (['Workshop', 'Shop', 'Profile'] as Tab[]).map((k) => tabCenter(k, barY - 30));
    let i = 0;
    const step = () => {
      if (!hand.active) return;
      const pt = points[i++ % points.length];
      this.tweens.add({
        targets: hand,
        x: pt.x + 16,
        y: pt.y + 16,
        duration: i === 1 ? 0 : 420,
        ease: 'Sine.easeInOut',
        onComplete: () =>
          hand.active &&
          this.tweens.add({ targets: hand, scale: 0.64, duration: 130, yoyo: true, hold: 80, onComplete: () => this.time.delayedCall(300, step) }),
      });
    };
    step();
    dim.once('pointerup', () => {
      sfx.tap();
      this.tweens.killTweensOf(hand);
      this.tweens.add({ targets: c, alpha: 0, duration: 180, onComplete: () => c.destroy() });
    });
    // «Назад» на Android закрывает облачко, как тап.
    const offBack = pushBack(() => dim.emit('pointerup'));
    dim.once('pointerup', offBack);
    c.once(Phaser.GameObjects.Events.DESTROY, offBack);
  }
}
