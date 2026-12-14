// Карточки правил (по образцу Glowtrail): заголовок, живая мини-сцена на настоящей логике игры (src/core/game.ts)
// и 2–3 строки текста с одним выделенным словом (**…**). Показываются перед уровнем, где механика появляется впервые
// (RULE_LEVEL), ещё раз — после поражения на этом уровне, и все открытые — из профиля («Как играть»).
// Без Phaser: сцена — src/scenes/RulesScene.ts, мини-стеллаж — src/ui/miniRack.ts.

import { initialState } from './core/game';
import { parseLevel } from './core/level';
import type { Action, State } from './core/types';
import { SaveService } from './save/SaveService';

export type RuleId = 'merge' | 'chain' | 'magnet' | 'rust' | 'box' | 'lock' | 'queue' | 'grease' | 'paint' | 'narrow';

/** Шаг демонстрации: перенос (палец тянет группу), неудачный перенос (полка трясётся), магнит. */
export type DemoStep = { move: [number, number] } | { fail: [number, number] } | { magnet: number };

export interface DemoPhase {
  /** Полки снизу вверх в записи JSON («r1»); ржавые детали — с «!» (этап 5.4), в ящике — с «?» (этап 8.1). */
  shelves: string[][];
  order: Record<string, number>;
  /** Замки по полкам (этап 8.2). */
  locks?: number[];
  /** Следующие бланки очереди (этап 8.3). */
  queue?: Record<string, number>[];
  /** Покрасочные камеры по полкам (этап 10.2): буква цвета или ''. */
  paint?: string[];
  /** Узкие полки (этап 10.3): 1 — узкая. */
  narrow?: number[];
  steps: DemoStep[];
}

export interface RuleCard {
  id: RuleId;
  /** Ключи i18n: rule_<id>_title, rule_<id>_text. */
  phases: DemoPhase[];
}

export const RULE_CARDS: Record<RuleId, RuleCard> = {
  // Четыре одинаковые гайки — шестерёнка, она из заказа и улетает в бланк.
  merge: {
    id: 'merge',
    phases: [{ shelves: [['r1', 'r1', 'r1'], ['b1', 'r1'], []], order: { r2: 1 }, steps: [{ move: [1, 0] }] }],
  },
  // Четыре шестерёнки — колесо.
  chain: {
    id: 'chain',
    phases: [{ shelves: [['b2', 'b2'], ['b2', 'b2'], []], order: { b3: 1 }, steps: [{ move: [1, 0] }] }],
  },
  // Магнит притягивает такие же детали с верхушек других полок.
  magnet: {
    id: 'magnet',
    phases: [{ shelves: [['g1'], ['y1', 'g1'], ['g1'], ['r1', 'g1']], order: { g2: 1 }, steps: [{ magnet: 0 }] }],
  },
  // Ржавая деталь не берётся, пока на её полке не случится слияние (этап 5.4).
  rust: {
    id: 'rust',
    phases: [{ shelves: [['r1!', 'r1', 'r1'], ['b1', 'r1'], ['r1!']], order: { r2: 1 }, steps: [{ fail: [2, 0] }, { move: [1, 0] }] }],
  },
  // Ящик открывается, когда над ним освободилось место: под гайкой оказалась синяя — к ней три синие (этап 8.1).
  box: {
    id: 'box',
    phases: [{ shelves: [['b1?', 'r1'], ['r1', 'r1'], ['b1', 'b1', 'b1']], order: { b2: 1 }, steps: [{ move: [0, 1] }, { move: [2, 0] }] }],
  },
  // Полку на замке не тронуть; собрали колесо — замок открылся, гайку с неё можно взять (этап 8.2).
  lock: {
    id: 'lock',
    phases: [
      {
        shelves: [['y2', 'y2', 'y2'], ['y2'], ['r1', 'r1', 'r1'], ['r1']],
        order: { y3: 1, r2: 1 },
        locks: [0, 0, 0, 1],
        steps: [{ fail: [3, 2] }, { move: [1, 0] }, { move: [3, 2] }],
      },
    ],
  },
  // Красная шестерёнка собрана раньше времени — ждёт на полке; синяя закрывает первый бланк, и красная улетает во второй (этап 8.3).
  queue: {
    id: 'queue',
    phases: [{ shelves: [['r1', 'r1', 'r1'], ['b1', 'b1', 'b1'], ['r1'], ['b1']], order: { b2: 1 }, queue: [{ r2: 1 }], steps: [{ move: [2, 0] }, { move: [3, 1] }] }],
  },
  // Капля смазки ложится на красные гайки; синюю сверху не положить, красную — можно, и четвёрка сливается (этап 10.1).
  grease: {
    id: 'grease',
    phases: [{ shelves: [['r1', 'r1'], ['o1'], ['b1', 'r1'], ['b1', 'b1', 'b1']], order: { r2: 1 }, steps: [{ move: [1, 0] }, { fail: [3, 0] }, { move: [2, 0] }] }],
  },
  // Синяя гайка в красной камере становится красной; к ней три красные — шестерёнка в бланк (этап 10.2).
  paint: {
    id: 'paint',
    phases: [{ shelves: [['r1', 'r1', 'r1'], ['g1', 'b1'], []], order: { r2: 1 }, paint: ['', '', 'r'], steps: [{ move: [1, 2] }, { move: [0, 2] }] }],
  },
  // На узкую полку третья гайка не влезает; две с неё — к двум другим, и четвёрка сливается (этап 10.3).
  narrow: {
    id: 'narrow',
    phases: [{ shelves: [['r1'], ['r1', 'r1'], ['b1', 'r1']], order: { r2: 1 }, narrow: [0, 1, 0], steps: [{ fail: [2, 1] }, { move: [2, 0] }, { move: [1, 0] }] }],
  },
};

/** На каком уровне карточка показывается впервые. merge — только в «Как играть»: на уровне 1 учит рука, без текста. */
export const RULE_LEVEL: Record<RuleId, number | null> = { merge: null, chain: 4, magnet: 6, rust: 21, box: 31, lock: 41, queue: 51, grease: 61, paint: 71, narrow: 81 };

/** Порядок карточек в «Как играть». */
export const RULE_ORDER: readonly RuleId[] = ['merge', 'chain', 'magnet', 'rust', 'box', 'lock', 'queue', 'grease', 'paint', 'narrow'];

const tipId = (id: RuleId) => `rule_${id}`;

export function ruleSeen(id: RuleId): boolean {
  return SaveService.load().profile.tipsSeen.includes(tipId(id));
}

export function markRulesSeen(ids: readonly RuleId[]) {
  SaveService.update((d) => {
    for (const id of ids) if (!d.profile.tipsSeen.includes(tipId(id))) d.profile.tipsSeen.push(tipId(id));
  });
}

/** Карточки, которые нужно показать перед уровнем (ещё не виденные). */
export function pendingRules(levelId: number): RuleId[] {
  return RULE_ORDER.filter((id) => RULE_LEVEL[id] === levelId && !ruleSeen(id));
}

/** Карточки уровня (для повтора после поражения — даже виденные). */
export function rulesOfLevel(levelId: number): RuleId[] {
  return RULE_ORDER.filter((id) => RULE_LEVEL[id] === levelId);
}

/** «Как играть»: карточки механик, до которых игрок уже дошёл (слияние — всегда). */
export function openedRules(unlocked: number): RuleId[] {
  return RULE_ORDER.filter((id) => RULE_LEVEL[id] === null || (RULE_LEVEL[id] as number) <= unlocked);
}

/** Состояние мини-сцены демонстрации. */
export function demoState(ph: DemoPhase): State {
  return initialState(parseLevel(0, { name: '', shelves: ph.shelves, order: ph.order, moves: null, magnet: ph.steps.some((s) => 'magnet' in s), locks: ph.locks, queue: ph.queue, paint: ph.paint, narrow: ph.narrow }));
}

export function demoAction(step: DemoStep): Action {
  if ('magnet' in step) return { kind: 'magnet', shelf: step.magnet };
  const [from, to] = 'move' in step ? step.move : step.fail;
  return { kind: 'move', from, to };
}
