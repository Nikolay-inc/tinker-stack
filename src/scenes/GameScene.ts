// Экран уровня: полки, заказ, ходы, анимации, подсказка, магнит, экраны «Готово!» и «Почти!».

import { orderEvent, orderWin } from '../orders';
import { shiftPick, shiftWin, type ShiftPick, type ShiftReward } from '../shift';
import { milestoneLabel } from '../ui/shiftPanel';
import Phaser from 'phaser';
import { duckMusic, setMusicMood, sfx, worldMood } from '../audio';
import { Account } from '../cloud/account';
import { markAccountAsked, shouldAskForAccount } from '../cloud/prompt';
import { SaveService } from '../save/SaveService';
import { openAuthDialog } from '../ui/AuthDialog';
import {
  apply,
  canPick,
  canStash,
  hasLocks,
  hasObstacle,
  hasQueue,
  isLocked,
  initialState,
  isDeadEnd,
  isWon,
  keyTargets,
  magnetCount,
  spareActions,
  magnetTargets,
  meaningfulMoves,
  moveCount,
  orderProgress,
  outOfMoves,
  paintOf,
  capOf,
  starsFor,
  topGroup,
  unstashCount,
} from '../core/game';
import { balance, boostersOf, earn, FREE_HINTS_PER_DAY, HINT_PRICE } from '../core/economy';
import { onLevelWin, rewardedReady, starterOfferAfterAlmost, starterOfferAfterWin } from '../monetization/index';
import { EXTRA_MOVES as AD_EXTRA_MOVES, extraMovesOffer } from '../monetization/rules';
import { interstitialThen, rewardedButton, rewardedRichButton } from '../ui/adButton';
import { showStarterOffer } from '../ui/storeUi';
import { buyHintNow, hintsFree, hintsLeft, spendHint } from '../hints';
import { showNotEnough } from '../ui/notEnough';
import { richText } from '../ui/currency';
import { SPARE_FROM_LEVEL } from '../core/workshopData';
import { easedLevel, easeStepFor } from '../core/ease';
import { pendingRules, rulesOfLevel } from '../rules';
import { newColors } from '../teach';
import { markTip, tipSeen } from '../tutorial';
import { takeNewDistrict } from '../district';
import { showNewDistrict } from '../ui/districtPanel';
import { RULES_CLOSED } from './RulesScene';
import { colorOf, isGrease, isHidden, isObstacle, isRusty, rankOf } from '../core/pieces';
import { hint, solvableFrom, solve, TOOL_STATES } from '../core/solver';
import type { Action, Effects, Level, OrderItem, State } from '../core/types';
import { allOrder } from '../core/level';
import { isChallenge, LEVELS, worldOfNum } from '../levels/index';
import { ART, checkLoaded, hasArt, queueArt, type RaccoonPose } from '../ui/art';
import { grantChallenge } from '../workshopStore';
import { showChallengeReward } from '../ui/workshopPanels';
import { shouldAskName } from '../profile';
import { showNameDialog } from '../ui/NameDialog';
import { FACE_TEX, faceImage, faceKey, myAvatar } from '../ui/raccoon';
import { logEvent, lossStreak, recordLoss, recordSkip, recordWin, startAttempt, type Reward } from '../storage';
import { iconObj } from '../ui/currency';
import { raccoonArt, raccoonBust, BUST_TEX } from '../ui/artRaccoon';
import { addBackground, Button, drawIcon, drawStar, HAND_TIP, PIECE_TEX, pieceKey, text } from '../ui/draw';
import { LOCKED_TINT, LockView } from '../ui/lockView';
import { PaintView } from '../ui/paintView';
import { NarrowView } from '../ui/narrowView';
import { addLevelBackground, addRack, clipboardTexture, gaugeArtR, gaugeFace, GAUGE_ART_D, type Plank } from '../ui/artLevel';
import { arrowStart, placePlaque } from '../ui/plaque';
import type { Rect } from '../ui/decorLayout';
import { buttonW, levelLayout, rowXs, SHELF_SLOPE, SHELF_TILT, slotPos, type BoardLayout, type LevelLayout } from '../ui/layout';
import { Modal } from '../ui/Modal';
import { dropResult, gestureOf, isDrag, shelfAt, type Box, type Pt } from '../ui/gesture';
import { t, tk } from '../i18n';
import { setFitted } from '../ui/UIText';
import { SPACE, TYPE } from '../ui/typo';
import { uiText } from '../ui/UIText';
import { stretchLayout, type LayoutBounds } from '../ui/viewport';
import { C, FONT, H, PIECE_COLORS, W } from '../ui/theme';
import { haptics } from '../haptics';
import { FxJob, syncErrors } from '../ui/fxJobs';
import { APP_BACK, APP_PAUSE, APP_RESUME } from '../lifecycle';
import { bubble as bubbleArt, plate, uiImage, uiOn } from '../ui/uiArt';

/** Сколько ходов добавляет «+5 ходов» на экране «Почти!». */
const EXTRA_MOVES = 5;
/** Незаметное облегчение с лимитом: +3 хода. */
const EASE_MOVES = 3;
/** После скольких поражений подряд — облегчение и «Пропустить уровень». */
const EASE_AFTER = 2;
const SKIP_AFTER = 4;
/** Притушенные детали, которые сейчас не взять (стоят за крайней группой). */
const BLOCKED_TINT = 0xb4aa9d;

type Img = Phaser.GameObjects.Image;
/** Номер «полки» лотка запасной полки в фоновых анимациях. */
const TRAY = -1;

interface OrderSlot {
  x: number;
  y: number;
  box: Phaser.GameObjects.Container;
  count: Phaser.GameObjects.Text;
  check: Phaser.GameObjects.Graphics;
}

/** Новинка в очереди обучения: подсветка (before), плашка с текстом или своим содержимым у цели at, после (after). */
interface Plaque {
  text?: string;
  build?: () => Phaser.GameObjects.Container;
  at?: { x: number; y: number };
  before?: () => void;
  after?: () => void;
}

/** Порядок новинок на уровне: сначала главная по смыслу (механика, лимит ходов), потом остальные. */
const INTRO_ORDER = ['narrow', 'paint', 'grease', 'queue', 'lock', 'box', 'rust', 'magnet', 'limit', 'drag', 'shelf', 'positions', 'color'];
/** Притушить ржавую деталь, которую нельзя взять (светлее, чем обычную закрытую). */
const RUSTY_TINT = 0xd6c8ba;

export class GameScene extends Phaser.Scene {
  private levelIndex = 0;
  private level!: Level;
  private state!: State;
  private history: State[] = [];
  /** Текущий лимит ходов (с облегчением и «+5»); null — без лимита. */
  private limit: number | null = null;
  /** Лимит для звёзд: с облегчением, но без «+5 ходов». */
  private starLimit: number | null = null;
  /** Сколько раз за попытку взято «+5 ходов»: первый — бесплатно, второй — за ролик (этап 11.1). */
  private extraUsed = 0;
  private ease: 'step1' | 'step2' | 'shelf' | 'moves' | null = null;
  /** Повтор уровня («Заново» или после поражения): без карточки цели — бланк коротко подсвечивается, играть сразу. */
  private retry = false;
  /** Бланк заказа (планшет с зажимом). */
  private ticket?: Phaser.GameObjects.Container;
  /** Превью следующего бланка очереди на заказ-наряде (этап 8.3). */
  private nextPreview: Phaser.GameObjects.Container | null = null;
  /** Какой бланк очереди нарисован: состояние переключается сразу, бланк — после анимации доставки. */
  private shownForm = 0;
  /** Карточка цели: пока открыта, ходить нельзя. */
  private goalCard?: Modal;
  /** Счётчик ходов (манометр) — пульсирует, когда уровень знакомит с лимитом. */
  private gauge!: Phaser.GameObjects.Container;
  /** Плашки новинок: показываются по одной, каждая исчезает после первого касания. */
  private plaques: Plaque[] = [];
  private plaqueC?: Phaser.GameObjects.Container;
  /** Первое слияние на уровне знакомства со слиянием — замедлено. */
  private slowMerge = false;
  /** Последнее действие игрока (для помощи на уровне знакомства после 10 с без хода). */
  private lastActive = 0;
  /** Награда последней победы — для окна «Заказ готов!». */
  private reward: Reward = { coins: 0, bolts: 0, kind: 'first' };
  /** Награда испытания этой победы (выдана в win, окно — после окна победы). */
  private challengeGift: { road: string | null; coins: number } | null = null;
  private undos = 0;
  private attempt = 0;
  private startTime = 0;
  private ended = false;
  /** Уже уходим из окна победы (межуровневая реклама или переход) — повторные нажатия не считаются. */
  private leaving = false;
  /** Фоновые анимации (src/ui/fxJobs.ts): ввод не блокируют, при касании их полки — мгновенно до конца. */
  private jobs: FxJob[] = [];
  /** По модели ходить больше нельзя: заказ собран, кончились ходы или тупик — окно покажет idle(), когда всё долетит. */
  private over = false;
  /** Всё долетело, пока было открыто окно: idle() — когда его закроют. */
  private idlePending = false;
  /** Детали, которые модель уже отдала в заказ, а на экране они ещё летят (бланк показывает их как несобранные). */
  private landing: { form: number; idx: number }[] = [];
  /** Идёт ли анимация — обучение ждёт, пока всё встанет на места. Ходам не мешает. */
  private get busy() {
    return this.jobs.length > 0;
  }
  private selected: number | null = null;
  private magnetArmed = false;
  /** Ключ взят в руку: следующий тап по полке с ржавчиной снимает её. */
  private keyArmed = false;
  /** Выбрано отложенное место запасной полки: следующий тап по полке возвращает группу. */
  private spareSel: number | null = null;
  private keyBtn?: Button;
  /** Положение, за подсказку из которого уже заплачено: повторное нажатие без хода — бесплатно. */
  private hintPaidAt: State | null = null;
  /** Лоток запасной полки в нижнем ряду: места (по 1 группе), их содержимое и подсветка. */
  private tray?: { x: number; y: number; w: number; h: number; cells: { x: number; y: number; w: number }[]; content: Phaser.GameObjects.Container; hl: Phaser.GameObjects.Graphics };
  /** Над лотком ли сейчас перетаскиваемая группа. */
  private dragTray = false;

  private layout!: BoardLayout;
  /** Раскладка экрана уровня (levelLayout): шапка, бланк и спидометр, стеллаж, кнопки. */
  private L!: LevelLayout;
  private pieceScale = 1;
  private pieces: Img[][] = [];
  /** Доски полок — пружинят от приземления деталей. */
  private shelfG: Plank[] = [];
  private shelfX: number[] = [];
  private hlG: Phaser.GameObjects.Graphics[] = [];
  /** Замки на полках (этап 8.2): цепь и висячий замок; null — полка открыта. */
  private lockViews: (LockView | null)[] = [];
  /** Покрасочные камеры по полкам (этап 10.2): не меняются за уровень. */
  private paintViews: (PaintView | null)[] = [];
  private narrowViews: (NarrowView | null)[] = [];
  private orderSlots: OrderSlot[] = [];
  private movesText!: Phaser.GameObjects.Text;
  private movesLabel!: Phaser.GameObjects.Text;
  private movesBadge!: Phaser.GameObjects.Container;
  private needle!: Phaser.GameObjects.Graphics;
  private undoBtn!: Button;
  private hintBtn!: Button;
  private magnetBtn?: Button;
  private hand!: Img;
  private handToken = 0;
  /** Нажатие на полку: тап или перетаскивание (src/ui/gesture.ts). */
  private press: {
    shelf: number;
    down: Pt;
    /** Группу подняли этим нажатием (до него ничего не было выбрано). */
    liftedOnDown: boolean;
    magnet: boolean;
    dragging: boolean;
    /** Перетаскивать нечего (пустая полка, некуда положить). */
    noDrag: boolean;
    /** Детали группы и их положение «в руке» до сдвига пальца. */
    group: { img: Img; x: number; y: number }[];
  } | null = null;
  /** С какой полки сейчас тянут группу (остальные, куда нельзя положить, притушены). */
  private dimFrom: number | null = null;
  /** Над какой полкой сейчас перетаскиваемая группа (−1 — мимо). */
  private dragHover = -1;
  /** Каким способом сделан следующий ход — для лога. */
  private moveMethod: 'tap' | 'drag' = 'tap';
  /** Объекты наглядной подсказки (стрелки, «призраки», свечение) и их анимации. */
  private guide: Phaser.GameObjects.GameObject[] = [];
  private guideTweens: Phaser.Tweens.Tween[] = [];
  private toast?: Phaser.GameObjects.Text;
  private toastFace?: Phaser.GameObjects.Image;
  /** Заказ дня (этап 9.3): уровень-перестановка вместо LEVELS[levelIndex]; null — обычный уровень. */
  private daily: ShiftPick | null = null;
  private shiftReward: ShiftReward | null = null;
  /** Подсказка в этой попытке (заказ «без подсказок») и заказы клиентов, выполненные победой. */
  private hintUsed = false;
  /** Номер уровня в логе: у заказа дня — 0 (статистика уровней его не считает). */
  private get logId() {
    return this.daily ? 0 : this.level.id;
  }
  private overlay?: Modal;
  private overlayTitle?: Phaser.GameObjects.Text;
  /** Границы раскладки по высоте (растянуты на высоком экране). */
  private bounds: LayoutBounds = { top: 0, bottom: H };
  /** Нижний ряд кнопок — у низа безопасной зоны. */
  private get btnY() {
    return this.L.btnY;
  }
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private dust!: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor() {
    super('Game');
  }

  init(data: { levelIndex?: number; retry?: boolean; daily?: boolean }) {
    this.levelIndex = Phaser.Math.Clamp(data.levelIndex ?? 0, 0, LEVELS.length - 1);
    this.retry = !!data.retry;
    // Заказ дня (этап 9.3): «Заново» (retry) остаётся в заказе дня, новый запуск без флага — обычный уровень.
    if (data.daily) this.daily = shiftPick();
    else if (!data.retry) this.daily = null;
  }

  /** Фон уровня своего мира (этап 10Б.1) грузится здесь, а не на экране загрузки; не загрузился — графика в коде. */
  preload() {
    const level = this.daily ? this.daily.level : LEVELS[this.levelIndex];
    const queued = queueArt(this, [ART.levelBg(worldOfNum(level.id).id)]);
    if (queued.length) this.load.once('complete', () => checkLoaded(this, queued));
  }

  create() {
    this.level = this.daily ? this.daily.level : LEVELS[this.levelIndex];
    setMusicMood(worldMood(worldOfNum(this.level.id).id));
    this.hintUsed = false;
    // У заказа дня нет серии поражений и облегчения (раскладка своя).
    const streak = this.daily ? 0 : lossStreak(this.level.id);
    // Незаметное облегчение при серии поражений: шаги заранее посчитаны (npm run ease, поле ease в JSON);
    // у уровня без них (например, из редактора) — по-старому: +1 пустая полка или +3 хода.
    const step = easeStepFor(streak);
    // Бустеры из мастерской («Инструменты»): заряды магнита — где магнит есть, запасная полка — после обучения,
    // ключ — только на уровне с ржавчиной.
    const own = boostersOf(SaveService.load().economy);
    const boosters = { magnets: own.magnets, spare: this.level.id >= SPARE_FROM_LEVEL ? own.spare : 0, keys: own.keys };
    if (step !== null && this.level.ease) {
      const eased = easedLevel(this.level, step);
      this.ease = step === 0 ? 'step1' : 'step2';
      this.state = initialState(eased, { boosters });
      this.limit = eased.moves;
    } else {
      this.ease = streak >= EASE_AFTER ? (this.level.moves === null ? 'shelf' : 'moves') : null;
      this.state = initialState(this.level, { extraShelves: this.ease === 'shelf' ? 1 : 0, boosters });
      this.limit = this.level.moves === null ? null : this.level.moves + (this.ease === 'moves' ? EASE_MOVES : 0);
    }
    if (!this.state.shelves.some(hasObstacle) && !hasLocks(this.state)) this.state = { ...this.state, keys: 0 };
    this.starLimit = this.limit;
    this.history = [];
    this.extraUsed = 0;
    this.undos = 0;
    this.ended = false;
    this.leaving = false;
    this.jobs = [];
    this.over = false;
    this.idlePending = false;
    this.landing = [];
    this.selected = null;
    this.magnetArmed = false;
    this.keyArmed = false;
    this.spareSel = null;
    this.dragTray = false;
    this.hintPaidAt = null;
    this.overlay = undefined;
    this.toast = undefined;
    this.toastFace = undefined;
    this.guide = [];
    this.guideTweens = [];
    this.attempt = this.daily ? 1 : startAttempt(this.level.id);
    this.startTime = Date.now();
    if (this.ease) {
      const added = this.ease === 'moves' ? EASE_MOVES : this.ease === 'shelf' ? 1 : (this.limit ?? 0) - (this.level.moves ?? 0);
      logEvent({ ev: 'auto_ease', level: this.logId, attempt: this.attempt, ease: this.ease, added, streak });
    }

    // Высокий экран: шапка — к верху безопасной зоны, кнопки — к низу; поле остаётся по центру.
    // restart: false — при смене размера посреди уровня позиция не теряется, камера просто уменьшает раскладку.
    this.bounds = stretchLayout(this, 200, { restart: false });
    this.L = levelLayout(this.state.shelves.length, this.bounds);
    // Декор стены — рядом со стеллажом, не задевая шапку, бланк и кнопки.
    const L = this.L;
    // Рисованный фон мира (этап 10Б.2); нет картинки — гараж в коде.
    if (!addLevelBackground(this, worldOfNum(this.level.id).id)) {
      addBackground(this, {
        field: () => ({ left: L.board.rackLeft, right: L.board.rackRight + L.board.pull }),
        avoid: () => [
          { x: -W, y: L.hudY - 70, w: W * 3, h: 140 },
          { x: -W, y: L.band.top, w: W * 3, h: L.band.bottom - L.band.top },
          { x: -W, y: L.btnTop, w: W * 3, h: 300 },
        ],
        decorTop: L.band.bottom + 60,
      });
    }
    this.cameras.main.fadeIn(220, 34, 21, 13);
    this.buildHud();
    this.buildOrder();
    this.buildBoard();
    this.buildButtons();

    this.sparks = this.add.particles(0, 0, 'spark', {
      speed: { min: 260, max: 720 },
      lifespan: { min: 380, max: 750 },
      scale: { start: 1.6, end: 0 },
      rotate: { min: 0, max: 360 },
      gravityY: 900,
      emitting: false,
    });
    this.sparks.setDepth(60);
    this.dust = this.add.particles(0, 0, 'dot', {
      speed: { min: 40, max: 160 },
      angle: { min: 200, max: 340 },
      lifespan: 380,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.55, end: 0 },
      tint: 0xd8b48a,
      emitting: false,
    });
    this.dust.setDepth(25);

    this.hand = this.add.image(0, 0, 'hand').setOrigin(HAND_TIP.x, HAND_TIP.y).setDepth(90).setVisible(false).setScale(0.8);

    this.press = null;
    this.dimFrom = null;
    this.dragHover = -1;
    this.input.on('pointermove', this.onPointerMove, this);
    this.input.on('pointerup', this.onRelease, this);
    this.input.on('pointerupoutside', this.onRelease, this);
    // Приложение свернули — время попытки стоит; «Назад» на Android — на трассу, как кнопка «Меню» (этап 10А.2).
    let pausedAt = 0;
    const onPause = () => (pausedAt = Date.now());
    const onResume = () => {
      if (pausedAt) this.startTime += Date.now() - pausedAt;
      pausedAt = 0;
    };
    const onBack = () => this.goMenu();
    this.game.events.on(APP_PAUSE, onPause);
    this.game.events.on(APP_RESUME, onResume);
    this.game.events.on(APP_BACK, onBack);
    this.events.once('shutdown', () => {
      this.game.events.off(APP_PAUSE, onPause);
      this.game.events.off(APP_RESUME, onResume);
      this.game.events.off(APP_BACK, onBack);
      this.input.off('pointermove', this.onPointerMove, this);
      this.input.off('pointerup', this.onRelease, this);
      this.input.off('pointerupoutside', this.onRelease, this);
      if (!this.ended) logEvent({ ev: 'abandon', level: this.logId, attempt: this.attempt, ms: Date.now() - this.startTime, moves: this.state.moves, undos: this.undos });
      this.tweens.killAll();
    });

    this.refreshHud();
    this.goalCard = undefined;
    this.plaques = [];
    this.plaqueC = undefined;
    this.slowMerge = false;
    this.normalSpeed();
    // Новая механика — сначала карточка правил; потом карточка цели (ходы — после «Старт»), потом рука-обучение.
    this.time.delayedCall(450, () => this.beginLevel());
    if (streak >= EASE_AFTER) this.hintBtn.pulse(true);
  }

  // -------------------------------------------------------------------------
  // Построение экрана

  private buildHud() {
    const top = this.L.hudY;
    new Button(this, 90, top, { w: 120, h: 120, icon: 'menu', onClick: () => this.goMenu() });
    new Button(this, W - 90, top, { w: 120, h: 120, icon: 'restart', onClick: () => this.restartLevel() });
    if (this.daily) {
      text(this, W / 2, top - 22, t('shift_level_title'), 58, C.text, true, { w: W - 360 });
      text(this, W / 2, top + 36, tk(`world.${this.daily.world}`), 34, C.textDim, false, { w: W - 360 }).setShadow(0, 2, '#000', 6, true, true);
    } else {
      text(this, W / 2, top - 22, t('level_title', { n: this.level.id }), 58, C.text, true, { w: W - 360 });
      text(this, W / 2, top + 36, tk(`level.${this.level.id}`), 34, C.textDim, false, { w: W - 360 }).setShadow(0, 2, '#000', 6, true, true);
    }

    // Счётчик ходов — манометр: стрелка показывает, сколько ходов осталось, цифра — точно.
    const c = this.add.container(this.L.gauge.x, this.L.gauge.y).setScale(this.L.gauge.scale);
    this.gauge = c;
    if (this.buildArtGauge(c)) return;
    const g = this.add.graphics();
    const R = 104;
    g.fillStyle(0x000000, 0.35);
    g.fillCircle(5, 10, R);
    g.fillStyle(0x2d2a26, 1);
    g.fillCircle(0, 0, R);
    g.fillStyle(0x8a9096, 1);
    g.fillCircle(0, 0, R - 8);
    g.fillStyle(0xf3e8cc, 1);
    g.fillCircle(0, 0, R - 16);
    // Шкала 270° и красная зона «мало ходов».
    const a0 = Phaser.Math.DegToRad(135);
    const sweep = Phaser.Math.DegToRad(270);
    g.lineStyle(12, 0xc8402e, 1);
    g.beginPath();
    g.arc(0, 0, R - 30, a0, a0 + sweep * 0.2, false);
    g.strokePath();
    for (let k = 0; k <= 10; k++) {
      const a = a0 + (sweep * k) / 10;
      g.lineStyle(k % 5 ? 3 : 5, 0x3a2a1c, 1);
      g.lineBetween(Math.cos(a) * (R - 24), Math.sin(a) * (R - 24), Math.cos(a) * (R - 38), Math.sin(a) * (R - 38));
    }
    this.needle = this.add.graphics();
    this.needle.fillStyle(0xb3261e, 1);
    this.needle.fillTriangle(-5, 0, 5, 0, 0, -(R - 30));
    this.needle.fillStyle(0x2d2a26, 1);
    this.needle.fillCircle(0, 0, 11);
    this.needle.setRotation(a0 + Math.PI / 2);
    // Число и подпись «ходов» — внутри шкалы (лицевой круг R − 16).
    this.movesText = this.add.text(0, 30, '', { fontFamily: FONT, fontSize: '46px', color: '#3a1d05' }).setOrigin(0.5);
    this.movesLabel = this.gaugeLabel(R);
    // Стекло с бликом.
    const glass = this.add.graphics();
    glass.fillStyle(0xffffff, 0.16);
    glass.fillEllipse(-26, -40, 90, 44);
    c.add([g, this.needle, this.movesText, this.movesLabel, glass]);
    this.movesBadge = c;
  }

  /**
   * Подпись «ходов» — под спидометром, а не на шкале: на шкале она была ~14 на экране (после аудита сборки 65), здесь —
   * не мельче 34 (спидометр на 7–8 полках ужат, шрифт растёт обратно).
   */
  private gaugeLabel(r: number) {
    const k = this.L.gauge.scale;
    return this.add
      .text(0, r + Math.ceil(24 / k), '', { fontFamily: FONT, fontSize: `${Math.ceil(35 / k)}px`, color: '#fff4dc' })
      .setOrigin(0.5)
      .setShadow(0, 2, '#1a0e06', 6, true, true);
  }

  /**
   * Спидометр картинкой (этап 10Б.2): циферблат без нарисованной стрелки, своя стрелка, число под ней.
   * Нет картинки — false (манометр в коде).
   */
  private buildArtGauge(c: Phaser.GameObjects.Container): boolean {
    const face = gaugeFace(this);
    if (!face) return false;
    const R = gaugeArtR();
    const shadow = this.add.graphics();
    shadow.fillStyle(0x000000, 0.35);
    shadow.fillCircle(5, 10, GAUGE_ART_D / 2 - 6);
    const dial = this.add.image(0, 0, face);
    dial.setScale(GAUGE_ART_D / dial.width);
    // Стрелка как на картинке: тонкая красная, тёмный хвостик, ступица с красной точкой.
    this.needle = this.add.graphics();
    this.needle.fillStyle(0x7a1a10, 1);
    this.needle.fillTriangle(-4, 0, 4, 0, 0, -(R - 6));
    this.needle.fillStyle(0xd23a24, 1);
    this.needle.fillTriangle(-2.5, 0, 2.5, 0, 0, -(R - 8));
    this.needle.fillStyle(0x1e1b19, 1);
    this.needle.fillRoundedRect(-4, 0, 8, 16, 3);
    this.needle.fillCircle(0, 0, 11);
    this.needle.fillStyle(0xd23a24, 1);
    this.needle.fillCircle(0, 0, 6);
    this.needle.setRotation(Phaser.Math.DegToRad(135) + Math.PI / 2);
    this.movesText = this.add.text(0, R * 0.42, '', { fontFamily: FONT, fontSize: '46px', color: '#3a1d05' }).setOrigin(0.5);
    this.movesLabel = this.gaugeLabel(GAUGE_ART_D / 2);
    c.add([shadow, dial, this.needle, this.movesText, this.movesLabel]);
    this.movesBadge = c;
    return true;
  }

  /** Позиции нарисованного бланка: без очереди — весь заказ уровня. */
  private formItems(): OrderItem[] {
    return hasQueue(this.state) ? this.state.forms[this.shownForm] : this.level.order;
  }

  /** Сколько ещё нужно по позиции нарисованного бланка (уже пройденный бланк — собран целиком). */
  private shownNeed(i: number): number {
    const flying = this.landing.filter((l) => l.form === this.shownForm && l.idx === i).length;
    return (this.shownForm < (this.state.form ?? 0) ? 0 : this.state.need[i]) + flying;
  }

  /** Нарисовать бланк form (по умолчанию — текущий по модели). */
  private buildOrder(form = this.state.form ?? 0) {
    this.shownForm = form;
    const items = this.formItems();
    const queue = hasQueue(this.state);
    const next = queue ? this.state.forms[form + 1] : undefined;
    const w = 640;
    const h = 260;
    // Заказ-наряд на планшете с зажимом (очередь — бланк пересобирается на каждый следующий).
    if (this.ticket?.active) {
      this.tweens.killTweensOf(this.ticket);
      this.ticket.destroy();
    }
    this.nextPreview = null;
    const ticket = this.add.container(this.L.ticket.x, this.L.ticket.y).setAngle(-1.2).setScale(this.L.ticket.scale);
    this.ticket = ticket;
    // Планшет картинкой (этап 10Б.2): верх листа с зажимом, низ плавно обрезан; нет картинки — планшет в коде.
    const board = clipboardTexture(this, w, h + 56);
    if (board) ticket.add(this.add.image(0, -h / 2 - 36, board.key).setOrigin(0.5, 0));
    else {
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.35);
      g.fillRoundedRect(-w / 2 + 8, -h / 2 + 14, w, h, 18);
      g.fillStyle(0x6b4a2c, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 18);
      g.fillStyle(0x84603c, 1);
      g.fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 12, 15);
      g.fillStyle(C.paper, 1);
      g.fillRect(-w / 2 + 22, -h / 2 + 26, w - 44, h - 46);
      g.lineStyle(2, 0xc9ae80, 0.6);
      for (let y = -h / 2 + 84; y < h / 2 - 24; y += 42) g.lineBetween(-w / 2 + 36, y, w / 2 - 36, y);
      // Металлический зажим.
      g.fillStyle(0x6f757b, 1);
      g.fillRoundedRect(-90, -h / 2 - 16, 180, 44, 10);
      g.fillStyle(0xd6dadd, 1);
      g.fillRoundedRect(-84, -h / 2 - 12, 168, 18, 8);
      g.fillStyle(0x2d2a26, 1);
      g.fillCircle(-60, -h / 2 + 6, 6);
      g.fillCircle(60, -h / 2 + 6, 6);
      ticket.add(g);
    }
    const title = queue ? t('order_title_n', { n: form + 1, total: this.state.forms.length }) : t('order_title');
    // На планшете-картинке середину верха занимает зажим — заголовок слева на листе, мельче.
    // Надписи на бланке — не мельче 34 на экране (после аудита сборки 65): планшет на 7–8 полках ужат (scale 0,65),
    // шрифт растёт обратно. Не влезает «ЗАКАЗ-НАРЯД» — в очереди остаётся только номер бланка «1/2», иначе без заголовка.
    const k = this.L.ticket.scale;
    const ts = Math.ceil(35 / k);
    const tx = board ? -w / 2 + 44 : -w / 2 + 40;
    const tw = board ? w / 2 - 150 : w - 260;
    const tt = this.add.text(tx, board ? -h / 2 + 62 : -h / 2 + 36, title, { fontFamily: FONT, fontSize: `${ts}px`, color: C.ink });
    if (tt.width > tw) {
      if (queue) tt.setText(`${form + 1}/${this.state.forms.length}`);
      else tt.setVisible(false);
    }
    if (board) tt.setOrigin(0, 0.5);
    ticket.add(tt);
    this.tweens.add({ targets: ticket, angle: 0.6, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Следующий бланк — справа за чертой, мельче и бледнее: виден, но собирается только текущий.
    const side = next ? 210 : 0;
    if (next) {
      const pv = this.add.container(w / 2 - side / 2 - 14, 4);
      const line = this.add.graphics();
      line.lineStyle(3, 0xb89a68, 0.9);
      for (let y = -h / 2 + 40; y < h / 2 - 30; y += 18) line.lineBetween(-side / 2 + 4, y, -side / 2 + 4, y + 9);
      pv.add(line);
      const ps = Math.ceil(35 / k);
      pv.add(setFitted(this.add.text(10, -82, '', { fontFamily: FONT, fontSize: `${ps}px`, color: '#8a6a40' }).setOrigin(0.5), t('order_next'), { w: side - 20, size: ps }));
      const nStep = Math.min(92, (side - 40) / next.length);
      next.forEach((o, i) => {
        const x = 10 + (i - (next.length - 1) / 2) * nStep;
        pv.add(this.add.image(x, 8, pieceKey(o.piece)).setScale(74 / PIECE_TEX).setAlpha(0.7));
        if (o.count > 1) pv.add(this.add.text(x + 30, 40, `×${o.count}`, { fontFamily: FONT, fontSize: `${ps}px`, color: '#8a6a40' }).setOrigin(0.5));
      });
      const more = this.state.forms.length - form - 2;
      if (more > 0) pv.add(setFitted(this.add.text(10, 78, '', { fontFamily: FONT, fontSize: `${ps}px`, color: '#8a6a40' }).setOrigin(0.5), t('order_more', { n: more }), { w: side - 20, size: ps }));
      ticket.add(pv);
      this.nextPreview = pv;
    }

    const step = Math.min(190, (w - 80 - side) / items.length);
    this.orderSlots = items.map((o, i) => {
      const lx = (i - (items.length - 1) / 2) * step - side / 2;
      const ly = 26;
      const box = this.add.container(lx, ly);
      const icon = this.add.image(0, -8, pieceKey(o.piece)).setScale(118 / PIECE_TEX);
      const count = this.add.text(54, 42, '', { fontFamily: FONT, fontSize: `${Math.max(38, Math.ceil(35 / k))}px`, color: C.ink }).setOrigin(0.5);
      const check = this.add.graphics();
      check.fillStyle(C.good, 1);
      check.fillCircle(0, 0, 34);
      check.lineStyle(9, 0xffffff, 1);
      check.beginPath();
      check.moveTo(-15, 0);
      check.lineTo(-4, 12);
      check.lineTo(17, -12);
      check.strokePath();
      check.setPosition(44, 34).setVisible(false);
      box.add([icon, count, check]);
      ticket.add(box);
      // Позиция в координатах экрана (для полёта детали).
      const m = ticket.getWorldTransformMatrix();
      const p = m.transformPoint(lx, ly - 8);
      return { x: p.x, y: p.y, box, count, check };
    });
    this.refreshOrder(false);
  }

  private buildBoard() {
    this.layout = this.L.board;
    this.pieceScale = this.layout.piece / PIECE_TEX;
    this.shelfG = [];
    this.hlG = [];
    this.lockViews = [];
    const L = this.layout;
    // Стеллаж: стальные стойки и полки картинками (этап 10Б.2) или фанера и доски в коде.
    this.shelfG = addRack(this, L, 0);
    this.shelfX = this.shelfG.map((g) => g.x);
    this.paintViews = L.shelves.map((box, i) => {
      const c = paintOf(this.state, i);
      return c >= 0 ? new PaintView(this, box, L.piece, c) : null;
    });
    // Узкая полка (этап 10.3): правую половину доски занимает ящик с инструментом.
    this.narrowViews = L.shelves.map((_, i) => (this.state.narrow?.[i] ? new NarrowView(this, L, i) : null));
    L.shelves.forEach((box, i) => {
      this.hlG.push(this.add.graphics().setDepth(2));
      // Нажимать можно по всему ряду, включая место справа, куда выдвигается группа.
      const x0 = box.left - 10;
      const x1 = box.right + L.pull + 40;
      const zone = this.add.zone((x0 + x1) / 2, box.baseY - box.rowH / 2 + 12, x1 - x0, box.rowH).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', (ptr: Phaser.Input.Pointer) => this.onPress(i, ptr));
    });
    this.buildPieces();
  }

  /** Центр детали k на полке i. */
  private slot(i: number, k: number) {
    return slotPos(this.layout, i, k);
  }

  private buildPieces(popShelves?: Set<number>) {
    for (const col of this.pieces) for (const s of col) s.destroy();
    this.pieces = this.state.shelves.map((shelf, i) =>
      shelf.split('').map((p, k) => {
        const pos = this.slot(i, k);
        const img = this.add.image(pos.x, pos.y, pieceKey(p)).setScale(this.pieceScale).setDepth(10 + k).setRotation(SHELF_TILT);
        if (popShelves?.has(i)) {
          img.setScale(this.pieceScale * 0.6).setAlpha(0.3);
          this.tweens.add({ targets: img, scale: this.pieceScale, alpha: 1, duration: 220, delay: k * 30, ease: 'Back.easeOut' });
        }
        return img;
      }),
    );
    this.renderLocks();
    this.refreshAccess();
  }

  /** Замки по состоянию: появились (отмена) — нарисовать, открылись — убрать, число — обновить. */
  private renderLocks() {
    this.layout.shelves.forEach((box, i) => {
      const n = this.state.locks[i] ?? 0;
      const v = this.lockViews[i];
      if (n > 0 && !v) this.lockViews[i] = new LockView(this, box, this.layout.piece, n);
      else if (n === 0 && v) {
        v.destroy();
        this.lockViews[i] = null;
      } else if (v && v.label.text !== String(n)) v.label.setText(String(n));
    });
  }

  /** Собрано колесо: замки подпрыгивают и показывают, сколько осталось; открытые падают вместе с цепью. */
  private animateLocks(fx: NonNullable<Effects['locks']>) {
    for (const i of fx.shelves) {
      const v = this.lockViews[i];
      if (!v) continue;
      if (fx.opened.includes(i)) {
        this.lockViews[i] = null;
        this.sparks.setParticleTint(0xe8b64a);
        this.sparks.explode(16, v.x, v.y);
        this.sparks.setParticleTint(0xffffff);
        sfx.unlock();
        v.open();
        this.wobbleShelf(i);
      } else {
        v.setCount(this.state.locks[i]);
        sfx.tap();
      }
    }
    this.refreshAccess();
  }

  /**
   * Что можно взять: крайняя правая группа на каждой полке — яркая, детали за ней притушены.
   * Так видно без слов, что брать можно только с открытого края.
   */
  private refreshAccess() {
    this.pieces.forEach((col, i) => {
      const g = topGroup(this.state.shelves[i]);
      const free = g ? g.count : 0;
      const locked = isLocked(this.state, i);
      col.forEach((img, k) => {
        if (!img.active) return;
        if (locked) return void img.setTint(LOCKED_TINT);
        // Ржавую деталь притушиваем слабее: её цвет должен оставаться узнаваемым (замок на ней и так говорит «не взять»).
        const p = this.state.shelves[i][k];
        if (k < col.length - free) img.setTint(p && isObstacle(p) ? RUSTY_TINT : BLOCKED_TINT);
        else img.clearTint();
      });
    });
  }

  /** Нижние кнопки — ряд по центру по их числу (2–5: магнит, ключ, лоток запасной полки); тень на полу у каждой своя. */
  private buildButtons() {
    const y = this.btnY;
    const items: ('undo' | 'hint' | 'magnet' | 'key' | 'spare')[] = ['undo', 'hint'];
    if (this.level.magnet) items.push('magnet');
    if (this.state.keys > 0) items.push('key');
    if (this.state.spare.length) items.push('spare');
    const bw = buttonW(items.length);
    // Лоток с двумя местами шире кнопки — деталь в нём должна быть узнаваемой.
    const trayW = this.state.spare.length > 1 ? Math.round(bw * 1.5) : bw;
    const widths = items.map((id) => (id === 'spare' ? trayW : bw));
    const xs = rowXs(widths);
    const capW = Math.min(300, (xs.length > 1 ? xs[1] - xs[0] : 340) - 16);
    const shadows = this.add.graphics();
    const caption = (x: number, s: string, w = capW) => text(this, x, y + 100, s, 34, C.textDim, false, { w, lines: 1 });
    // Иконки-картинки на стальных плашках (этап 10Б.2), «Подсказка» — жёлтая; нет картинок — деревянные кнопки.
    const add = (x: number, icon: 'undo' | 'bulb' | 'magnet' | 'wrench', label: string, onClick: () => void, primary = false, art?: string) => {
      shadows.fillStyle(0x0a0806, 0.35);
      shadows.fillEllipse(x, y + 80, bw + 20, 46);
      caption(x, label);
      return new Button(this, x, y, { w: bw, h: 150, icon, primary, art, onClick });
    };
    this.magnetBtn = undefined;
    this.keyBtn = undefined;
    this.tray = undefined;
    items.forEach((id, i) => {
      const x = xs[i];
      if (id === 'undo') this.undoBtn = add(x, 'undo', t('btn_undo'), () => this.undo(), false, ART.ui.undo);
      else if (id === 'hint') this.hintBtn = add(x, 'bulb', t('btn_hint'), () => this.onHint(), true, ART.ui.hint);
      else if (id === 'magnet') this.magnetBtn = add(x, 'magnet', t('btn_magnet'), () => this.onMagnet(), false, ART.magnet);
      else if (id === 'key') this.keyBtn = add(x, 'wrench', t('btn_key'), () => this.onKey(), false, ART.ui.wrench);
      else {
        shadows.fillStyle(0x0a0806, 0.35);
        shadows.fillEllipse(x, y + 80, trayW + 20, 46);
        caption(x, t('btn_spare'), trayW + 10);
        this.buildTray(x, y, trayW, 150);
      }
    });
  }

  /** Лоток запасной полки: деревянный ящик с местами по числу прокачки, в месте — деталь группы и «×N». */
  private buildTray(x: number, y: number, w: number, h: number) {
    const n = this.state.spare.length;
    const g = this.add.graphics();
    // Картинками (10В.5) — лоток на стальной плашке button_steel, места — ячейки slot.
    const art = uiOn(this, 'buttonSteel') && uiOn(this, 'slot');
    if (art) plate(this, 'buttonSteel', x, y + 4, w, h * 1.12);
    else {
      g.fillStyle(0x000000, 0.3);
      g.fillRoundedRect(x - w / 2 + 2, y - h / 2 + 10, w, h, 36);
      g.fillStyle(0x3b2414, 1);
      g.fillRoundedRect(x - w / 2, y - h / 2 + 6, w, h, 36);
      g.fillStyle(0x6b4425, 1);
      g.fillRoundedRect(x - w / 2, y - h / 2, w, h - 4, 36);
    }
    const pad = 12;
    const cw = (w - pad * (n + 1)) / n;
    const cells = Array.from({ length: n }, (_, i) => ({ x: x - w / 2 + pad + cw / 2 + i * (cw + pad), y: y - 2, w: cw }));
    for (const c of cells) {
      if (art) plate(this, 'slot', c.x, c.y, c.w, h - 34, 0.35);
      else {
        g.fillStyle(0x24150b, 1);
        g.fillRoundedRect(c.x - c.w / 2, c.y - (h - 34) / 2, c.w, h - 34, 18);
        g.lineStyle(3, 0x8a5a32, 1);
        g.strokeRoundedRect(c.x - c.w / 2, c.y - (h - 34) / 2, c.w, h - 34, 18);
      }
      const zone = this.add.zone(c.x, c.y, c.w + pad, h).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.onSpareTap(cells.indexOf(c)));
    }
    const hl = this.add.graphics().setDepth(3);
    const content = this.add.container(0, 0).setDepth(12);
    this.tray = { x, y, w, h, cells, content, hl };
    this.renderSpare();
  }

  /** Содержимое лотка по состоянию: деталь отложенной группы и число. */
  private renderSpare(pop = -1) {
    const tr = this.tray;
    if (!tr) return;
    tr.content.removeAll(true);
    this.state.spare.forEach((grp, i) => {
      if (!grp) return;
      const c = tr.cells[i];
      const size = Math.min(c.w - 6, tr.h - 44);
      const img = this.add.image(c.x, c.y - 4, pieceKey(grp[0])).setScale(size / PIECE_TEX);
      tr.content.add(img);
      if (grp.length > 1) {
        if (uiOn(this, 'badge')) tr.content.add(uiImage(this, 'badge', c.x + c.w / 2 - 25, c.y + 36, 62));
        else {
          const badge = this.add.graphics();
          badge.fillStyle(0x3a1d05, 1);
          badge.fillRoundedRect(c.x + c.w / 2 - 50, c.y + 18, 50, 36, 12);
          tr.content.add(badge);
        }
        tr.content.add(text(this, c.x + c.w / 2 - 25, c.y + 36, `×${grp.length}`, 34, '#fff4dc', true));
      }
      if (i === pop) {
        img.setScale(0);
        this.tweens.add({ targets: img, scale: size / PIECE_TEX, duration: 260, ease: 'Back.easeOut' });
      }
    });
  }

  /** Центр места запасной полки. */
  private trayCell(i: number) {
    const c = this.tray!.cells[i];
    return { x: c.x, y: c.y };
  }

  private inTray(p: Pt) {
    const tr = this.tray;
    return !!tr && Math.abs(p.x - tr.x) <= tr.w / 2 + 20 && Math.abs(p.y - tr.y) <= tr.h / 2 + 30;
  }

  /** Ключ взят, выбрано отложенное или включён магнит — нажатие на полку только тап, без перетаскивания. */
  private get toolArmed() {
    return this.magnetArmed || this.keyArmed || this.spareSel !== null;
  }

  // -------------------------------------------------------------------------
  // HUD

  private remaining(s: State = this.state): number | null {
    return this.limit === null ? null : this.limit - s.moves;
  }

  private refreshHud() {
    const rem = this.remaining();
    // Стрелка манометра: доля оставшихся ходов (без лимита — стоит на максимуме).
    const frac = rem === null || !this.limit ? 1 : Phaser.Math.Clamp(rem / this.limit, 0, 1);
    const angle = Phaser.Math.DegToRad(135 + 270 * frac) + Math.PI / 2;
    this.tweens.killTweensOf(this.needle);
    this.tweens.add({ targets: this.needle, rotation: angle, duration: 420, ease: 'Back.easeOut' });
    if (rem === null) {
      this.movesText.setText('∞').setFontSize(54);
      this.movesLabel.setText(t('moves_unlimited'));
    } else {
      this.movesText.setText(String(Math.max(0, rem))).setFontSize(48);
      this.movesLabel.setText(t('moves_label', { n: Math.max(0, rem) }));
      this.movesText.setColor(rem <= 3 ? '#b3200f' : '#3a1d05');
    }
    this.undoBtn.setEnabled(this.history.length > 0);
    // Подсказки после обучения считаются: число на значке, кончились — «+» (купить).
    if (!hintsFree(this.level.id)) {
      const n = hintsLeft();
      this.hintBtn.setBadge(n > 0 ? String(n) : '+');
    }
    if (this.magnetBtn) {
      const n = this.state.magnets;
      this.magnetBtn.setEnabled(n > 0 && magnetTargets(this.state).length > 0);
      this.magnetBtn.setBadge(n > 0 ? String(n) : null);
    }
    if (this.keyBtn) {
      const n = this.state.keys;
      this.keyBtn.setEnabled(n > 0 && keyTargets(this.state).length > 0);
      this.keyBtn.setBadge(n > 0 ? String(n) : null);
    }
  }

  private bumpMoves() {
    this.tweens.add({ targets: this.movesBadge, scale: 1.12, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
  }

  private refreshOrder(animate: boolean, justDone?: number) {
    this.formItems().forEach((_, i) => {
      const slot = this.orderSlots[i];
      if (!slot) return;
      const left = this.shownNeed(i);
      slot.count.setText(left > 0 ? `×${left}` : '').setVisible(left > 0);
      const wasDone = slot.check.visible;
      slot.check.setVisible(left === 0);
      slot.box.setAlpha(left === 0 ? 0.85 : 1);
      if (animate && i === justDone) {
        this.tweens.add({ targets: slot.box, scale: 1.3, duration: 130, yoyo: true, ease: 'Back.easeOut' });
        if (left === 0 && !wasDone) {
          slot.check.setScale(0);
          this.tweens.add({ targets: slot.check, scale: 1, duration: 320, ease: 'Back.easeOut' });
        }
      }
    });
  }

  // -------------------------------------------------------------------------
  // Ввод

/** Прямоугольники полок для броска: весь ряд по ширине экрана (бросить можно и правее стеллажа). */
  private dropBoxes(): Box[] {
    return this.layout.shelves.map((b) => ({ x: -W, y: b.baseY - b.rowH + 12, w: W * 3, h: b.rowH }));
  }

  /** Нажал на полку: крайняя группа приподнимается сразу (если ничего не выбрано), дальше решит сдвиг пальца. */
  private onPress(i: number, ptr: Phaser.Input.Pointer) {
    if (this.over || this.ended || this.press || this.goalCard) return;
    // На полке что-то ещё движется — доводим до конца: берут и кладут уже то, что в модели.
    this.settleShelf(i);
    this.lastActive = this.time.now;
    this.hideHand();
    this.clearToast();
    const down = { x: ptr.worldX, y: ptr.worldY };
    let liftedOnDown = false;
    if (!this.toolArmed && this.selected === null && this.state.shelves[i] && canPick(this.state, i)) {
      this.select(i);
      liftedOnDown = true;
    }
    this.press = { shelf: i, down, liftedOnDown, magnet: this.toolArmed, dragging: false, noDrag: false, group: [] };
  }

  private onPointerMove(ptr: Phaser.Input.Pointer) {
    const pr = this.press;
    if (!pr || pr.magnet || pr.noDrag) return;
    const cur = { x: ptr.worldX, y: ptr.worldY };
    if (!pr.dragging) {
      if (!isDrag(pr.down, cur)) return;
      this.startDrag(pr);
      if (!pr.dragging) return;
    }
    // Группа едет за пальцем.
    const dx = cur.x - pr.down.x;
    const dy = cur.y - pr.down.y;
    for (const g of pr.group) g.img.setPosition(g.x + dx, g.y + dy);
    const tray = this.inTray(cur);
    const over = tray ? -1 : shelfAt(cur, this.dropBoxes());
    if (over !== this.dragHover || tray !== this.dragTray) {
      this.dragHover = over;
      this.dragTray = tray;
      this.drawHighlights();
    }
  }

  /** Палец сдвинулся дальше порога: берём крайнюю группу этой полки в руку. */
  private startDrag(pr: NonNullable<GameScene['press']>) {
    const i = pr.shelf;
    if (!this.state.shelves[i] || !canPick(this.state, i)) {
      pr.noDrag = true;
      return;
    }
    if (this.selected !== null && this.selected !== i) this.deselect(false);
    if (this.selected !== i) this.select(i);
    const g = topGroup(this.state.shelves[i])!;
    const col = this.pieces[i];
    pr.group = col.slice(col.length - g.count).map((img, j) => {
      this.tweens.killTweensOf(img);
      const k = col.length - g.count + j;
      const pos = this.slot(i, k);
      const x = pos.x + this.layout.pull;
      const y = pos.y - this.layout.pull * SHELF_SLOPE - this.layout.piece * 0.16;
      img.setScale(this.pieceScale * 1.12).setDepth(70 + k);
      return { img, x, y };
    });
    pr.dragging = true;
    this.setDragDim(i);
    this.drawHighlights();
  }

  /** Во время перетаскивания полки, куда класть нельзя, тускнеют; подходящие подсвечены (drawHighlights). */
  private setDragDim(from: number | null) {
    this.dimFrom = from;
    this.layout.shelves.forEach((_, j) => {
      const dim = this.dimmed(j);
      this.shelfG[j].setAlpha(dim ? 0.55 : 1);
      for (const img of this.pieces[j]) img.setAlpha(dim ? 0.4 : 1);
    });
  }

  private dimmed(j: number) {
    return this.dimFrom !== null && j !== this.dimFrom && moveCount(this.state, this.dimFrom, j) === 0;
  }

  /** Другая кнопка нажата, пока палец держит группу: группа возвращается на полку. */
  private cancelPress() {
    const pr = this.press;
    if (!pr) return;
    this.press = null;
    this.dragHover = -1;
    this.dragTray = false;
    if (pr.dragging) {
      this.setDragDim(null);
      this.deselect(false);
    }
  }

  /** Отпустил палец: тап — как раньше, перетаскивание — перенос или возврат группы. */
  private onRelease(ptr: Phaser.Input.Pointer) {
    const pr = this.press;
    if (!pr) return;
    this.press = null;
    const up = { x: ptr.worldX, y: ptr.worldY };
    if (pr.dragging) {
      this.setDragDim(null);
      this.dragHover = -1;
      this.dragTray = false;
      const slot = this.state.spare.indexOf('');
      if (this.inTray(up) && slot >= 0 && canStash(this.state, pr.shelf, slot)) {
        this.selected = null;
        this.drawHighlights();
        this.moveMethod = 'drag';
        this.doAction({ kind: 'stash', from: pr.shelf, slot });
        return;
      }
      const res = dropResult(this.state, pr.shelf, shelfAt(up, this.dropBoxes()));
      if (res.kind === 'move') {
        this.selected = null;
        this.drawHighlights();
        this.moveMethod = 'drag';
        this.doAction({ kind: 'move', from: pr.shelf, to: res.to });
      } else {
        this.deselect(true);
        this.tutorialStep();
      }
      return;
    }
    if (gestureOf(pr.down, up) === 'drag' && !pr.magnet) {
      // Палец уехал, а взять было нечего: просто отпустить.
      this.tutorialStep();
      return;
    }
    if (pr.liftedOnDown) this.tutorialStep();
    else this.onShelfTap(pr.shelf);
  }

  private onShelfTap(i: number) {
    if (this.over || this.ended) return;
    this.hideHand();
    this.clearToast();
    if (this.keyArmed) {
      if (keyTargets(this.state).includes(i)) {
        this.setKeyArmed(false);
        this.doAction({ kind: 'key', shelf: i });
      } else {
        sfx.invalid();
        haptics.error();
        this.shakeShelf(i);
      }
      return;
    }
    if (this.spareSel !== null) {
      const slot = this.spareSel;
      this.spareSel = null;
      if (unstashCount(this.state, slot, i) > 0) {
        this.drawHighlights();
        this.moveMethod = 'tap';
        this.doAction({ kind: 'unstash', slot, to: i });
      } else {
        sfx.invalid();
        haptics.error();
        this.shakeShelf(i, true);
        this.drawHighlights();
      }
      return;
    }
    if (this.magnetArmed) {
      if (magnetCount(this.state, i) > 0) {
        this.setMagnetArmed(false);
        this.doAction({ kind: 'magnet', shelf: i });
      } else {
        sfx.invalid();
        haptics.error();
        this.shakeShelf(i);
        this.tutorialStep();
      }
      return;
    }
    if (this.selected === null) {
      if (!this.state.shelves[i]) {
        sfx.tap();
        this.tutorialStep();
        return;
      }
      if (isLocked(this.state, i)) {
        sfx.invalid();
        haptics.error();
        this.shakeShelf(i);
        const v = this.lockViews[i];
        if (v) this.tweens.add({ targets: v.pad, angle: { from: -14, to: 0 }, duration: 380, ease: 'Elastic.easeOut' });
        this.showToast(t('lock_stuck', { n: this.state.locks[i] }));
        this.tutorialStep();
        return;
      }
      if (!canPick(this.state, i)) {
        sfx.invalid();
        haptics.error();
        this.shakeShelf(i);
        // Сверху ржавая деталь — короткое напоминание правила.
        const sh = this.state.shelves[i];
        if (isRusty(sh[sh.length - 1])) this.showToast(t('rust_stuck'));
        this.tutorialStep();
        return;
      }
      this.select(i);
    } else if (this.selected === i) {
      this.deselect(true);
    } else if (moveCount(this.state, this.selected, i) > 0) {
      const from = this.selected;
      this.selected = null;
      this.drawHighlights();
      this.moveMethod = 'tap';
      this.doAction({ kind: 'move', from, to: i });
      return;
    } else {
      sfx.invalid();
      haptics.error();
      this.shakeShelf(i, true);
      // На смазку сверху — только такую же деталь, как под ней: короткое напоминание правила (этап 10.1).
      const dst = this.state.shelves[i];
      // Узкая полка полна: места на ней только на две детали (этап 10.3).
      if (this.narrowViews[i] && dst.length >= capOf(this.state, i)) {
        this.narrowViews[i]!.shake();
        this.showToast(t('narrow_full'));
      } else if (dst && isGrease(dst[dst.length - 1])) this.showToast(t('grease_stuck'));
      // Камера занята: красит только пустая, в занятую — лишь детали её цвета (этап 10.2).
      else if (dst && paintOf(this.state, i) >= 0 && dst.length < 4) this.showToast(t('paint_busy'));
      this.deselect(false);
    }
    this.tutorialStep();
  }

  private select(i: number) {
    this.settleShelf(i);
    this.selected = i;
    sfx.pick();
    const g = topGroup(this.state.shelves[i])!;
    const col = this.pieces[i];
    for (let k = col.length - g.count; k < col.length; k++) {
      const img = col[k];
      this.tweens.killTweensOf(img);
      // Группа выдвигается с полки вправо и чуть приподнимается — «взял в руку».
      const pos = this.slot(i, k);
      const up = pos.y - this.layout.pull * SHELF_SLOPE - this.layout.piece * 0.16;
      img.setDepth(40 + k);
      this.tweens.add({
        targets: img,
        x: pos.x + this.layout.pull,
        y: up,
        scaleX: this.pieceScale * 1.08,
        scaleY: this.pieceScale * 1.08,
        duration: 170,
        delay: (col.length - 1 - k) * 25,
        ease: 'Back.easeOut',
        onComplete: () => {
          // Лёгкое покачивание, пока группа в руке.
          this.tweens.add({ targets: img, y: up - 10, duration: 480, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        },
      });
    }
    this.drawHighlights();
  }

  private deselect(withSound: boolean) {
    const i = this.selected;
    this.selected = null;
    if (i === null) return;
    if (withSound) sfx.drop();
    const col = this.pieces[i];
    col.forEach((img, k) => {
      this.tweens.killTweensOf(img);
      const pos = this.slot(i, k);
      this.tweens.add({
        targets: img,
        x: pos.x,
        y: pos.y,
        scaleX: this.pieceScale,
        scaleY: this.pieceScale,
        duration: 160,
        ease: 'Bounce.easeOut',
        onComplete: () => img.setDepth(10 + k),
      });
    });
    this.drawHighlights();
  }

  /** Подсветка: выбранная полка, полки, куда можно положить, цели магнита. */
  private drawHighlights() {
    const targets = new Set<number>();
    if (this.selected !== null) this.state.shelves.forEach((_, j) => moveCount(this.state, this.selected!, j) > 0 && targets.add(j));
    if (this.spareSel !== null) this.state.shelves.forEach((_, j) => unstashCount(this.state, this.spareSel!, j) > 0 && targets.add(j));
    const magnet = new Set(this.magnetArmed ? magnetTargets(this.state) : []);
    const keys = new Set(this.keyArmed ? keyTargets(this.state) : []);
    this.drawTrayHighlight();
    this.layout.shelves.forEach((box, i) => {
      const g = this.hlG[i];
      g.clear();
      this.tweens.killTweensOf(g);
      g.setAlpha(1);
      let color: number | null = null;
      let width = 8;
      if (i === this.selected) color = C.select;
      else if (targets.has(i) && i === this.dragHover) {
        color = C.good;
        width = 10;
      } else if (targets.has(i)) {
        color = 0xfff0c0;
        width = 5;
      } else if (magnet.has(i)) color = 0x7fd0ff;
      else if (keys.has(i)) color = 0xffa04a;
      if (color === null) return;
      g.lineStyle(width, color, 0.95);
      const x0 = box.left - 14;
      const x1 = box.right + (i === this.selected ? this.layout.pull : 0) + 14;
      g.strokeRoundedRect(x0, box.baseY - box.rowH + 22, x1 - x0, box.rowH - 4, 18);
      if (i !== this.selected) this.tweens.add({ targets: g, alpha: 0.35, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
  }

  /** Лоток: выбранное место — жёлтое, куда можно отложить выбранную группу — светлое, под пальцем — зелёное. */
  private drawTrayHighlight() {
    const tr = this.tray;
    if (!tr) return;
    const g = tr.hl;
    g.clear();
    this.tweens.killTweensOf(g);
    g.setAlpha(1);
    const free = this.state.spare.indexOf('');
    const canDrop = this.selected !== null && free >= 0 && canStash(this.state, this.selected, free);
    let color: number | null = null;
    let width = 8;
    let cell = -1;
    if (this.spareSel !== null) {
      color = C.select;
      cell = this.spareSel;
    } else if (canDrop && this.dragTray) {
      color = C.good;
      width = 10;
      cell = free;
    } else if (canDrop) {
      color = 0xfff0c0;
      width = 5;
      cell = free;
    }
    if (color === null) return;
    const c = tr.cells[cell];
    const h = tr.h - 26;
    g.lineStyle(width, color, 0.95);
    g.strokeRoundedRect(c.x - c.w / 2 - 6, c.y - h / 2, c.w + 12, h, 20);
    if (this.spareSel === null && !this.dragTray) this.tweens.add({ targets: g, alpha: 0.35, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private shakeTray() {
    const tr = this.tray;
    if (!tr) return;
    this.tweens.add({ targets: [tr.content, tr.hl], x: 12, duration: 45, yoyo: true, repeat: 2, onComplete: () => (tr.content.x = tr.hl.x = 0) });
  }

  /** Тап по месту запасной полки: выбрана группа на полке — отложить; место занято — взять отложенное. */
  private onSpareTap(slot: number) {
    if (this.over || this.ended || this.goalCard || this.overlay) return;
    this.finishJobs(TRAY);
    this.cancelPress();
    this.lastActive = this.time.now;
    this.hideHand();
    this.clearToast();
    if (this.magnetArmed) this.setMagnetArmed(false);
    if (this.keyArmed) this.setKeyArmed(false);
    if (this.selected !== null) {
      const from = this.selected;
      const target = this.state.spare[slot] === '' ? slot : this.state.spare.indexOf('');
      if (target >= 0 && canStash(this.state, from, target)) {
        this.selected = null;
        this.drawHighlights();
        this.moveMethod = 'tap';
        this.doAction({ kind: 'stash', from, slot: target });
      } else {
        sfx.invalid();
        haptics.error();
        this.shakeTray();
        this.deselect(false);
      }
      return;
    }
    if (this.state.spare[slot]) {
      if (this.spareSel === slot) {
        this.spareSel = null;
        sfx.drop();
      } else {
        this.spareSel = slot;
        sfx.pick();
      }
      this.drawHighlights();
      return;
    }
    // Пустое место и ничего не выбрано — напомнить, как отложить.
    sfx.tap();
    this.showToast(t('spare_how'));
  }

  private shakeShelf(i: number, red = false) {
    // У каждой картинки — своя анимация и точное место возврата: полку могут тронуть раньше, чем тряска закончится.
    const shake = (img: { x: number }, x0: number) =>
      this.tweens.add({ targets: img, x: { from: x0, to: x0 + 14 }, duration: 45, yoyo: true, repeat: 2, ease: 'Sine.easeInOut', onComplete: () => (img.x = x0) });
    shake(this.shelfG[i], this.shelfX[i]);
    shake(this.hlG[i], 0);
    if (this.selected !== i) {
      this.settleShelf(i);
      this.pieces[i].forEach((img, k) => shake(img, this.slot(i, k).x));
    }
    if (red) {
      for (const p of this.pieces[i]) p.setTint(0xff8a80);
      this.time.delayedCall(260, () => this.refreshAccess());
    }
  }

  // -------------------------------------------------------------------------
  // Действия и анимации

  private doAction(a: Action) {
    const r = apply(this.state, a);
    if (!r) return;
    // Прошлые анимации полок, которых коснётся ход, — до конца: дальше картинки раскладываются с чистого места.
    for (const i of this.shelvesOf(a, r.fx)) this.finishJobs(i);
    if (this.tweens.timeScale !== 1) this.normalSpeed();
    const form = this.state.form ?? 0;
    this.history.push(this.state);
    this.state = r.state;
    this.over = isWon(this.state) || outOfMoves(this.state, this.limit) || isDeadEnd(this.state);
    if (r.fx.delivered) this.landing.push({ form, idx: r.fx.delivered.orderIndex });
    for (const p of r.fx.form?.pulled ?? []) this.landing.push({ form: r.fx.form!.index, idx: p.orderIndex });
    this.hintBtn.pulse(false);
    this.undoBtn.pulse(false);
    this.undoBtn.setBadge(null);
    // Заказы клиентов (этап 9.4): собранные шестерёнки и колёса, магнит.
    if (r.fx.merge) orderEvent({ type: 'merge', rank: rankOf(r.fx.merge.result) });
    if (a.kind === 'magnet') {
      orderEvent({ type: 'magnet' });
      sfx.magnet();
      logEvent({ ev: 'magnet_used', level: this.logId, attempt: this.attempt, moves: this.state.moves });
      this.magnetBtn && this.tweens.add({ targets: this.magnetBtn, angle: { from: -18, to: 0 }, duration: 420, ease: 'Elastic.easeOut' });
    } else if (a.kind === 'key') {
      sfx.key();
      logEvent({ ev: 'key_used', level: this.logId, attempt: this.attempt, moves: this.state.moves });
      this.keyBtn && this.tweens.add({ targets: this.keyBtn, angle: { from: 24, to: 0 }, duration: 420, ease: 'Elastic.easeOut' });
    } else if (a.kind === 'stash' || a.kind === 'unstash') {
      this.bumpMoves();
      logEvent({ ev: 'spare_used', level: this.logId, attempt: this.attempt, moves: this.state.moves, method: this.moveMethod });
    } else {
      this.bumpMoves();
      logEvent({ ev: 'move', level: this.logId, attempt: this.attempt, moves: this.state.moves, method: this.moveMethod });
    }
    this.moveMethod = 'tap';
    this.refreshHud();
    this.lastActive = this.time.now;
    this.playAction(a, r.fx, form);
    this.checkSync();
  }

  /** Полки (и лоток — TRAY), картинки которых меняет действие. */
  private shelvesOf(a: Action, fx: Effects): Set<number> {
    const out = new Set<number>();
    if (a.kind === 'move') out.add(a.from).add(a.to);
    else if (a.kind === 'stash') out.add(a.from).add(TRAY);
    else if (a.kind === 'unstash') out.add(a.to).add(TRAY);
    else out.add(a.shelf);
    for (const m of fx.moved) out.add(m.from).add(m.to);
    for (const o of fx.opened ?? []) out.add(o.shelf);
    for (const i of fx.locks?.shelves ?? []) out.add(i);
    for (const p of fx.form?.pulled ?? []) out.add(p.shelf);
    return out;
  }

  // Фоновые анимации: модель уже новая, картинки разложены по ней сразу, дальше всё движется само.

  private startJob(kind: FxJob['kind'], shelves: Set<number>, settle: (quiet: boolean) => void): FxJob {
    const job = new FxJob(this, kind, shelves, settle, (j, natural) => {
      this.jobs = this.jobs.filter((x) => x !== j);
      if (!natural) return;
      this.checkSync();
      if (!this.jobs.length) this.idle();
    });
    this.jobs.push(job);
    return job;
  }

  /** Довести до конца анимации, которые касаются полки i (или лотка). */
  private finishJobs(i: number) {
    for (let j = this.jobs.find((x) => x.shelves.has(i)); j; j = this.jobs.find((x) => x.shelves.has(i))) j.finish();
  }

  /** Довести до конца всё, что ещё движется (quiet — без эффектов: дальше полки перерисует отмена). */
  private finishAll(quiet = false) {
    while (this.jobs.length) this.jobs[0].finish(quiet);
  }

  /** Полка в покое: анимации закончены, картинки — на своих местах и такие, как в модели. */
  private settleShelf(i: number) {
    this.finishJobs(i);
    if (this.selected !== i) this.poseShelf(i);
  }

  private poseShelf(i: number) {
    const sh = this.state.shelves[i];
    this.pieces[i]?.forEach((img, k) => {
      this.tweens.killTweensOf(img);
      const p = this.slot(i, k);
      img.setTexture(pieceKey(sh[k])).setPosition(p.x, p.y).setScale(this.pieceScale).setRotation(SHELF_TILT).setDepth(10 + k).setVisible(true).setAlpha(this.dimmed(i) ? 0.4 : 1);
    });
  }

  /** Всё доиграло: победа, «Почти!» или обучение. */
  private idle() {
    if (this.ended) return;
    if (this.overlay) return void (this.idlePending = true);
    this.refreshAccess();
    if (isWon(this.state)) return this.win();
    if (outOfMoves(this.state, this.limit)) return this.showAlmost('moves');
    if (isDeadEnd(this.state)) return this.showAlmost('stuck');
    if (this.press) return;
    this.tutorialStep();
    this.teachSpare();
  }

  /** Картинки на полках не совпали с моделью — список (пустой — всё верно); место и вид — у полок в покое. */
  syncErrors(): string[] {
    return syncErrors(this.state.shelves, this.pieces, {
      slot: (i, k) => this.slot(i, k),
      key: pieceKey,
      cap: (i) => capOf(this.state, i),
      jobs: (i) => this.jobs.filter((j) => j.shelves.has(i)).length,
      held: this.selected,
      resting: (i) => i !== this.selected && !this.jobs.some((j) => j.shelves.has(i)) && !this.pieces[i].some((img) => this.tweens.isTweening(img)),
    });
  }

  /** Отладочная проверка в dev-сборке: рассинхрон картинок и модели — ошибка в консоли. */
  private checkSync() {
    if (!import.meta.env.DEV) return;
    const e = this.syncErrors();
    if (e.length) console.error(`[sync] level ${this.level.id}: ${e.join('; ')}`);
  }

  private normalSpeed() {
    this.tweens.timeScale = 1;
    this.time.timeScale = 1;
  }

  /** Плашка без слов над полкой слияния: [деталь] ×4 = [результат]. */
  private showMergeEquation(piece: string, result: string, shelf: number) {
    const s = 90 / PIECE_TEX;
    const c = this.add.container(0, 0, [
      this.add.image(-150, 0, pieceKey(piece)).setScale(s),
      text(this, -70, 4, '×4', 44, C.ink),
      text(this, 10, 4, '=', 52, C.ink),
      this.add.image(100, 0, pieceKey(result)).setScale(s * 1.1),
    ]);
    const b = this.layout.shelves[shelf];
    this.plaques.unshift({ build: () => c, at: { x: b.x, y: b.baseY - b.rowH + 10 } });
    this.plaqueC?.destroy();
    this.plaqueC = undefined;
    this.nextPlaque();
  }

  /**
   * Анимация действия. Картинки раскладываются по полкам сразу, как в модели; слившиеся детали и та, что улетит
   * в заказ, места на полке не занимают. Дальше — по времени: полёт → краска → слияние → доставка (deliver).
   */
  private playAction(a: Action, fx: Effects, form: number) {
    let settle: (quiet: boolean) => void = (quiet) => {
      if (!quiet) this.poseShelves(job);
    };
    const job = this.startJob('shelf', this.shelvesOf(a, fx), (quiet) => settle(quiet));
    if (fx.unrust) {
      this.playKey(job, fx.unrust);
      this.refreshAccess();
      return;
    }
    // Прилетели — разложены по новым местам; at — когда всё стоит на полке.
    let at = fx.spare ? (fx.spare.dir === 'in' ? this.flyToTray(job, fx.spare) : this.flyFromTray(job, fx.spare)) : this.flyMoved(job, fx, a.kind === 'magnet');
    // На полку влезла не вся группа — остальные детали возвращаются на свою полку.
    if (a.kind === 'move') this.returnRest(job, a.from);
    if (fx.painted) at = this.playPaint(job, fx.painted, at);

    let result: Img | null = null;
    if (fx.merge) {
      const col = this.pieces[fx.merge.shelf];
      const four = col.splice(col.length - 4, 4);
      four.forEach((img) => job.temp(img));
      const c = this.slot(fx.merge.shelf, col.length + 1.5);
      result = this.add.image(c.x, c.y, pieceKey(fx.merge.result)).setScale(0).setVisible(false).setDepth(58);
      if (fx.delivered) job.temp(result);
      else col.push(result);
      at = this.playMerge(job, fx, four, result, at);
    } else at += 240;
    // Детали, ждавшие следующего бланка (этап 8.3), с полок уже сняты — долежат на виду до его смены.
    const pulled = (fx.form?.pulled ?? []).map((p) => {
      const [img] = this.pieces[p.shelf].splice(p.index, 1);
      if (img) job.temp(img);
      return { img, piece: p.piece, orderIndex: p.orderIndex, shelf: p.shelf };
    });
    for (const o of fx.opened ?? []) {
      const img = this.pieces[o.shelf]?.[o.index];
      if (!img) continue;
      const key = pieceKey(this.state.shelves[o.shelf][o.index]);
      job.cue(180, () => this.openBox(job, img, o, key));
      at = Math.max(at, 620);
    }
    this.refreshAccess();

    settle = (quiet) => {
      if (quiet) return;
      if (fx.spare?.dir === 'in') this.renderSpare(fx.spare.slot);
      this.poseShelves(job);
      if (fx.locks) this.animateLocks(fx.locks);
      this.refreshAccess();
      if (!fx.delivered || !result) return;
      for (const o of [result, ...pulled.map((p) => p.img)]) if (o) job.release(o);
      if (result.scale < this.pieceScale * 0.5) result.setScale(this.pieceScale);
      result.setVisible(true).setRotation(SHELF_TILT);
      this.deliver(result, { form, idx: fx.delivered.orderIndex }, fx.form ? { form: fx.form.index, pulled } : null);
    };
    job.after(at, () => job.end());
  }

  private poseShelves(job: FxJob) {
    for (const i of job.shelves) if (i >= 0 && i !== this.selected) this.poseShelf(i);
  }

  /** Детали полки, которые не на своих местах (их держали в руке, но они не влезли), плавно возвращаются. */
  private returnRest(job: FxJob, shelf: number) {
    this.pieces[shelf].forEach((img, k) => {
      const p = this.slot(shelf, k);
      if (Math.hypot(img.x - p.x, img.y - p.y) < 1) return;
      this.tweens.killTweensOf(img);
      job.tween({ targets: img, x: p.x, y: p.y, scaleX: this.pieceScale, scaleY: this.pieceScale, duration: 240, ease: 'Quad.easeInOut' });
    });
  }

  /** Покрасочная камера перекрасила детали: облачко краски, вспышка, новая текстура. Возвращает, когда закончится. */
  private playPaint(job: FxJob, fx: NonNullable<Effects['painted']>, at: number): number {
    const imgs = fx.indices.map((k) => this.pieces[fx.shelf][k]);
    const v = this.paintViews[fx.shelf];
    job.cue(at, () => {
      v?.spray(fx.indices.map((k) => this.slot(fx.shelf, k)));
      sfx.paint();
    });
    imgs.forEach((img, j) =>
      job.after(at + 160 + j * 50, () => {
        if (!img?.active) return;
        img.setTexture(pieceKey(fx.to));
        job.tween({ targets: img, scale: { from: this.pieceScale * 1.18, to: this.pieceScale }, duration: 240, ease: 'Back.easeOut' });
      }),
    );
    return at + 340 + imgs.length * 50;
  }

  /** Перелёт деталей по дуге с поворотом, приземление с приплющиванием и пылью. Возвращает, когда все встали. */
  private flyMoved(job: FxJob, fx: Effects, magnet: boolean): number {
    let last = 0;
    const wobbled = new Set<number>();
    const before = new Map(fx.moved.map((m) => [m.to, this.pieces[m.to].slice()]));
    fx.moved.forEach((m, j) => {
      const img = this.pieces[m.from].pop()!;
      this.pieces[m.to].push(img);
      this.tweens.killTweensOf(img);
      const from = { x: img.x, y: img.y };
      const to = this.slot(m.to, m.toIndex);
      const dx = to.x - from.x;
      // Полки друг над другом: деталь выносится дугой вправо, из стеллажа, и заходит обратно.
      const ctrl = this.arcCtrl(from, to);
      const duration = Math.min(460, 230 + Math.hypot(dx, to.y - from.y) * 0.12) + (magnet ? 80 : 0);
      const delay = j * (magnet ? 70 : 55);
      const spin = Math.sign(dx || 1) * (magnet ? 1.2 : 0.35);
      img.setDepth(50 + j).setAlpha(1);
      last = Math.max(last, delay + duration);
      const land = job.step(() => {
        img.setPosition(to.x, to.y).setRotation(SHELF_TILT).setDepth(10 + m.toIndex);
        this.landOn(job, img, m.to, j);
        if (wobbled.has(m.to)) return;
        wobbled.add(m.to);
        this.wobbleShelf(m.to);
        // Соседи на полке чуть отскакивают от удара (если не сливаются с прилетевшими).
        if (!fx.merge) before.get(m.to)!.forEach((p, k) => job.tween({ targets: p, x: this.slot(m.to, k).x - 6, duration: 60, yoyo: true, ease: 'Quad.easeOut' }));
      });
      job.counter({
        from: 0,
        to: 1,
        duration,
        delay,
        ease: 'Sine.easeInOut',
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          const p = this.bezier(from, ctrl, to, t);
          img.setPosition(p.x, p.y);
          img.rotation = SHELF_TILT + Math.sin(t * Math.PI) * spin;
          const stretch = 1 + Math.sin(t * Math.PI) * 0.12;
          img.setScale(this.pieceScale / Math.sqrt(stretch), this.pieceScale * stretch);
        },
        onComplete: land,
      });
    });
    return last + 40;
  }

  /** Деталь встала на доску: приплющилась, стукнула, пыль. */
  private landOn(job: FxJob, img: Img, shelf: number, j: number) {
    img.setScale(this.pieceScale * 1.22, this.pieceScale * 0.78);
    job.tween({ targets: img, scaleX: this.pieceScale, scaleY: this.pieceScale, duration: 240, ease: 'Back.easeOut' });
    sfx.place(j);
    if (j === 0) haptics.place();
    this.dust.explode(5, img.x, this.layout.shelves[shelf].baseY);
  }

  private trayScale(slot: number) {
    return Math.min(this.tray!.cells[slot].w - 6, this.tray!.h - 44) / PIECE_TEX;
  }

  /** Запасная полка: группа улетает в лоток и складывается в одну деталь с числом (её рисует renderSpare в конце). */
  private flyToTray(job: FxJob, sp: NonNullable<Effects['spare']>): number {
    const cell = this.trayCell(sp.slot);
    const cellScale = this.trayScale(sp.slot);
    const imgs = this.pieces[sp.shelf].splice(sp.shelfIndex, sp.count);
    imgs.forEach((img, j) => {
      job.temp(img);
      this.tweens.killTweensOf(img);
      img.setDepth(80 + j).setAlpha(1);
      const from = { x: img.x, y: img.y };
      const ctrl = { x: Math.max(from.x, cell.x) + 120, y: (from.y + cell.y) / 2 };
      const land = job.step(() => {
        img.setVisible(false);
        sfx.place(j);
        if (j === 0) haptics.place();
      });
      job.counter({
        from: 0,
        to: 1,
        duration: 380,
        delay: j * 55,
        ease: 'Sine.easeInOut',
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          const p = this.bezier(from, ctrl, cell, t);
          img.setPosition(p.x, p.y).setScale(Phaser.Math.Linear(this.pieceScale, cellScale, t));
          img.rotation = Phaser.Math.Linear(SHELF_TILT, 0, t);
        },
        onComplete: land,
      });
    });
    const last = (imgs.length - 1) * 55 + 380;
    job.cue(last + 10, () => this.dust.explode(6, cell.x, cell.y + 30));
    // Без слияния к концу прибавится ещё 240 мс (как у переноса) — лоток ждать их не должен.
    return last + 30 - 240;
  }

  /** …или вылетает из лотка на полку. */
  private flyFromTray(job: FxJob, sp: NonNullable<Effects['spare']>): number {
    const cell = this.trayCell(sp.slot);
    const cellScale = this.trayScale(sp.slot);
    this.renderSpare();
    for (let j = 0; j < sp.count; j++) {
      const k = sp.shelfIndex + j;
      const img = this.add.image(cell.x, cell.y, pieceKey(sp.piece)).setScale(cellScale).setDepth(80 + j);
      this.pieces[sp.shelf].push(img);
      const to = this.slot(sp.shelf, k);
      const ctrl = { x: Math.max(cell.x, to.x) + 140, y: (cell.y + to.y) / 2 };
      const land = job.step(() => {
        img.setPosition(to.x, to.y).setDepth(10 + k).setRotation(SHELF_TILT);
        this.landOn(job, img, sp.shelf, j);
        if (j === sp.count - 1) this.wobbleShelf(sp.shelf);
      });
      job.counter({
        from: 0,
        to: 1,
        duration: 420,
        delay: j * 55,
        ease: 'Sine.easeInOut',
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          const p = this.bezier(cell, ctrl, to, t);
          img.setPosition(p.x, p.y).setScale(Phaser.Math.Linear(cellScale, this.pieceScale, t));
          img.rotation = Phaser.Math.Linear(0, SHELF_TILT, t);
        },
        onComplete: land,
      });
    }
    return (sp.count - 1) * 55 + 420 + 40;
  }

  /**
   * Ящик открылся (этап 8.1): крышка-ящик подпрыгивает и отлетает вверх, кувыркаясь, внутри — деталь, она
   * «выпрыгивает» на своё место; щепки.
   */
  private openBox(job: FxJob, img: Img, o: { shelf: number; index: number }, key: string) {
    if (!img.active) return;
    const p = this.slot(o.shelf, o.index);
    const lid = this.add.image(p.x, p.y, 'piece-box-open').setScale(this.pieceScale).setDepth(65).setRotation(SHELF_TILT);
    img.setTexture(key).setScale(this.pieceScale * 0.5);
    job.tween({ targets: img, scale: this.pieceScale, duration: 320, delay: 90, ease: 'Back.easeOut' });
    this.tweens.add({ targets: lid, y: p.y - this.layout.piece * 1.3, x: p.x + this.layout.piece * 0.5, angle: 70, alpha: 0, scale: this.pieceScale * 0.7, duration: 520, ease: 'Quad.easeOut', onComplete: () => lid.destroy() });
    this.sparks.setParticleTint(0xc48a4e);
    this.sparks.explode(10, p.x, p.y);
    this.sparks.setParticleTint(0xffffff);
    sfx.box();
  }

  /** Ключ: гаечный ключ проворачивается — замок падает вместе с цепью или с детали осыпается ржавчина (крышка ящика). */
  private playKey(job: FxJob, u: NonNullable<Effects['unrust']>) {
    const P = this.layout.piece;
    const v = u.kind === 'lock' ? this.lockViews[u.shelf] : null;
    const p = v ? { x: v.x, y: v.y } : this.slot(u.shelf, Math.max(0, u.index));
    const w = job.temp(this.add.graphics().setDepth(70).setPosition(p.x + P * (v ? -0.2 : 0.25), p.y - P * (v ? 0.2 : 0.25)));
    drawIcon(w, 'wrench', P * 0.9, 0xd9dde2);
    w.setAngle(-50).setAlpha(0);
    job.tween({ targets: w, alpha: 1, duration: 120 });
    job.tween({ targets: w, angle: 30, duration: 360, delay: 100, ease: 'Back.easeOut' });
    job.cue(360, () => {
      job.tween({ targets: w, alpha: 0, duration: 200, delay: 120 });
      if (u.kind === 'lock') return this.animateLocks({ shelves: [u.shelf], opened: [u.shelf] });
      const img = this.pieces[u.shelf][u.index];
      img.setTexture(pieceKey(this.state.shelves[u.shelf][u.index]));
      job.tween({ targets: img, scale: this.pieceScale * 1.2, duration: 120, yoyo: true, ease: 'Quad.easeOut' });
      this.sparks.setParticleTint(0xc8662a);
      this.sparks.explode(18, p.x, p.y);
      this.sparks.setParticleTint(0xffffff);
    });
    job.after(700, () => job.end());
  }

  /**
   * Собранная деталь летит в бланк (она уже не на полке, ходить можно). Бланк собран — открывается следующий (этап 8.3):
   * собранный уезжает влево, новый приезжает справа, детали, которые ждали его на полках, улетают в него.
   */
  private deliver(img: Img, d: { form: number; idx: number }, next: { form: number; pulled: { img?: Img; piece: string; orderIndex: number; shelf: number }[] } | null) {
    // Бланк этой детали ещё не приехал (прошлая доставка меняет его прямо сейчас) — доводим смену до конца.
    if (this.shownForm !== d.form) for (const j of this.jobs.filter((x) => x.kind === 'order')) j.finish();
    const x0 = this.L.ticket.x;
    const job = this.startJob('order', new Set(next?.pulled.map((p) => p.shelf) ?? []), () => {
      this.ticket?.setX(x0).setAlpha(1);
    });
    let at = this.flyToOrder(job, img, d, 0);
    if (next) {
      job.cue(at, () => {
        const old = this.ticket;
        this.ticket = undefined;
        sfx.form();
        if (!old) return;
        this.tweens.killTweensOf(old);
        this.tweens.add({ targets: old, x: x0 - 520, angle: -10, alpha: 0, duration: 380, ease: 'Quad.easeIn', onComplete: () => old.destroy() });
      });
      job.cue(at + 300, () => {
        this.buildOrder(next.form);
        this.ticket!.setAlpha(0).setX(x0 + 520);
        job.tween({ targets: this.ticket, x: x0, alpha: 1, duration: 420, ease: 'Back.easeOut' });
      });
      at += 740;
      const t0 = at;
      next.pulled.forEach((p, k) => {
        const entry = { form: next.form, idx: p.orderIndex };
        if (!p.img) return job.cue(t0 + k * 120, () => this.landed(entry));
        at = Math.max(at, this.flyToOrder(job, p.img, entry, t0 + k * 120, p.piece));
      });
    }
    job.after(at + 20, () => job.end());
  }

  /** Где у полки помеха для ключа: замок — у правого края, деталь — на своём месте. */
  private keySpot(shelf: number, index: number) {
    const v = this.lockViews[shelf];
    return index < 0 && v ? { x: v.x, y: v.y } : this.slot(shelf, Math.max(0, index));
  }

  private wobbleShelf(i: number) {
    const g = this.shelfG[i];
    const y0 = this.layout.shelves[i].baseY;
    this.tweens.add({ targets: g, y: y0 + 5, duration: 70, yoyo: true, ease: 'Quad.easeOut', onComplete: () => g.setY(y0) });
  }

  /**
   * Слияние: дрожь, схлопывание в центр, вспышка, искры, тряска; новая деталь (img — она уже на своём месте в раскладке)
   * выпрыгивает и съезжает к стойке. at — когда детали встали; возвращает, когда всё закончится.
   */
  private playMerge(job: FxJob, fx: Effects, four: Img[], img: Img, at: number): number {
    const m = fx.merge!;
    const { x: cx, y: cy } = img;
    const rank = rankOf(m.result);
    const tint = PIECE_COLORS[colorOf(m.result)].hex;

    // 1. Предвкушение: детали дрожат и светлеют.
    job.after(at, () => {
      // Уровень знакомства со слиянием: первое слияние замедлено, плашка-значки «4 × гайка = шестерёнка».
      if (this.slowMerge) {
        this.slowMerge = false;
        this.showMergeEquation(m.piece, m.result, m.shelf);
        this.tweens.timeScale = 0.4;
        this.time.timeScale = 0.4;
      }
      four.forEach((p, k) => {
        this.tweens.killTweensOf(p);
        p.setScale(this.pieceScale);
        job.tween({ targets: p, y: p.y + (k % 2 ? 6 : -6), duration: 35, yoyo: true, repeat: 2 });
        p.setTintFill(0xffffff);
      });
    });
    job.after(at + 60, () => four.forEach((p) => p.clearTint()));
    job.after(at + 120, () => four.forEach((p) => p.setTintFill(0xfff4dc)));
    // 2. Схлопывание.
    job.after(at + 170, () =>
      four.forEach((p, k) => {
        p.clearTint();
        job.tween({ targets: p, x: cx, y: cy, rotation: (k % 2 ? 1 : -1) * 1.4, scale: this.pieceScale * 0.55, duration: 190, ease: 'Back.easeIn' });
      }),
    );
    // 3. Вспышка и новая деталь.
    job.cue(at + 370, () => {
      four.forEach((p) => p.setVisible(false));
      sfx.merge(rank);
      haptics.merge();
      const glow = this.add.image(cx, cy, 'glow').setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(55).setScale(0.4);
      this.tweens.add({ targets: glow, scale: rank === 3 ? 6 : 4.2, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => glow.destroy() });
      const ring = this.add.graphics().setDepth(56).setPosition(cx, cy);
      const ringR = { r: 20 };
      this.tweens.add({
        targets: ringR,
        r: this.layout.piece * (rank === 3 ? 1.8 : 1.3),
        duration: 380,
        ease: 'Cubic.easeOut',
        onUpdate: (tw) => {
          ring.clear();
          ring.lineStyle(10 * (1 - tw.progress) + 2, 0xffffff, 1 - tw.progress);
          ring.strokeCircle(0, 0, ringR.r);
        },
        onComplete: () => ring.destroy(),
      });
      this.sparks.setParticleTint(tint);
      this.sparks.explode(rank === 3 ? 26 : 16, cx, cy);
      this.sparks.setParticleTint(0xffffff);
      this.sparks.explode(rank === 3 ? 12 : 6, cx, cy);
      this.cameras.main.shake(rank === 3 ? 220 : 120, rank === 3 ? 0.008 : 0.004);
      if (rank === 3) this.cameras.main.zoomTo(1.025, 90, 'Quad.easeOut', false, (_c, p) => p === 1 && this.cameras.main.zoomTo(1, 220));
      // Скорость после замедленного слияния возвращается сама, если игрок не сделал ход раньше.
      if (this.time.timeScale !== 1) this.time.delayedCall(900, () => this.normalSpeed());
      img.setVisible(true);
      job.tween({ targets: img, scale: this.pieceScale * 1.4, rotation: { from: -0.6, to: SHELF_TILT }, duration: 220, ease: 'Back.easeOut' });
    });
    job.after(at + 610, () => job.tween({ targets: img, scale: this.pieceScale, duration: 140, ease: 'Quad.easeOut' }));
    // Деталь из заказа улетает в бланк (deliver, когда задача закончится).
    if (fx.delivered) return at + 700;
    // Иначе съезжает к стойке и встаёт на своё место.
    job.after(at + 760, () => {
      const k = this.pieces[m.shelf].indexOf(img);
      const pos = this.slot(m.shelf, Math.max(0, k));
      job.tween({ targets: img, x: pos.x, y: pos.y, rotation: SHELF_TILT - (Math.PI * 2) / 3, duration: 300, ease: 'Bounce.easeOut' });
    });
    return at + 1100;
  }

  /** Полёт детали в позицию бланка (at — через сколько стартует). Возвращает, когда она на бланке. */
  private flyToOrder(job: FxJob, img: Img, entry: { form: number; idx: number }, at: number, piece?: string): number {
    job.temp(img);
    let trail: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
    const endScale = 118 / PIECE_TEX;
    const slotOf = () => this.orderSlots[entry.idx] ?? this.orderSlots[0];
    const land = job.step(() => {
      const slot = slotOf();
      job.release(img);
      // Деталь «прилипает» к листу: сплющивается о бумагу и растворяется в позиции бланка (этап 10Б.3).
      img.setPosition(slot.x, slot.y).setDepth(62).setRotation(0).setScale(endScale * 1.2, endScale * 0.78);
      this.tweens.add({ targets: img, scaleX: endScale, scaleY: endScale, alpha: 0, duration: 160, ease: 'Quad.easeOut', onComplete: () => img.destroy() });
      if (trail) {
        const tr = trail;
        job.release(tr);
        tr.stop();
        this.time.delayedCall(400, () => tr.destroy());
      }
      sfx.deliver();
      this.sparks.setParticleTint(C.star);
      this.sparks.explode(14, slot.x, slot.y);
      this.landed(entry);
    });
    const start = () => {
      const slot = slotOf();
      if (piece) img.setTexture(pieceKey(piece)).clearTint();
      this.tweens.killTweensOf(img);
      const from = { x: img.x, y: img.y };
      const ctrl = { x: (from.x + slot.x) / 2 + (slot.x > from.x ? -160 : 160), y: Math.min(from.y, slot.y) - 220 };
      const startScale = img.scale;
      const color = colorOf((this.formItems()[entry.idx] ?? this.formItems()[0]).piece);
      trail = job.temp(
        this.add.particles(0, 0, 'spark', {
          follow: img,
          lifespan: 360,
          scale: { start: 0.9, end: 0 },
          alpha: { start: 0.9, end: 0 },
          tint: [0xffffff, PIECE_COLORS[color].hex],
          frequency: 22,
          blendMode: Phaser.BlendModes.ADD,
        }),
      );
      trail.setDepth(61);
      img.setDepth(62);
      job.counter({
        from: 0,
        to: 1,
        duration: 620,
        ease: 'Cubic.easeIn',
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          const p = this.bezier(from, ctrl, slot, t);
          img.setPosition(p.x, p.y).setScale(startScale + (endScale - startScale) * t);
          img.rotation = t * Math.PI * 2;
        },
        onComplete: land,
      });
    };
    if (at > 0) job.after(at, start);
    else start();
    return at + 650;
  }

  /** Деталь дошла до бланка: позиция отмечается. */
  private landed(entry: { form: number; idx: number }) {
    const i = this.landing.findIndex((l) => l.form === entry.form && l.idx === entry.idx);
    if (i >= 0) this.landing.splice(i, 1);
    this.refreshOrder(true, entry.form === this.shownForm ? entry.idx : undefined);
  }

  private undo() {
    // Заказ уже собран (победа покажется, когда долетит деталь) — отменять нечего.
    if (this.ended || !this.history.length || isWon(this.state)) return;
    this.cancelPress();
    this.finishAll(true);
    this.landing = [];
    this.idlePending = false;
    this.normalSpeed();
    this.closeOverlay();
    this.hideHand();
    this.clearToast();
    const prev = this.state;
    this.state = this.history.pop()!;
    this.over = false;
    this.undos++;
    this.selected = null;
    this.spareSel = null;
    this.keyArmed = false;
    this.setMagnetArmed(false);
    sfx.undo();
    const changed = new Set<number>();
    this.state.shelves.forEach((s, i) => s !== prev.shelves[i] && changed.add(i));
    this.buildPieces(changed);
    if ((this.state.form ?? 0) !== this.shownForm || !this.ticket) this.buildOrder();
    this.renderSpare();
    this.drawHighlights();
    this.refreshOrder(false);
    this.refreshHud();
    this.undoBtn.setBadge(null);
    this.undoBtn.pulse(false);
    this.bumpMoves();
    this.checkSync();
    this.tutorialStep();
  }

  private restartLevel() {
    // Заказ собран, деталь ещё летит — окно победы сейчас появится.
    if (isWon(this.state) && !this.ended) return;
    sfx.tap();
    // Кнопка «Заново» вверху: если уже сделан ход — короткое подтверждение, чтобы не потерять ходы случайно.
    if (!this.ended && !this.overlay && this.state.moves > 0) {
      const m = this.modal(t('restart_confirm'));
      m.buttons([
        new Button(this, 0, 0, { w: 300, h: 120, icon: 'restart', label: t('btn_restart'), primary: true, onClick: () => this.scene.restart({ levelIndex: this.levelIndex, retry: true }) }),
        new Button(this, 0, 0, { w: 300, h: 120, label: t('cancel'), onClick: () => this.closeOverlay() }),
      ]);
      m.open();
      return;
    }
    this.scene.restart({ levelIndex: this.levelIndex, retry: true });
  }

  private goMenu() {
    if (isWon(this.state) && !this.ended) return;
    sfx.tap();
    this.scene.start('Menu');
  }

  // -------------------------------------------------------------------------
  // Магнит и подсказка

  private onMagnet() {
    if (this.over || this.ended || this.state.magnets <= 0) return;
    this.cancelPress();
    this.finishAll();
    this.hideHand();
    if (this.selected !== null) this.deselect(false);
    this.spareSel = null;
    this.keyArmed = false;
    this.keyBtn?.pulse(false);
    this.setMagnetArmed(!this.magnetArmed);
    sfx.tap();
    this.tutorialStep();
  }

  private setMagnetArmed(v: boolean) {
    this.magnetArmed = v;
    this.magnetBtn?.pulse(v);
    this.drawHighlights();
  }

  /** Ключ: взять в руку (подсвечены полки с ржавчиной), тап по такой полке снимает ржавчину с верхней ржавой детали. */
  private onKey() {
    if (this.over || this.ended || this.state.keys <= 0) return;
    this.cancelPress();
    this.finishAll();
    this.hideHand();
    this.clearToast();
    if (this.selected !== null) this.deselect(false);
    this.spareSel = null;
    if (this.magnetArmed) this.setMagnetArmed(false);
    this.setKeyArmed(!this.keyArmed);
    sfx.tap();
  }

  private setKeyArmed(v: boolean) {
    this.keyArmed = v;
    this.keyBtn?.pulse(v);
    this.drawHighlights();
  }

  private onHint() {
    if (this.over || this.ended || this.overlay) return;
    this.cancelPress();
    this.finishAll();
    this.hintBtn.pulse(false);
    this.clearToast();
    // Повтор подсказки из того же положения — бесплатно; иначе нужна подсказка (на уровнях 1–10 — без лимита).
    const repeat = this.hintPaidAt === this.state;
    if (!repeat && !hintsFree(this.level.id) && hintsLeft() <= 0) {
      sfx.tap();
      this.showBuyHint();
      return;
    }
    sfx.hint();
    if (this.selected !== null) this.deselect(false);
    if (this.spareSel !== null) {
      this.spareSel = null;
      this.drawHighlights();
    }
    const h = hint(this.state, this.remaining());
    if (h.kind === 'action') {
      if (!repeat) this.payHint();
      this.showGuide(h.action, 3);
      return;
    }
    // Из текущего положения не успеть — ищем ближайшее решаемое состояние в истории.
    for (let k = 1; k <= this.history.length; k++) {
      const s = this.history[this.history.length - k];
      if (solvableFrom(s, this.remaining(s))) {
        if (!repeat) this.payHint();
        this.showToast(t('hint_undo', { n: k }));
        this.undoBtn.setBadge(String(k)).pulse(true);
        this.pointHand([{ x: this.undoBtn.x, y: this.undoBtn.y }], 3);
        return;
      }
    }
    // Ничего не подсказали («начни заново») — подсказка не тратится.
    this.showToast(t('hint_restart'));
  }

  /** Подсказка показана: списать (бесплатную на сегодня, потом из запаса; на уровнях 1–10 — бесплатно) и записать в лог. */
  private payHint() {
    const from = hintsFree(this.level.id) ? 'tutorial' : (spendHint() ?? 'free');
    this.hintPaidAt = this.state;
    this.hintUsed = true;
    logEvent({ ev: 'hint_used', level: this.logId, attempt: this.attempt, moves: this.state.moves, hint: from });
    this.refreshHud();
  }

  /** Подсказки кончились: завтра снова бесплатные — или купить в запас за монеты. */
  private showBuyHint() {
    const m = this.modal(t('hints_out_title'));
    m.text(t('hints_out_text', { n: FREE_HINTS_PER_DAY }), TYPE.body, C.textDim, 3);
    const price = richText(this, 0, 0, `${HINT_PRICE} {coin}`, TYPE.body * 1.2, '#ffe8b0', true);
    m.add(price, price.height);
    m.buttons([
      new Button(this, 0, 0, {
        w: 320,
        h: 120,
        icon: 'bulb',
        label: t('hints_buy'),
        primary: true,
        onClick: () => {
          if (!buyHintNow()) {
            this.closeOverlay();
            showNotEnough(this, 'coins', HINT_PRICE - balance(SaveService.load().economy, 'coins'));
            return;
          }
          sfx.star(1);
          this.closeOverlay();
          this.refreshHud();
          this.onHint();
        },
      }),
      new Button(this, 0, 0, { w: 300, h: 120, label: t('close'), onClick: () => this.closeOverlay() }),
    ]);
    // Подсказка за ролик (этап 11.1): одна в запас — и сразу показываем её.
    const ad = rewardedButton(this, 0, 0, {
      place: 'hint',
      label: t('hint_ad'),
      w: 640,
      h: 110,
      level: this.logId || undefined,
      onReward: () => {
        SaveService.update((d) => void (d.economy.hints.bank += 1));
        sfx.star(1);
        this.closeOverlay();
        this.refreshHud();
        this.onHint();
      },
    });
    if (ad) m.buttons([ad]);
    m.open();
  }

  /** Начало уровня: карточки правил новой механики (один раз), карточка цели, затем обучение рукой. */
  private beginLevel() {
    if (this.ended) return;
    // Карточка правил — один раз; на уровне знакомства — ещё раз после первого поражения.
    let rules = this.daily ? [] : pendingRules(this.level.id);
    if (!this.daily && !rules.length && lossStreak(this.level.id) === 1) rules = rulesOfLevel(this.level.id);
    if (rules.length) {
      this.game.events.once(RULES_CLOSED, () => this.showGoalCard());
      this.scene.launch('Rules', { cards: rules, from: 'Game' });
      this.scene.pause();
    } else this.showGoalCard();
  }

  /**
   * Карточка цели перед уровнем: что собрать (детали заказа), лимит ходов, магнит. Не исчезает сама — закрывается
   * кнопкой «Старт» (или Enter/пробел); до этого ходить нельзя. На уровне 1 карточки нет: там учит рука, без текста.
   */
  private showGoalCard() {
    if (this.ended || this.level.tutorial === 'moves') return this.startPlay();
    // Повтор: цель уже знакома — бланк коротко вспыхивает, и игра сразу доступна.
    if (this.retry) {
      const k = this.L.ticket.scale;
      this.tweens.add({ targets: this.ticket, scale: k * 1.08, duration: 180, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
      return this.startPlay();
    }
    const m = new Modal(this, { closable: false, w: 880 });
    m.title(t('goal_title'));
    m.text(t(hasQueue(this.state) ? 'goal_queue' : 'goal_order'), TYPE.body, C.textDim, 2);
    // С очередью — бланки по порядку через стрелку (детали мельче, чтобы ряд поместился).
    const forms = hasQueue(this.state) ? this.state.forms : [this.level.order];
    const many = forms.flat().length > 3;
    const icons: { obj: Phaser.GameObjects.Container; w: number }[] = [];
    forms.forEach((f, fi) => {
      if (fi > 0) icons.push({ obj: this.add.container(0, 0, [text(this, 0, 0, '→', 52, C.textDim)]), w: 50 });
      for (const o of f) {
        const c = this.add.container(0, 0);
        c.add(this.add.image(0, 0, pieceKey(o.piece)).setScale((many ? 100 : 130) / PIECE_TEX));
        c.add(text(this, many ? 46 : 58, many ? 36 : 44, `×${o.count}`, many ? 34 : 44, C.text));
        icons.push({ obj: c, w: many ? 130 : 170 });
      }
    });
    m.row(icons, 160, 30);
    if (this.limit !== null) m.text(t('goal_moves', { n: this.limit }), TYPE.body, C.text, 2, true);
    if (this.level.magnet) m.text(t('goal_magnet', { n: this.state.magnets }), TYPE.caption, C.textDim, 2);
    const shownAt = Date.now();
    let done = false;
    const start = () => {
      if (done) return;
      done = true;
      sfx.tap();
      this.input.keyboard?.off('keydown-ENTER', start);
      this.input.keyboard?.off('keydown-SPACE', start);
      // Время уровня — с «Старт»: чтение карточки не в счёт.
      this.startTime += Date.now() - shownAt;
      m.close(true);
      this.goalCard = undefined;
      this.time.delayedCall(300, () => this.startPlay());
    };
    m.buttons([new Button(this, 0, 0, { w: 420, h: 130, icon: 'play', label: t('goal_start'), primary: true, fontSize: 52, onClick: start })]);
    this.input.keyboard?.on('keydown-ENTER', start);
    this.input.keyboard?.on('keydown-SPACE', start);
    this.events.once('shutdown', () => {
      this.input.keyboard?.off('keydown-ENTER', start);
      this.input.keyboard?.off('keydown-SPACE', start);
    });
    this.goalCard = m;
    m.open();
  }

  /**
   * Игра пошла (после «Старт»): подсветка новинок уровня, рука-обучение, помощь на уровне знакомства —
   * рука сама показывает ход после 10 с без хода и сразу, если уровень уже проигран 2 раза подряд.
   */
  private startPlay() {
    if (this.ended) return;
    this.lastActive = this.time.now;
    this.teachIntro();
    this.teachBoosters();
    this.tutorialStep();
    const intro = this.level.intro.length > 0 && this.level.tutorial !== 'moves';
    if (!intro) return;
    if (!this.daily && lossStreak(this.level.id) >= 2) this.time.delayedCall(600, () => this.autoHint());
    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.ended || this.busy || this.goalCard || this.overlay || this.hand.visible || this.guide.length) return;
        if (this.time.now - this.lastActive >= 10_000) this.autoHint();
      },
    });
  }

  /**
   * Бустеры после покупки (окно «Инструменты»): на первом уровне, где бустер помогает, — плашка и рука. Магнит
   * с 2+ зарядами и ключ на уровне с ржавчиной помогают с начала уровня; запасная полка — когда свободных полок
   * не осталось (teachSpare после хода).
   */
  private teachBoosters() {
    if (this.level.tutorial) return;
    const above = (b: Button) => ({ x: b.x, y: b.y - 70 });
    // Первый уровень после обучения: подсказки теперь считаются (число на значке кнопки).
    if (!hintsFree(this.level.id) && !tipSeen('hints_limit')) {
      markTip('hints_limit');
      const btn = this.hintBtn;
      this.plaques.push({ text: t('hints_limit_tip', { n: FREE_HINTS_PER_DAY }), at: above(btn), before: () => btn.pulse(true), after: () => btn.pulse(false) });
    }
    if (this.magnetBtn && this.state.magnets >= 2 && !tipSeen('boost_magnet')) {
      markTip('boost_magnet');
      const btn = this.magnetBtn;
      this.plaques.push({ text: t('boost_magnet_tip', { n: this.state.magnets }), at: above(btn), before: () => btn.pulse(true), after: () => btn.pulse(false) });
    }
    if (this.keyBtn && keyTargets(this.state).length && !tipSeen('boost_key')) {
      markTip('boost_key');
      // Полка, где ключ — часть кратчайшего решения (ключ ходом не считается — решатель берёт его охотно).
      const r = solve({ ...this.state, spare: [], magnets: 0 }, { magnet: false, tools: true, maxMoves: this.remaining() ?? Infinity, maxStates: TOOL_STATES });
      const k = r.path.find((a) => a.kind === 'key');
      const shelf = k && k.kind === 'key' ? k.shelf : keyTargets(this.state)[0];
      this.plaques.push({ text: t('boost_key_tip'), at: above(this.keyBtn), after: () => this.showGuide({ kind: 'key', shelf }, 2) });
    }
    this.nextPlaque();
  }

  /** Свободных полок нет, а отложить группу — ход, после которого ещё можно выиграть: показать запасную полку. */
  private teachSpare() {
    const tr = this.tray;
    if (!tr || this.level.tutorial || tipSeen('boost_shelf') || this.state.shelves.includes('') || !this.state.spare.includes('')) return;
    const rem = this.remaining();
    const stashes = spareActions(this.state).filter((a) => a.kind === 'stash').slice(0, 4);
    for (const a of stashes) {
      const next = apply(this.state, a)!.state;
      const r = solve({ ...next, magnets: 0, keys: 0 }, { magnet: false, tools: false, maxMoves: rem === null ? Infinity : rem - 1, maxStates: TOOL_STATES / 2 });
      if (!r.solvable) continue;
      markTip('boost_shelf');
      this.plaques.push({ text: t('boost_shelf_tip'), at: { x: tr.x, y: tr.y - 70 }, after: () => this.showGuide(a, 2) });
      this.nextPlaque();
      return;
    }
  }

  /** Рука показывает следующий верный ход (помощь на уровне знакомства). */
  private autoHint() {
    if (this.ended || this.busy || this.overlay) return;
    this.lastActive = this.time.now;
    const h = hint(this.state, this.remaining());
    if (h.kind !== 'action') return;
    logEvent({ ev: 'auto_hint', level: this.logId, attempt: this.attempt, moves: this.state.moves });
    this.showGuide(h.action, 2);
  }

  /**
   * Знакомство с ящиком (уровень 31): рука показывает ход, после которого открывается ящик и уровень ещё выигрывается
   * (лучше — ход подсказки, если он сам открывает ящик); такого нет — обычная подсказка.
   */
  private boxHint() {
    if (this.ended || this.busy || this.overlay) return;
    const rem = this.remaining();
    const opens = (a: Action) => {
      const r = apply(this.state, a);
      return !!r?.fx.opened?.length && solvableFrom(r.state, rem === null ? null : rem - 1);
    };
    const h = hint(this.state, rem);
    const pick = h.kind === 'action' && h.action.kind === 'move' && opens(h.action) ? h.action : meaningfulMoves(this.state).find(opens);
    if (!pick) return this.autoHint();
    this.lastActive = this.time.now;
    logEvent({ ev: 'auto_hint', level: this.logId, attempt: this.attempt, moves: this.state.moves });
    this.showGuide(pick, 2);
  }

  /** Рука показывает перенос в покрасочную камеру, после которого уровень ещё выигрывается (знакомство, этап 10.2). */
  private paintHint() {
    if (this.ended || this.busy || this.overlay) return;
    const rem = this.remaining();
    const painty = (a: Action) => {
      const r = a.kind === 'move' ? apply(this.state, a) : null;
      return !!r?.fx.painted && solvableFrom(r.state, rem === null ? null : rem - 1);
    };
    const h = hint(this.state, rem);
    const pick = h.kind === 'action' && painty(h.action) ? h.action : meaningfulMoves(this.state).find(painty);
    if (!pick) return this.autoHint();
    this.lastActive = this.time.now;
    logEvent({ ev: 'auto_hint', level: this.logId, attempt: this.attempt, moves: this.state.moves });
    this.showGuide(pick, 2);
  }

  /** Рука показывает ход с узкой полкой (на неё или с неё), после которого уровень ещё выигрывается (знакомство, этап 10.3). */
  private narrowHint() {
    if (this.ended || this.busy || this.overlay) return;
    const rem = this.remaining();
    const slim = (a: Action) => {
      if (a.kind !== 'move' || !(this.narrowViews[a.from] || this.narrowViews[a.to])) return false;
      const r = apply(this.state, a);
      return !!r && solvableFrom(r.state, rem === null ? null : rem - 1);
    };
    const h = hint(this.state, rem);
    const pick = h.kind === 'action' && slim(h.action) ? h.action : meaningfulMoves(this.state).find(slim);
    if (!pick) return this.autoHint();
    this.lastActive = this.time.now;
    logEvent({ ev: 'auto_hint', level: this.logId, attempt: this.attempt, moves: this.state.moves });
    this.showGuide(pick, 2);
  }

  /**
   * Знакомство со смазкой (уровень 61): рука показывает ход с каплей — её перенос или деталь на неё — после которого
   * уровень ещё выигрывается (лучше — ход подсказки); такого нет — обычная подсказка.
   */
  private greaseHint() {
    if (this.ended || this.busy || this.overlay) return;
    const rem = this.remaining();
    const oily = (a: Action) => {
      if (a.kind !== 'move') return false;
      const src = this.state.shelves[a.from];
      const dst = this.state.shelves[a.to];
      if (!isGrease(src[src.length - 1]) && !(dst && isGrease(dst[dst.length - 1]))) return false;
      const r = apply(this.state, a);
      return !!r && solvableFrom(r.state, rem === null ? null : rem - 1);
    };
    const h = hint(this.state, rem);
    const pick = h.kind === 'action' && oily(h.action) ? h.action : meaningfulMoves(this.state).find(oily);
    if (!pick) return this.autoHint();
    this.lastActive = this.time.now;
    logEvent({ ev: 'auto_hint', level: this.logId, attempt: this.attempt, moves: this.state.moves });
    this.showGuide(pick, 2);
  }

  /**
   * Новинки уровня (поле intro, src/teach.ts) — по очереди, начиная с главной по смыслу уровня (INTRO_ORDER:
   * механика, лимит ходов, перетаскивание, ещё полка, позиции бланка, новый цвет): у каждой своя подсветка, у главных —
   * плашка; следующая — после касания (плашка исчезает) или через секунду, если плашки нет.
   */
  private teachIntro() {
    const intro = this.level.intro;
    if (!intro.length) return;
    const prev = LEVELS.filter((l) => l.id < this.level.id);
    const pulse = (targets: object[], k = 1.18) =>
      // Каждой детали — своя анимация: игрок может взять одну из них раньше, чем пульс закончится.
      targets.forEach((o) => this.tweens.add({ targets: o, scale: `*=${k}`, duration: 260, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' }));
    if (intro.includes('merge')) this.slowMerge = true;
    const steps: Record<string, Plaque | null> = {};
    if (intro.includes('queue') && this.nextPreview) {
      // Следующий бланк пульсирует, плашка у него, потом рука показывает первый ход.
      const pv = this.nextPreview;
      const m = pv.getWorldTransformMatrix();
      steps.queue = {
        text: t('intro_queue'),
        at: { x: m.tx, y: m.ty },
        before: () => this.tweens.add({ targets: pv, scale: 1.15, duration: 300, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' }),
        after: () => this.autoHint(),
      };
    }
    if (intro.includes('lock')) {
      // Замки пульсируют, плашка у первого, потом рука показывает первый ход.
      const views = this.lockViews.filter((v): v is LockView => !!v);
      if (views.length)
        steps.lock = {
          text: t('intro_lock', { n: this.state.locks.find((n) => n > 0) ?? 1 }),
          at: { x: views[0].x, y: views[0].y },
          before: () => views.forEach((v) => v.pulse(true)),
          after: () => {
            views.forEach((v) => v.pulse(false));
            this.autoHint();
          },
        };
    }
    if (intro.includes('box')) {
      // Ящики пульсируют, плашка у первого, потом рука показывает ход, который его откроет.
      const boxes: Phaser.GameObjects.Image[] = [];
      const spots: { x: number; y: number }[] = [];
      this.state.shelves.forEach((sh, i) =>
        [...sh].forEach((p, k) => {
          if (!isHidden(p)) return;
          boxes.push(this.pieces[i][k]);
          spots.push(this.slot(i, k));
        }),
      );
      if (spots.length) steps.box = { text: t('intro_box'), at: spots[0], before: () => pulse(boxes, 1.15), after: () => this.boxHint() };
    }
    if (intro.includes('paint')) {
      // Камеры пульсируют, плашка у первой, потом рука показывает перенос в камеру.
      const views = this.paintViews.filter((v): v is PaintView => !!v);
      if (views.length)
        steps.paint = {
          text: t('intro_paint'),
          at: { x: views[0].cx, y: views[0].cy },
          before: () => views.forEach((v) => v.pulse(true)),
          after: () => {
            views.forEach((v) => v.pulse(false));
            this.paintHint();
          },
        };
    }
    if (intro.includes('narrow')) {
      // Ящики на узких полках пульсируют, плашка у свободной части первой, потом рука показывает ход с узкой полкой.
      const views = this.narrowViews.filter((v): v is NarrowView => !!v);
      if (views.length)
        steps.narrow = {
          text: t('intro_narrow'),
          at: { x: views[0].cx, y: views[0].cy },
          before: () => views.forEach((v) => v.pulse(true)),
          after: () => {
            views.forEach((v) => v.pulse(false));
            this.narrowHint();
          },
        };
    }
    if (intro.includes('grease')) {
      // Капли смазки пульсируют, плашка у первой, потом рука показывает ход с ней.
      const drops: Phaser.GameObjects.Image[] = [];
      const spots: { x: number; y: number }[] = [];
      this.state.shelves.forEach((sh, i) =>
        [...sh].forEach((p, k) => {
          if (!isGrease(p)) return;
          drops.push(this.pieces[i][k]);
          spots.push(this.slot(i, k));
        }),
      );
      if (spots.length) steps.grease = { text: t('intro_grease'), at: spots[0], before: () => pulse(drops, 1.15), after: () => this.greaseHint() };
    }
    if (intro.includes('rust')) {
      const rusty: Phaser.GameObjects.Image[] = [];
      const spots: { x: number; y: number }[] = [];
      for (let i = 0; i < this.state.shelves.length; i++)
        for (let k = 0; k < this.state.shelves[i].length; k++) {
          if (!isRusty(this.state.shelves[i][k])) continue;
          rusty.push(this.pieces[i][k]);
          spots.push(this.slot(i, k));
        }
      if (spots.length) steps.rust = { text: t('intro_rust'), at: spots[0], before: () => pulse(rusty, 1.15), after: () => this.autoHint() };
    }
    if (intro.includes('limit')) steps.limit = { text: t('intro_limit'), at: { x: this.gauge.x - 110 * this.gauge.scale, y: this.gauge.y }, before: () => pulse([this.gauge], 1.15) };
    if (intro.includes('drag')) {
      // Рука показывает перетаскивание: тянем крайнюю группу к полке, куда её можно переложить.
      const h = hint(this.state, this.remaining());
      if (h.kind === 'action' && h.action.kind === 'move') {
        const a = h.action;
        steps.drag = { text: t('intro_drag'), at: this.slot(a.from, this.state.shelves[a.from].length - 1), before: () => this.showGuide(a, 2, true) };
      }
    }
    if (intro.includes('shelf')) {
      const from = Math.max(0, ...prev.map((l) => l.shelves.length));
      const L = this.layout;
      const fresh = L.shelves.slice(from, Math.min(this.level.shelves.length, L.shelves.length));
      if (fresh.length) {
        const b = fresh[0];
        steps.shelf = {
          text: t('intro_shelf'),
          at: { x: b.x, y: b.baseY - b.rowH / 2 },
          before: () =>
            fresh.forEach((sb) => {
              const g = this.add.graphics().setDepth(3);
              g.lineStyle(8, C.primary, 1);
              g.strokeRoundedRect(sb.left - 14, sb.baseY - sb.rowH + 18, sb.right - sb.left + 28, sb.rowH - 4, 18);
              this.tweens.add({ targets: g, alpha: 0.2, duration: 420, yoyo: true, repeat: 5, onComplete: () => g.destroy() });
            }),
        };
      }
    }
    if (intro.includes('order') || intro.includes('positions')) steps.positions = { before: () => pulse(this.orderSlots.map((sl) => sl.box), 1.25) };
    if (intro.includes('color')) {
      const fresh = new Set(newColors(this.level, prev));
      steps.color = { before: () => pulse(this.pieces.flatMap((col, i) => col.filter((_, k) => fresh.has(colorOf(this.state.shelves[i][k]))))) };
    }
    for (const id of INTRO_ORDER) if (steps[id]) this.plaques.push(steps[id]!);
    this.nextPlaque();
  }

  /** Прямоугольники деталей на стеллаже — плашки обучения их не закрывают. */
  private pieceRects(): Rect[] {
    const p = this.layout.piece;
    return this.state.shelves.flatMap((sh, i) => [...sh].map((_, k) => {
      const c = this.slot(i, k);
      return { x: c.x - p / 2, y: c.y - p / 2, w: p, h: p };
    }));
  }

  /**
   * Следующая новинка из очереди: подсветка (before), затем плашка (если есть) — не поверх деталей (placePlaque:
   * над целью, под ней, сбоку или по свободному месту), к цели — стрелка. Плашка исчезает после первого касания.
   */
  private nextPlaque() {
    if (this.plaqueC || !this.plaques.length || this.ended) return;
    const p = this.plaques.shift()!;
    p.before?.();
    if (!p.text && !p.build) {
      p.after?.();
      this.time.delayedCall(1000, () => this.nextPlaque());
      return;
    }
    const c = p.build ? p.build() : this.raccoonSays(p.text ?? '');
    const inner = c.getBounds();
    const w = Math.max(160, inner.width + 60);
    const h = inner.height + 40;
    const at = p.at ?? { x: W / 2, y: this.L.band.bottom };
    // Не закрываем детали и спидометр (на него смотрят при знакомстве с лимитом).
    const gr = 104 * this.gauge.scale + 8;
    const obstacles = [...this.pieceRects(), { x: this.gauge.x - gr, y: this.gauge.y - gr, w: gr * 2, h: gr * 2 }];
    const pos = placePlaque(at, { w, h }, obstacles, { left: 14, right: W - 14, top: this.L.hudY + 70, bottom: this.L.btnTop - 10 });
    const g = this.add.graphics();
    // Картинками (10В.5) — облачко bubble, хвостик в сторону цели; иначе бумажная плашка.
    const art = bubbleArt(this, 0, 0, w, h, { flipX: at.x > pos.x, up: at.y < pos.y, k: 0.4 });
    if (!art) {
      g.fillStyle(0x000000, 0.3);
      g.fillRoundedRect(-w / 2 + 5, -h / 2 + 8, w, h, 22);
      g.fillStyle(C.paper, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 22);
    }
    // Стрелка от края плашки к цели (пунктир и наконечник).
    const from = arrowStart(pos, { w, h }, at);
    const dx = at.x - from.x;
    const dy = at.y - from.y;
    const len = Math.hypot(dx, dy);
    if (len > 24) {
      const ux = dx / len;
      const uy = dy / len;
      g.fillStyle(C.paper, 1);
      for (let d = 8; d < len - 34; d += 22) g.fillCircle(from.x - pos.x + ux * d, from.y - pos.y + uy * d, 5);
      const tip = { x: at.x - pos.x - ux * 14, y: at.y - pos.y - uy * 14 };
      g.fillTriangle(tip.x, tip.y, tip.x - ux * 30 - uy * 16, tip.y - uy * 30 + ux * 16, tip.x - ux * 30 + uy * 16, tip.y - uy * 30 - ux * 16);
    }
    const box = this.add
      .container(pos.x, pos.y, [...(art ? [art.plate] : []), g, c])
      .setDepth(86)
      .setAlpha(0);
    this.plaqueC = box;
    this.tweens.add({ targets: box, alpha: 1, duration: 240 });
    this.input.once('pointerdown', () => {
      this.plaqueC = undefined;
      this.tweens.add({ targets: box, alpha: 0, duration: 160, onComplete: () => box.destroy() });
      p.after?.();
      this.time.delayedCall(600, () => this.nextPlaque());
    });
  }

  /** Плашка с текстом — реплика енота-механика: его голова слева от текста (этап 9.1). */
  /** Рисованный енот в позе (только енот по умолчанию — см. artRaccoon.ts) или null. */
  private raccoonPose(pose: RaccoonPose) {
    return raccoonArt(this, pose, true);
  }

  private raccoonSays(str: string) {
    const label = text(this, 0, 0, str, 38, C.ink, true, { w: 540, lines: 2 });
    const F = 84;
    const total = F + 18 + label.width;
    // Обучение: рисованный енот показывает лапой (поза point), иначе — голова в коде.
    const bust = raccoonBust(this, 'point');
    const face = bust ? this.add.image(-total / 2 + F / 2, 2, bust).setScale((F * 1.1) / BUST_TEX) : faceImage(this, -total / 2 + F / 2, 2, F);
    label.setX(-total / 2 + F + 18 + label.width / 2);
    return this.add.container(0, 0, [face, label]);
  }

  /** Обучение: на уровне 1 подсказка показывает каждый ход, на уровне 6 — магнит. */
  private tutorialStep() {
    if (this.ended || this.over || this.busy) return;
    if (this.level.tutorial === 'moves' && !this.magnetArmed) {
      const h = hint(this.state, this.remaining());
      if (h.kind === 'action' && h.action.kind === 'move' && (this.selected === null || this.selected === h.action.from)) {
        this.showGuide(h.action, -1);
      }
    } else if (this.level.tutorial === 'magnet' && this.state.magnets > 0 && this.magnetBtn) {
      const targets = magnetTargets(this.state).sort((a, b) => magnetCount(this.state, b) - magnetCount(this.state, a));
      if (!targets.length) return;
      if (this.magnetArmed) this.showGuide({ kind: 'magnet', shelf: targets[0] }, -1);
      else if (this.selected === null) this.pointHand([{ x: this.magnetBtn.x, y: this.magnetBtn.y }], -1);
    }
  }

  private shelfPoint(i: number) {
    const n = this.state.shelves[i].length;
    return this.slot(i, Math.max(0, n - 1));
  }

  /** Контрольная точка дуги перелёта: деталь выносится вправо из стеллажа и заходит обратно. */
  private arcCtrl(a: { x: number; y: number }, b: { x: number; y: number }) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return { x: Math.max(a.x, b.x) + 110 + Math.abs(dy) * 0.18, y: (a.y + b.y) / 2 - 50 - Math.abs(dx) * 0.1 };
  }

  /** Дуга подсказки — шире полёта, чтобы стрелка между соседними полками была длинной и заметной. */
  private guideCtrl(a: { x: number; y: number }, b: { x: number; y: number }) {
    return { x: Math.max(a.x, b.x) + 210 + Math.abs(b.y - a.y) * 0.12, y: (a.y + b.y) / 2 };
  }

  private bezier(a: { x: number; y: number }, c: { x: number; y: number }, b: { x: number; y: number }, t: number) {
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
  }

  /**
   * Наглядная подсказка действия (обучение и кнопка «Подсказка»):
   * подсвечена группа, которую надо взять, стрелка по дуге показывает, куда она полетит,
   * на месте назначения — полупрозрачные «призраки» деталей, а палец тянет деталь по стрелке.
   */
  private showGuide(a: Action, loops: number, forceDrag = false) {
    this.hideHand();
    const r = apply(this.state, a);
    if (!r) return;
    if (a.kind === 'key' || a.kind === 'stash' || a.kind === 'unstash') return this.showToolGuide(a, r.fx, loops);
    const moved = r.fx.moved;
    // Откуда: место детали на полке, а если группа уже выдвинута (выбрана) — её выдвинутое положение.
    const sources = moved.map((m) => {
      const p = this.slot(m.from, m.fromIndex);
      if (this.selected !== m.from) return p;
      return { x: p.x + this.layout.pull, y: p.y - this.layout.pull * SHELF_SLOPE - this.layout.piece * 0.16 };
    });
    const targets = moved.map((m) => this.slot(m.to, m.toIndex));
    const size = this.layout.piece;
    moved.forEach((m, j) => {
      // Тёплое свечение под деталями, которые нужно взять.
      const glow = this.add.image(sources[j].x, sources[j].y, 'glow').setTint(0xffd66b).setBlendMode(Phaser.BlendModes.ADD).setDepth(9);
      glow.setScale((size / 128) * 2.1).setAlpha(0.5);
      this.guideTween(this.tweens.add({ targets: glow, alpha: 0.95, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
      // «Призрак» детали на месте, куда она встанет.
      const ghost = this.add.image(targets[j].x, targets[j].y, pieceKey(m.piece)).setScale(this.pieceScale).setRotation(SHELF_TILT).setDepth(9).setAlpha(0.2);
      this.guideTween(this.tweens.add({ targets: ghost, alpha: 0.55, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
      this.guide.push(glow, ghost);
    });
    // Стрелка — по одной с каждой полки-источника (у магнита их может быть несколько).
    const seen = new Set<number>();
    moved.forEach((m, j) => {
      if (seen.has(m.from)) return;
      seen.add(m.from);
      this.guideArrow(sources[j], targets[j]);
    });
    if (a.kind === 'move') {
      // Уровень 1 учит тапам: рука нажимает на полку-источник, потом на полку-цель; перетаскивание — с уровня 2.
      if (this.selected === a.from) this.pointHand([targets[0]], loops);
      else if (this.level.tutorial === 'moves' && !forceDrag) this.pointHand([sources[0], targets[0]], loops);
      else this.dragHand(sources[0], targets[0], loops);
    } else if (a.kind === 'magnet') {
      if (this.magnetArmed) this.pointHand([this.shelfPoint(a.shelf)], loops);
      else if (this.magnetBtn) this.pointHand([{ x: this.magnetBtn.x, y: this.magnetBtn.y }, this.shelfPoint(a.shelf)], loops);
    }
  }

  /** Подсказка бустера: ключ — свечение на ржавой детали и рука с кнопки; запасная полка — стрелка в лоток или из него. */
  private showToolGuide(a: Action, fx: Effects, loops: number) {
    const size = this.layout.piece;
    const glowAt = (p: { x: number; y: number }) => {
      const glow = this.add.image(p.x, p.y, 'glow').setTint(0xffd66b).setBlendMode(Phaser.BlendModes.ADD).setDepth(9);
      glow.setScale((size / 128) * 2.1).setAlpha(0.5);
      this.guideTween(this.tweens.add({ targets: glow, alpha: 0.95, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
      this.guide.push(glow);
    };
    if (a.kind === 'key' && fx.unrust) {
      const p = this.keySpot(a.shelf, fx.unrust.index);
      glowAt(p);
      if (this.keyArmed || !this.keyBtn) this.pointHand([p], loops);
      else this.pointHand([{ x: this.keyBtn.x, y: this.keyBtn.y }, p], loops);
      return;
    }
    if (!fx.spare || !this.tray) return;
    const sp = fx.spare;
    const cell = this.trayCell(sp.slot);
    if (a.kind === 'stash') {
      const sources = Array.from({ length: sp.count }, (_, j) => {
        const p = this.slot(sp.shelf, sp.shelfIndex + j);
        return this.selected === sp.shelf ? { x: p.x + this.layout.pull, y: p.y - this.layout.pull * SHELF_SLOPE - size * 0.16 } : p;
      });
      sources.forEach(glowAt);
      const src = sources[sources.length - 1];
      this.guideArrow(src, cell);
      if (this.selected === sp.shelf) this.pointHand([cell], loops);
      else this.dragHand(src, cell, loops);
      return;
    }
    glowAt(cell);
    const targets = Array.from({ length: sp.count }, (_, j) => this.slot(sp.shelf, sp.shelfIndex + j));
    targets.forEach((p) => {
      const ghost = this.add.image(p.x, p.y, pieceKey(sp.piece)).setScale(this.pieceScale).setRotation(SHELF_TILT).setDepth(9).setAlpha(0.2);
      this.guideTween(this.tweens.add({ targets: ghost, alpha: 0.55, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
      this.guide.push(ghost);
    });
    this.guideArrow(cell, targets[0]);
    if (this.spareSel === sp.slot) this.pointHand([targets[0]], loops);
    else this.pointHand([cell, targets[0]], loops);
  }

  /** Стрелка по дуге перелёта с бегущим пунктиром и наконечником. */
  private guideArrow(a: { x: number; y: number }, b: { x: number; y: number }) {
    const c = this.guideCtrl(a, b);
    const gap = this.layout.piece * 0.42;
    // Обрезаем концы, чтобы стрелка начиналась и заканчивалась у края детали.
    let t0 = 0;
    while (t0 < 0.5 && Phaser.Math.Distance.BetweenPoints(this.bezier(a, c, b, t0), a) < gap) t0 += 0.01;
    let t1 = 1;
    while (t1 > 0.5 && Phaser.Math.Distance.BetweenPoints(this.bezier(a, c, b, t1), b) < gap) t1 -= 0.01;
    const N = 48;
    const pts = Array.from({ length: N + 1 }, (_, k) => this.bezier(a, c, b, t0 + ((t1 - t0) * k) / N));
    const len = [0];
    for (let k = 1; k <= N; k++) len.push(len[k - 1] + Phaser.Math.Distance.BetweenPoints(pts[k - 1], pts[k]));
    const tip = pts[N];
    const back = pts[N - 4];
    const ang = Math.atan2(tip.y - back.y, tip.x - back.x);
    const head = (size: number) => [
      tip.x + Math.cos(ang) * size * 0.35,
      tip.y + Math.sin(ang) * size * 0.35,
      tip.x + Math.cos(ang + 2.5) * size,
      tip.y + Math.sin(ang + 2.5) * size,
      tip.x + Math.cos(ang - 2.5) * size,
      tip.y + Math.sin(ang - 2.5) * size,
    ] as const;
    const g = this.add.graphics().setDepth(86);
    const DASH = 46;
    const draw = (off: number) => {
      g.clear();
      g.lineStyle(22, 0x2a1408, 0.4);
      g.strokePoints(pts);
      g.lineStyle(12, 0xffd66b, 1);
      for (let k = 1; k <= N - 2; k++) {
        const mid = (len[k - 1] + len[k]) / 2;
        if ((((mid - off) % DASH) + DASH) % DASH < 28) g.lineBetween(pts[k - 1].x, pts[k - 1].y, pts[k].x, pts[k].y);
      }
      g.fillStyle(0x2a1408, 0.55);
      g.fillTriangle(...head(52));
      g.fillStyle(0xffd66b, 1);
      g.fillTriangle(...head(40));
    };
    draw(0);
    this.guide.push(g);
    this.guideTween(this.tweens.addCounter({ from: 0, to: DASH, duration: 650, repeat: -1, onUpdate: (tw) => draw(tw.getValue() ?? 0) }));
  }

  private guideTween(tw: Phaser.Tweens.Tween) {
    this.guideTweens.push(tw);
  }

  private clearGuide() {
    for (const tw of this.guideTweens) tw.remove();
    this.guideTweens = [];
    for (const o of this.guide) o.destroy();
    this.guide = [];
  }

  /** Палец нажимает на деталь, тянет её по стрелке и отпускает на месте назначения. */
  private dragHand(a: { x: number; y: number }, b: { x: number; y: number }, loops: number) {
    const token = ++this.handToken;
    this.tweens.killTweensOf(this.hand);
    const c = this.guideCtrl(a, b);
    const off = 20;
    this.hand.setFlipY(false).setOrigin(HAND_TIP.x, HAND_TIP.y).setVisible(true);
    const cycle = (left: number) => {
      if (token !== this.handToken) return;
      if (left <= 0) {
        this.hand.setVisible(false);
        return;
      }
      this.hand.setPosition(a.x + off, a.y + off + 30).setAlpha(0).setScale(0.8);
      const alive = () => token === this.handToken;
      // Появился → нажал → тянет по дуге → отпустил → исчез.
      this.tweens.add({
        targets: this.hand,
        y: a.y + off,
        alpha: 1,
        duration: 260,
        ease: 'Sine.easeOut',
        onComplete: () =>
          alive() &&
          this.tweens.add({
            targets: this.hand,
            scale: 0.66,
            duration: 140,
            ease: 'Quad.easeOut',
            onComplete: () =>
              alive() &&
              this.tweens.addCounter({
                from: 0,
                to: 1,
                duration: 900,
                ease: 'Sine.easeInOut',
                onUpdate: (tw) => {
                  if (!alive()) return;
                  const p = this.bezier(a, c, b, tw.getValue() ?? 0);
                  this.hand.setPosition(p.x + off, p.y + off);
                },
                onComplete: () =>
                  alive() &&
                  this.tweens.add({
                    targets: this.hand,
                    scale: 0.8,
                    duration: 160,
                    ease: 'Back.easeOut',
                    hold: 260,
                    onComplete: () =>
                      alive() &&
                      this.tweens.add({
                        targets: this.hand,
                        alpha: 0,
                        duration: 220,
                        onComplete: () => alive() && this.time.delayedCall(260, () => cycle(left - 1)),
                      }),
                  }),
              }),
          }),
      });
    };
    cycle(loops < 0 ? Infinity : loops);
  }

  /** Рука по очереди «нажимает» на точки. loops = −1 — бесконечно (обучение). */
  private pointHand(points: { x: number; y: number }[], loops: number) {
    const token = ++this.handToken;
    this.tweens.killTweensOf(this.hand);
    // У нижних кнопок рука переворачивается и показывает сверху, чтобы не уходить за край экрана.
    const aim = (p: { y: number }) => {
      const flip = p.y > this.btnY - 200;
      this.hand.setFlipY(flip).setOrigin(HAND_TIP.x, flip ? 1 - HAND_TIP.y : HAND_TIP.y);
      return flip ? -20 : 20;
    };
    this.hand.setVisible(true).setAlpha(0).setScale(0.8);
    const o0 = aim(points[0]);
    this.hand.setPosition(points[0].x + 60, points[0].y + o0 * 4.5);
    let i = 0;
    let left = loops * points.length;
    const next = () => {
      if (token !== this.handToken) return;
      if (loops >= 0 && left-- <= 0) {
        this.tweens.add({ targets: this.hand, alpha: 0, duration: 200, onComplete: () => token === this.handToken && this.hand.setVisible(false) });
        return;
      }
      const p = points[i % points.length];
      i++;
      const offset = aim(p);
      this.tweens.add({
        targets: this.hand,
        x: p.x + Math.abs(offset),
        y: p.y + offset,
        alpha: 1,
        duration: 420,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          if (token !== this.handToken) return;
          this.tweens.add({
            targets: this.hand,
            scale: 0.68,
            y: p.y + offset * 0.6,
            duration: 130,
            yoyo: true,
            hold: 80,
            ease: 'Quad.easeOut',
            onComplete: () => this.time.delayedCall(points.length === 1 ? 380 : 160, next),
          });
        },
      });
    };
    next();
  }

  private hideHand() {
    this.handToken++;
    this.tweens.killTweensOf(this.hand);
    this.hand.setVisible(false);
    this.clearGuide();
  }

  private showToast(msg: string) {
    this.clearToast();
    const t = text(this, W / 2, this.btnY - 150, msg, 42).setDepth(80).setAlpha(0).setName('popup');
    // Длинная подсказка переносится по ширине поля — не уходит за край экрана.
    // Слева в плашке — место под голову енота (подсказку говорит он).
    t.setBackgroundColor('rgba(40,22,10,0.85)').setPadding(124, 14, 28, 14).setWordWrapWidth(W - 320, true).setAlign('center');
    this.tweens.add({ targets: t, alpha: 1, y: this.btnY - 165, duration: 200 });
    this.toast = t;
    // Подсказка: рисованный енот задумался (поза think), иначе — голова в коде.
    const bust = raccoonBust(this, 'think');
    const face = this.add
      .image(W / 2 - t.width / 2 + 66, this.btnY - 150, bust ?? faceKey(myAvatar().id))
      .setScale(bust ? 100 / BUST_TEX : 110 / FACE_TEX)
      .setDepth(81)
      .setAlpha(0);
    this.tweens.add({ targets: face, alpha: 1, y: this.btnY - 165, duration: 200 });
    this.toastFace = face;
  }

  private clearToast() {
    this.toast?.destroy();
    this.toast = undefined;
    this.toastFace?.destroy();
    this.toastFace = undefined;
  }

  // -------------------------------------------------------------------------
  // Конец уровня

  private win() {
    if (this.ended) return;
    this.ended = true;
    this.normalSpeed();
    this.hideHand();
    const stars = starsFor(this.level, { moves: this.state.moves, limit: this.starLimit, undos: this.undos });
    // Заказ дня — награда смены (только за первое прохождение дня), прогресс уровня не трогаем.
    this.shiftReward = this.daily ? shiftWin(this.daily.world) : null;
    const reward: Reward = this.daily
      ? { coins: this.shiftReward?.coins ?? 0, bolts: this.shiftReward?.bolts ?? 0, kind: this.shiftReward ? 'first' : 'replay' }
      : recordWin(this.level.id, stars, LEVELS.length);
    this.reward = reward;
    // Заказы клиентов: победа (с механиками уровня) и заказ дня.
    // Заказы клиентов: прогресс копится молча — готовые ждут в мастерской (красный кружок на вкладке).
    orderWin(this.level, stars, reward.kind === 'better', this.hintUsed);
    if (this.shiftReward) orderEvent({ type: 'shift' });
    // Испытание (10, 20, 30 мира) — один раз шаг дороги в мастерской и бесплатный тюнинг на выбор.
    this.challengeGift = !this.daily && isChallenge(this.level.id) ? grantChallenge(String(this.level.id)) : null;
    // Реклама: счётчик уровней до межуровневой (заказ дня и обучение не считаются).
    if (!this.daily) onLevelWin(this.level.id, this.level.id <= 10);
    logEvent({
      ev: 'win',
      level: this.logId,
      attempt: this.attempt,
      ms: Date.now() - this.startTime,
      moves: this.state.moves,
      limit: this.limit ?? undefined,
      stars,
      undos: this.undos,
      coins: reward.coins,
      bolts: reward.bolts,
    });
    sfx.win();
    haptics.win();
    duckMusic(2);
    // Конфетти из стружки цветов уровня и прыжок оставшихся деталей.
    const tints = [...new Set(allOrder(this.level).map((o) => PIECE_COLORS[colorOf(o.piece)].hex)), C.star, 0xffffff];
    const confetti = this.add.particles(0, -420, 'chip', {
      x: { min: 0, max: W },
      speedY: { min: 300, max: 700 },
      speedX: { min: -120, max: 120 },
      rotate: { start: 0, end: 720 },
      lifespan: 3200,
      gravityY: 300,
      scale: { min: 0.8, max: 1.6 },
      tint: tints,
      quantity: 6,
      frequency: 30,
    });
    confetti.setDepth(95);
    this.time.delayedCall(900, () => confetti.stop());
    this.pieces.forEach((col, i) =>
      col.forEach((img, k) => this.tweens.add({ targets: img, y: img.y - 40, duration: 180, delay: i * 50 + k * 20, yoyo: true, ease: 'Quad.easeOut' })),
    );
    this.time.delayedCall(750, () => this.showWin(stars));
  }

  /**
   * Награда в окне победы: монеты и болты выпрыгивают после звёзд, число набегает от 0 (валюты — только значками).
   * Повтор без монет — короткое пояснение вместо ряда.
   */
  /**
   * Награда окна победы: слева крупно рисованный енот (pose), справа монеты и болты — значки выпрыгивают, числа
   * набегают от 0. Без енота — награда по центру.
   */
  private addRewardRow(m: Modal, delay: number, pose?: string | null) {
    const parts = [
      { n: this.reward.coins, kind: 'coin' as const, color: '#ffd45a' },
      { n: this.reward.bolts, kind: 'bolt' as const, color: '#e9ecef' },
    ].filter((p) => p.n > 0);
    const RH = pose ? 330 : 130;
    const RW = pose ? 290 : 0;
    const row = this.add.container(0, 0);
    if (pose) {
      const rc = this.add.image(-m.inner / 2 + RW / 2, RH / 2, pose).setOrigin(0.5, 1);
      rc.setScale(RH / rc.height);
      row.add(rc);
      this.tweens.add({ targets: rc, y: RH / 2 - 16, duration: 260, delay: 250, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
    }
    // Место награды — всё правее енота.
    const x0 = -m.inner / 2 + RW;
    const span = m.inner - RW;
    if (!parts.length) {
      if (this.reward.kind === 'replay') row.add(uiText(this, x0 + span / 2, 0, t('reward_replay_none'), { w: span - 20, lines: 3, size: TYPE.caption, color: C.textDim, bold: false }));
      m.add(row, RH, SPACE.gap);
      return;
    }
    // Пара «значок + число» плотно (зазор 14), между парами — явный зазор 80; обе пары — по центру места.
    // Ширина значка — видимая (у болта картинка узкая в квадратной рамке), а не размер рамки.
    const GAP_IN = 14;
    const gap = 80;
    const items = parts.map((p) => {
      const c = this.add.container(0, 0);
      const ig = iconObj(this, p.kind, 0, 0, 58);
      const iw = 'displayWidth' in ig && ig.displayWidth > 0 ? ig.displayWidth : 116;
      const label = text(this, iw / 2 + GAP_IN, 0, t('plus_n', { n: p.n }), 100, p.color).setOrigin(0, 0.5);
      label.setShadow(0, 4, '#000000', 6, true, true);
      c.add([ig, label]);
      return { c, ig, label, n: p.n, iw, w: iw + GAP_IN + label.width };
    });
    // Две награды при еноте — одна под другой (крупно), иначе — в строку.
    const stack = pose && items.length > 1;
    // В столбик значки — по одной оси, числа — с одного края.
    const iwMax = Math.max(...items.map((it) => it.iw));
    if (stack) for (const it of items) it.label.setX(iwMax / 2 + GAP_IN);
    const wMax = Math.max(...items.map((it) => (stack ? iwMax + GAP_IN + it.label.width : it.w)));
    const total = stack ? wMax : items.reduce((a, it) => a + it.w, 0) + gap * (items.length - 1);
    const k = Math.min(1, (span - 20) / Math.max(1, total));
    let x = x0 + span / 2 - (total * k) / 2;
    items.forEach((it, i) => {
      if (stack) it.c.setPosition(x0 + span / 2 - (wMax * k) / 2 + (iwMax / 2) * k, (i - 0.5) * 140);
      else {
        it.c.setPosition(x + (it.iw / 2) * k, 0);
        x += (it.w + gap) * k;
      }
      it.c.setScale(0);
      row.add(it.c);
      const counter = { v: 0 };
      this.tweens.add({ targets: it.c, scale: k, duration: 320, delay: delay + i * 220, ease: 'Back.easeOut', onStart: () => sfx.star(2) });
      this.tweens.add({
        targets: counter,
        v: it.n,
        duration: Math.min(700, 120 + it.n * 25),
        delay: delay + i * 220,
        // окно могли закрыть раньше (стартовый набор, реклама) — надпись уже удалена
        onUpdate: () => it.label.active && it.label.setText(t('plus_n', { n: Math.round(counter.v) })),
      });
      this.tweens.add({ targets: it.ig, angle: { from: -25, to: 0 }, duration: 500, delay: delay + i * 220, ease: 'Back.easeOut' });
    });
    m.add(row, RH, SPACE.gap);
  }

  /** Новое окно поверх уровня (старое убирается). Modal ставит его по центру безопасной зоны. */
  private modal(title: string) {
    this.closeOverlay();
    const m = new Modal(this, { closable: false, w: 880 });
    this.overlayTitle = m.title(title);
    this.overlay = m;
    return m;
  }

  /** Рисованный енот выглядывает слева от заголовка окна (после open: позиция заголовка уже известна). */
  private peekRaccoon(m: Modal, pose: RaccoonPose) {
    const key = this.raccoonPose(pose);
    const tt = this.overlayTitle;
    if (!key || !tt?.parentContainer) return;
    const img = this.add.image(-m.inner / 2 + 70, tt.y + tt.height / 2 + 10, key).setOrigin(0.5, 1);
    img.setScale(170 / img.height).setAngle(-6);
    tt.parentContainer.add(img);
    this.tweens.add({ targets: img, angle: 6, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private closeOverlay() {
    this.overlay?.destroy();
    this.overlay = undefined;
    // Пока было открыто окно («Начать заново?»), всё долетело — победа или «Почти!» показываются теперь.
    if (!this.idlePending) return;
    this.idlePending = false;
    this.time.delayedCall(0, () => !this.jobs.length && this.idle());
  }

  private showWin(stars: number) {
    const m = this.modal(t('win_title'));
    // Три звезды — главное в окне: крупно и ровно по центру, средняя чуть выше; заработанные выпрыгивают по очереди.
    const row = this.add.container(0, 0);
    // Рисованный енот (этап 10Б.4): радуется, при трёх звёздах — большой палец; стоит рядом с наградой.
    const pose = this.raccoonPose(stars === 3 ? 'thumbs_up' : 'cheer');
    const SR = 112;
    const pos = (i: number) => ({ x: (i - 1) * 245, y: i === 1 ? -22 : 14 });
    const artStars = hasArt(this, ART.ui.star);
    const sg = this.add.graphics();
    row.add(sg);
    for (let i = 0; i < 3; i++) {
      if (artStars) row.add(iconObj(this, 'starEmpty', pos(i).x, pos(i).y, SR / 1.05));
      else drawStar(sg, pos(i).x, pos(i).y, SR, C.starEmpty);
    }
    for (let i = 0; i < stars; i++) {
      let st: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
      if (artStars) st = iconObj(this, 'star', pos(i).x, pos(i).y, SR / 1.05);
      else {
        st = this.add.graphics().setPosition(pos(i).x, pos(i).y);
        drawStar(st, 0, 0, SR, C.star);
        drawStar(st, -16, -18, 34, 0xffffff, 0.45);
      }
      const full = st.scaleX;
      st.setScale(0);
      row.add(st);
      this.tweens.add({
        targets: st,
        scale: full,
        angle: { from: -40, to: 0 },
        duration: 380,
        delay: 250 + i * 260,
        ease: 'Back.easeOut',
        onStart: () => sfx.star(i),
        onComplete: () => {
          const w = st.getWorldTransformMatrix();
          this.sparks.setParticleTint(C.star);
          this.sparks.explode(10, w.tx, w.ty);
        },
      });
    }
    m.add(row, 270, SPACE.gap);
    this.addRewardRow(m, 250 + stars * 260 + 200, pose);
    // ×2 монеты за ролик (этап 11.1): за первое прохождение, улучшение результата и заказ дня — не за повтор
    // (так сходится модель экономики: «смотрит все ролики» быстрее на 25–35 %, npm run sim-economy).
    const coins = this.reward.coins;
    if (coins > 0 && this.reward.kind !== 'replay') {
      const ad = rewardedRichButton(this, 0, 0, {
        place: 'double_coins',
        rich: t('double_coins_ad', { n: coins }),
        w: 560,
        h: 104,
        fontSize: 40,
        level: this.logId || undefined,
        onReward: () => {
          SaveService.update((d) => {
            d.economy = earn(d.economy, 'coins', coins);
            d.log.push({ t: new Date().toISOString(), ev: 'currency_earn', currency: 'coins', amount: coins, source: 'double_coins', level: this.logId });
          });
          sfx.star(2);
          this.showToast(t('double_coins_done', { n: coins }));
        },
      });
      if (ad) m.buttons([ad], 24);
    }
    // Заказ дня: сколько дней смены закрыто и награды порогов.
    const sr = this.shiftReward;
    if (sr) {
      m.text(t('shift_win_count', { n: sr.count }), TYPE.body, '#ffd36b', 2, true);
      for (const ms of sr.milestones) m.add(richText(this, 0, 0, t('shift_win_milestone', { n: ms, reward: milestoneLabel(ms) }), TYPE.caption + 4, C.text, true, m.inner, 2), TYPE.caption * 2 + 12);
    } else if (this.daily) m.text(t('shift_win_again'), TYPE.caption, C.textDim, 2);

    // Уровень знакомства со звёздами: один раз — за что они даются.
    if (this.level.intro.includes('stars') && !tipSeen('stars')) {
      markTip('stars');
      m.text(t('intro_stars'), TYPE.caption, C.textDim, 2);
    }
    const last = this.daily !== null || this.levelIndex >= LEVELS.length - 1;
    m.buttons([
      new Button(this, 0, 0, {
        w: 560,
        h: 140,
        icon: last ? 'menu' : 'play',
        label: last ? t('btn_menu') : t('btn_next'),
        primary: true,
        onClick: () => this.leaveWin(() => (last ? this.goMenu() : this.scene.restart({ levelIndex: this.levelIndex + 1 }))),
      }),
    ]);
    m.buttons([
      new Button(this, 0, 0, { w: 250, h: 100, icon: 'restart', onClick: () => this.restartLevel() }),
      new Button(this, 0, 0, { w: 250, h: 100, icon: 'menu', onClick: () => this.leaveWin(() => this.goMenu()) }),
    ], 50);
    m.open();
  }

  /**
   * Уйти из окна победы («Дальше» или «На трассу»). Гостю после уровня 6 — один раз окно «Сохрани прогресс»:
   * уже после окна победы, не поверх него; дальше — туда, куда игрок шёл.
   */
  private leaveWin(go: () => void) {
    const gift = this.challengeGift;
    if (gift) {
      this.challengeGift = null;
      this.closeOverlay();
      showChallengeReward(this, gift, { onWorkshop: () => this.scene.start('Workshop', { gift: true }), onLater: () => this.leaveWin(go) });
      return;
    }
    // Победа открыла новый район мастерской (уровни 30 и 60) — сразу показать его (1.1.0).
    const district = takeNewDistrict();
    if (district) {
      this.closeOverlay();
      showNewDistrict(this, district, { onGo: () => this.scene.start('Workshop', { district }), onClose: () => this.scene.isActive() && this.leaveWin(go) });
      return;
    }
    // Имя — один раз после победы на уровне 3 (можно пропустить), потом идём дальше тем же путём.
    if (shouldAskName(this.level.id)) {
      this.closeOverlay();
      showNameDialog({ withAvatars: true, secondary: 'skip', onClose: () => this.scene.isActive() && this.leaveWin(go) });
      return;
    }
    if (!shouldAskForAccount(SaveService.load(), { signedIn: Account.user !== null, configured: Account.configured })) return this.betweenLevels(go);
    markAccountAsked();
    this.closeOverlay();
    openAuthDialog('register', { intro: { title: t('prompt_title'), text: t('prompt_text') }, later: true, onClose: () => this.scene.isActive() && go() });
  }

  /**
   * Между уровнями (этап 11.1): после уровня 20 — иногда предложение стартового набора (тогда без рекламы), иначе —
   * межуровневая реклама по правилам (с 15-го, раз в 3 уровня, не на обучении и уровнях знакомства), затем переход.
   */
  private betweenLevels(go: () => void) {
    if (this.leaving) return;
    this.leaving = true;
    if (this.daily) return go();
    if (starterOfferAfterWin(this.level.id)) {
      this.closeOverlay();
      showStarterOffer(this, 'win', () => this.scene.isActive() && go());
      return;
    }
    const next = LEVELS[this.levelIndex + 1];
    const intro = this.level.intro.length > 0 || (!!next && next.intro.length > 0);
    interstitialThen({ levelNum: this.level.id, tutorial: this.level.id <= 10, intro }, () => this.scene.isActive() && go());
  }

  /** «Почти!» — тупик или кончились ходы. Попытка ещё не проиграна: можно отменить ход или взять +5. */
  private showAlmost(reason: 'moves' | 'stuck') {
    this.hideHand();
    this.selected = null;
    this.setMagnetArmed(false);
    sfx.lose();
    const streakIfLost = lossStreak(this.level.id) + 1;
    // «+5 ходов»: первый раз за попытку — бесплатно, второй — за ролик (если ролик есть).
    const extraOffer = reason === 'moves' ? extraMovesOffer({ usedInAttempt: this.extraUsed, adReady: rewardedReady('extra_moves') }) : null;
    const canExtra = extraOffer !== null;
    const canSkip = !this.daily && streakIfLost >= SKIP_AFTER && this.levelIndex < LEVELS.length - 1;
    const m = this.modal(t('almost_title'));
    m.text(reason === 'moves' ? t('almost_moves') : t('almost_stuck'), TYPE.body, C.textDim, 2);

    // Прогресс заказа: собранное — с галочкой, остальное — полупрозрачное с числом.
    const prog = orderProgress(this.level, this.state);
    m.row(
      this.formItems().map((o, i) => {
        const c = this.add.container(0, 0);
        const done = this.state.need[i] === 0;
        c.add(this.add.image(0, 0, pieceKey(o.piece)).setScale(120 / PIECE_TEX).setAlpha(done ? 1 : 0.55));
        if (done) {
          const g = this.add.graphics().setPosition(44, 36);
          g.fillStyle(C.good, 1);
          g.fillCircle(0, 0, 28);
          g.lineStyle(8, 0xffffff, 1);
          g.beginPath();
          g.moveTo(-12, 0);
          g.lineTo(-3, 10);
          g.lineTo(14, -10);
          g.strokePath();
          c.add(g);
        } else c.add(text(this, 48, 42, `×${this.state.need[i]}`, 36));
        return { obj: c, w: 170 };
      }),
      150,
      30,
    );
    m.text(t('almost_progress', { done: prog.done, total: prog.total }), TYPE.body, C.text, 1, true);

    const takeExtra = (ad: boolean) => {
      this.extraUsed++;
      this.limit = (this.limit ?? 0) + EXTRA_MOVES;
      this.over = false;
      logEvent({ ev: 'extra_moves', level: this.logId, attempt: this.attempt, moves: this.state.moves, added: EXTRA_MOVES, ...(ad ? { place: 'extra_moves' } : {}) });
      sfx.merge(2);
      this.closeOverlay();
      this.refreshHud();
      this.bumpMoves();
      // Ходы есть, а ходить некуда — «Почти!» ещё раз, уже про тупик; иначе — обучение.
      if (isDeadEnd(this.state)) this.idle();
      else this.tutorialStep();
    };
    if (extraOffer === 'free') {
      m.buttons([new Button(this, 0, 0, { w: 600, h: 130, icon: 'plus', label: t('extra_moves', { n: EXTRA_MOVES }), primary: true, onClick: () => takeExtra(false) })]);
    } else if (extraOffer === 'ad') {
      const ad = rewardedButton(this, 0, 0, { place: 'extra_moves', label: t('extra_moves_ad', { n: AD_EXTRA_MOVES }), w: 600, h: 130, primary: true, level: this.logId || undefined, onReward: () => takeExtra(true) });
      if (ad) m.buttons([ad]);
    }
    if (canExtra && this.level.intro.includes('limit')) m.text(t('intro_extra_moves', { n: EXTRA_MOVES }), TYPE.caption, C.textDim, 2);
    m.buttons([new Button(this, 0, 0, { w: 600, h: 120, icon: 'undo', label: t('btn_undo_move'), primary: !canExtra, onClick: () => this.undo() })]);
    m.buttons([
      new Button(this, 0, 0, { w: 600, h: 120, icon: 'restart', label: t('btn_restart'), onClick: () => this.endAsLoss(reason, () => this.scene.restart({ levelIndex: this.levelIndex, retry: true })) }),
    ]);
    if (canSkip) {
      m.buttons([
        new Button(this, 0, 0, {
          w: 600,
          h: 110,
          icon: 'skip',
          label: t('btn_skip'),
          fontSize: 40,
          onClick: () =>
            this.endAsLoss(reason, () => {
              recordSkip(this.level.id, LEVELS.length);
              logEvent({ ev: 'level_skipped', level: this.logId, attempt: this.attempt });
              this.scene.restart({ levelIndex: this.levelIndex + 1 });
            }),
        }),
      ]);
    }
    m.open();
    this.peekRaccoon(m, 'surprised');
    // Второе «Почти!» за день — предложить стартовый набор (не чаще раза в 3 дня, не больше 3 раз).
    if (starterOfferAfterAlmost(!this.daily)) {
      this.time.delayedCall(1200, () => {
        if (this.overlay === m && !m.isClosed) showStarterOffer(this, 'almost');
      });
    }
  }

  /** Игрок признал поражение (заново / пропустить): пишем в лог и серию. */
  private endAsLoss(reason: 'moves' | 'stuck', next: () => void) {
    if (this.ended) return;
    this.ended = true;
    const streak = this.daily ? 0 : recordLoss(this.level.id);
    logEvent({
      ev: 'lose',
      level: this.logId,
      attempt: this.attempt,
      ms: Date.now() - this.startTime,
      moves: this.state.moves,
      limit: this.limit ?? undefined,
      undos: this.undos,
      reason,
      streak,
    });
    sfx.tap();
    next();
  }
}

