import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emptyRecord, enterScene, parseRecord, planBoot, settleScene, STALE_MS } from '../src/crashGuard';

describe('защита от цикла перезагрузок', () => {
  it('обычный запуск — без отметки, ничего не меняем', () => {
    const { plan } = planBoot(emptyRecord(), 1000);
    expect(plan).toEqual({ crashedIn: null, count: 0, safeStart: false, codeArt: false });
  });

  it('упал на трассе — первый раз уровень с картинками, второй подряд — без картинок', () => {
    let rec = enterScene(emptyRecord(), 'Menu', 1000);
    let r = planBoot(rec, 3000);
    expect(r.plan).toMatchObject({ crashedIn: 'Menu', count: 1, safeStart: true, codeArt: false });
    expect(r.next.entering).toBeNull();
    rec = enterScene(r.next, 'Menu', 5000);
    r = planBoot(rec, 6000);
    expect(r.plan).toMatchObject({ crashedIn: 'Menu', count: 2, safeStart: true, codeArt: true });
  });

  it('трасса проработала спокойно — счётчик её падений обнуляется', () => {
    let rec = planBoot(enterScene(emptyRecord(), 'Menu', 0), 10).next;
    expect(rec.crashes.Menu).toBe(1);
    rec = settleScene(enterScene(rec, 'Menu', 100), 'Menu');
    expect(rec).toEqual(emptyRecord());
    expect(planBoot(rec, 200).plan.crashedIn).toBeNull();
  });

  it('успех другого экрана не обнуляет падения трассы (иначе снова круг)', () => {
    let rec = planBoot(enterScene(emptyRecord(), 'Menu', 0), 10).next;
    rec = settleScene(enterScene(rec, 'Game', 20), 'Game');
    rec = enterScene(rec, 'Menu', 30);
    expect(planBoot(rec, 40).plan).toMatchObject({ count: 2, codeArt: true });
  });

  it('упал экран загрузки — уровень, без картинок со второго раза; упал уровень — открываем уровень как обычно', () => {
    const first = planBoot(enterScene(emptyRecord(), 'Preload', 0), 10);
    expect(first.plan).toMatchObject({ codeArt: false, safeStart: true });
    expect(planBoot(enterScene(first.next, 'Preload', 20), 30).plan).toMatchObject({ codeArt: true, count: 2 });
    expect(planBoot(enterScene(emptyRecord(), 'Game', 0), 10).plan).toMatchObject({ crashedIn: 'Game', safeStart: false, codeArt: false });
  });

  it('старая отметка (приложение выгрузили из фона позже) — не падение', () => {
    expect(planBoot(enterScene(emptyRecord(), 'Menu', 0), STALE_MS + 1).plan.crashedIn).toBeNull();
  });

  it('битая запись читается как пустая', () => {
    expect(parseRecord('{oops')).toEqual(emptyRecord());
    expect(parseRecord(null)).toEqual(emptyRecord());
    expect(parseRecord('{"entering":"Menu","at":5,"crashes":{"Menu":2,"x":-1}}')).toEqual({ entering: 'Menu', at: 5, crashes: { Menu: 2 } });
  });

  it('main.ts: защита и лёгкий TileSprite — до создания игры', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    const at = (s: string) => main.indexOf(s);
    expect(at('guard = bootGuard()')).toBeGreaterThan(0);
    expect(at('patchTileSprite()')).toBeGreaterThan(0);
    expect(at('guard = bootGuard()')).toBeLessThan(at('new Phaser.Game('));
    expect(at('patchTileSprite()')).toBeLessThan(at('new Phaser.Game('));
  });

  it('трасса: земля мира — одной полосой, а не кусками по экрану', () => {
    const menu = readFileSync('src/scenes/MenuScene.ts', 'utf8');
    expect(menu).not.toMatch(/y \+= 1920\) strip\(/);
    expect(menu).not.toMatch(/GROUND_TILE \* 4\)/);
  });
});
