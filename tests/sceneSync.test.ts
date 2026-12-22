// @vitest-environment jsdom
// Экран уровня — настоящая GameScene без экрана (tests/helpers/headless.ts): детали на полках всегда как в модели.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Headless } from './helpers/headless';
import { open, startScene, type Scene } from './helpers/sceneBot';
import { moveCount } from '../src/core/game';

let h: Headless;
beforeAll(async () => void (h = await startScene()));
afterAll(() => h.destroy());

/** Нажать на полку from, протащить группу к полке to и отпустить. */
function drag(s: Scene, from: number, to: number) {
  const a = s.slot(from, 1);
  const b = s.slot(to, 2);
  s.onPress(from, { worldX: a.x, worldY: a.y });
  h.run(48);
  s.onPointerMove({ worldX: (a.x + b.x) / 2, worldY: (a.y + b.y) / 2 });
  h.run(48);
  s.onPointerMove({ worldX: b.x, worldY: b.y });
  s.onRelease({ worldX: b.x, worldY: b.y });
}

it('перенос части группы: лишняя деталь возвращается на свою полку (видео, уровень 10)', () => {
  // Полка 0 — зелёная, синяя, зелёная, зелёная; полка 1 — синяя, синяя, зелёная: место одно.
  const s = open(10, ['gdgg', 'ddg', '', 'j', 'mmm', 'a', '']);
  expect(moveCount(s.state, 0, 1)).toBe(1);
  drag(s, 0, 1);
  // Лишняя деталь не прыгает, а едет назад: сразу после хода она ещё не дома, через секунду — на месте.
  h.run(100);
  expect(Math.abs(s.pieces[0][2].x - s.slot(0, 2).x)).toBeGreaterThan(5);
  h.run(1000);
  expect(s.state.shelves.slice(0, 2)).toEqual(['gdg', 'ddgg']);
  expect(s.syncErrors()).toEqual([]);
  for (const i of [0, 1])
    s.pieces[i].forEach((img: { x: number; y: number }, k: number) => {
      const p = s.slot(i, k);
      expect(Math.hypot(img.x - p.x, img.y - p.y), `полка ${i}, деталь ${k}`).toBeLessThan(1);
    });
});
