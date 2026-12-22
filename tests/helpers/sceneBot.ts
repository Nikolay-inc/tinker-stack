// Бот на настоящей GameScene (tests/sceneBot.*.test.ts, уровни поделены на файлы — идут параллельно): картинки на полках всегда
// как в модели, и в спокойной игре, и когда ходы делаются каждые 50–80 мс.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { headlessGame, type Headless } from './headless';
import { isWon, keyTargets, legalMoves, magnetTargets, spareActions } from '../../src/core/game';
import { solve } from '../../src/core/solver';
import type { Action, State } from '../../src/core/types';
import { LEVELS } from '../../src/levels/index';
import { SaveService } from '../../src/save/SaveService';
import { RULE_CARDS } from '../../src/rules';
import { rng } from '../../src/ui/paint';

let h: Headless;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Scene = any;

export async function startScene(): Promise<Headless> {
  return (h = await headlessGame(async () => [(await import('../../src/scenes/GameScene')).GameScene, (await import('../../src/scenes/RulesScene')).RulesScene]));
}

/** Уровень сразу в игре: без карточек правил и цели. */
export function open(level: number, shelves?: string[]): Scene {
  h.game.scene.start('Game', { levelIndex: level - 1, retry: true });
  h.run(1200);
  const s = h.game.scene.getScene('Game') as Scene;
  if (shelves) {
    s.state = { ...s.state, shelves };
    s.buildPieces();
  }
  return s;
}

/** Бот: ходы — теми же обработчиками, что и палец игрока, время между ними — gap мс. */
class Bot {
  readonly errors: string[] = [];
  wins = 0;
  acts = 0;
  constructor(readonly s: Scene, readonly rnd: () => number, readonly gap: () => number) {
    const show = s.showWin.bind(s);
    s.showWin = (stars: number) => {
      this.wins++;
      show(stars);
    };
  }
  /** Дать игре время и сверить картинки с моделью. */
  wait(ms: number) {
    h.run(ms);
    for (const e of this.s.syncErrors()) if (this.errors.length < 5) this.errors.push(e);
  }
  private at(i: number) {
    const p = this.s.slot(i, 1);
    return { worldX: p.x, worldY: p.y };
  }
  tap(i: number) {
    this.s.onPress(i, this.at(i));
    this.s.onRelease(this.at(i));
  }
  drag(from: number, to: { worldX: number; worldY: number }) {
    this.s.onPress(from, this.at(from));
    this.s.onPointerMove({ worldX: to.worldX + 60, worldY: to.worldY });
    this.s.onPointerMove(to);
    this.s.onRelease(to);
  }
  act(a: Action) {
    const { s } = this;
    this.acts++;
    if (s.selected !== null) this.tap(s.selected);
    if (a.kind === 'move') {
      if (this.rnd() < 0.5) this.drag(a.from, this.at(a.to));
      else {
        this.tap(a.from);
        this.wait(this.gap());
        this.tap(a.to);
      }
    } else if (a.kind === 'magnet') {
      s.onMagnet();
      this.tap(a.shelf);
    } else if (a.kind === 'key') {
      s.onKey();
      this.tap(a.shelf);
    } else if (a.kind === 'stash') this.drag(a.from, { worldX: s.tray.cells[a.slot].x, worldY: s.tray.cells[a.slot].y });
    else {
      s.onSpareTap(a.slot);
      this.tap(a.to);
    }
  }
}

/** Все действия положения. */
const actions = (s: State): Action[] => [
  ...legalMoves(s),
  ...magnetTargets(s).map((shelf): Action => ({ kind: 'magnet', shelf })),
  ...keyTargets(s).map((shelf): Action => ({ kind: 'key', shelf })),
  ...spareActions(s),
];

/** Случайная партия: n действий, иногда — отмена, подсказка и просто тап по случайной полке. */
function playRandom(b: Bot, n: number) {
  const { s, rnd } = b;
  for (let k = 0; k < n; k++) {
    if (s.ended) return;
    const r = rnd();
    if (s.overlay || (s.over && !isWon(s.state)) || (r < 0.12 && s.history.length)) s.undo();
    else if (r < 0.16) b.tap(Math.floor(rnd() * s.state.shelves.length));
    else if (r < 0.2 && !s.over) s.onHint();
    else {
      const list = actions(s.state);
      if (list.length && !s.over) b.act(list[Math.floor(rnd() * list.length)]);
    }
    b.wait(b.gap());
  }
}

/** Уровни делятся на parts файлов — vitest гоняет файлы параллельно. */
export function botSuite(part: number, parts: number) {
  describe(`бот на настоящей сцене, часть ${part + 1}`, () => {
  const errors = vi.spyOn(console, 'error');
  afterAll(() => h.destroy());
  beforeAll(async () => {
    await startScene();
    // Все бустеры прокачаны: магнит на 3 заряда, 2 места запаса, 2 ключа; знакомства и подсказки обучения уже видели.
    SaveService.update((d) => {
      d.economy.upgrades = { magnet: 2, shelf: 2, key: 2 };
      d.profile.tipsSeen = ['hints_limit', 'boost_magnet', 'boost_key', 'boost_shelf', 'stars', ...Object.keys(RULE_CARDS).map((id) => `rule_${id}`)];
      d.economy.hints.bank = 999;
    });
  });

  it.each(LEVELS.map((l) => l.id).filter((id) => id % parts === part))('уровень %i', (id) => {
    errors.mockClear();
    const rnd = rng(id * 7919);
    // 1. 200 случайных действий, каждое — после того как всё встало на места.
    let b = new Bot(open(id), rnd, () => 1300);
    playRandom(b, 200);
    // Уровень собран раньше — партия короткая, но ходы были.
    expect(b.acts, 'бот действительно ходил').toBeGreaterThan(2);
    expect(b.errors, 'спокойная игра').toEqual([]);
    // 2. 200 случайных действий каждые 50–80 мс, анимаций не ждём.
    b = new Bot(open(id), rnd, () => 50 + Math.floor(rnd() * 31));
    playRandom(b, 200);
    b.wait(3000);
    expect(b.errors, 'быстрая игра').toEqual([]);
    // 3. Решение на полной скорости, с отменами по пути: уровень проходится, окно победы — одно.
    const s = open(id);
    b = new Bot(s, rnd, () => 50 + Math.floor(rnd() * 31));
    const { path } = solve({ ...s.state, magnets: 0, keys: 0, spare: [] }, { magnet: false });
    path.forEach((a, k) => {
      if (k % 4 === 2) {
        s.onHint();
        const list = legalMoves(s.state);
        b.act(list[Math.floor(rnd() * list.length)]);
        b.wait(b.gap());
        s.undo();
        b.wait(b.gap());
      }
      b.act(a);
      b.wait(b.gap());
    });
    expect(isWon(s.state), 'решение собирает заказ').toBe(true);
    expect(b.wins, 'окно победы — после последнего полёта').toBe(0);
    b.wait(5000);
    expect(b.wins, 'окно победы — один раз').toBe(1);
    expect(b.errors, 'решение на скорости').toEqual([]);
    expect(errors.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('[sync]'))).toEqual([]);
  }, 180_000);
});
}
