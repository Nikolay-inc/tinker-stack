import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emptyRecord, enterScene, parseRecord, planBoot, settleScene, STALE_MS } from '../src/crashGuard';

describe('защита от цикла перезагрузок', () => {
  it('обычный запуск — без отметки, ничего не меняем', () => {
    const { plan } = planBoot(emptyRecord(), 1000);
    expect(plan).toEqual({ crashedIn: null, count: 0, safeStart: false, codeArt: false });
  });

  it('упала трасса — открываем уровень, и всегда с картинками', () => {
    let rec = enterScene(emptyRecord(), 'Menu', 1000);
    let r = planBoot(rec, 3000);
    expect(r.plan).toEqual({ crashedIn: 'Menu', count: 1, safeStart: true, codeArt: false });
    expect(r.next.entering).toBeNull();
    rec = enterScene(r.next, 'Menu', 5000);
    r = planBoot(rec, 6000);
    expect(r.plan).toEqual({ crashedIn: 'Menu', count: 2, safeStart: true, codeArt: false });
  });

  it('упала мастерская (или магазин, уровень) — обычная трасса с картинками', () => {
    for (const key of ['Workshop', 'Shop', 'Profile', 'Game']) {
      let rec = emptyRecord();
      for (let i = 1; i <= 3; i++) {
        const r = planBoot(enterScene(rec, key, i * 100), i * 100 + 10);
        expect(r.plan).toEqual({ crashedIn: key, count: i, safeStart: false, codeArt: false });
        rec = r.next;
      }
    }
  });

  it('удачный экран — запуск удачный: счётчики падений обнуляются', () => {
    let rec = planBoot(enterScene(emptyRecord(), 'Workshop', 0), 10).next;
    expect(rec.crashes.Workshop).toBe(1);
    rec = settleScene(enterScene(rec, 'Menu', 100), 'Menu');
    expect(rec).toEqual(emptyRecord());
    expect(planBoot(enterScene(rec, 'Workshop', 200), 210).plan.count).toBe(1);
  });

  it('падение на другом экране — счёт подряд заново', () => {
    const rec = planBoot(enterScene(emptyRecord(), 'Preload', 0), 10).next;
    expect(planBoot(enterScene(rec, 'Workshop', 20), 30).plan.count).toBe(1);
  });

  it('загрузка картинок падает второй раз подряд — один запуск без картинок, следующий снова с ними', () => {
    const first = planBoot(enterScene(emptyRecord(), 'Preload', 0), 10);
    expect(first.plan).toEqual({ crashedIn: 'Preload', count: 1, safeStart: false, codeArt: false });
    const second = planBoot(enterScene(first.next, 'Preload', 20), 30);
    expect(second.plan).toMatchObject({ codeArt: true, count: 2 });
    expect(second.next.crashes).toEqual({});
    // Без картинок экрана загрузки нет — следующий запуск снова пробует картинки.
    expect(planBoot(second.next, 40).plan.codeArt).toBe(false);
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

  it('main.ts: после падения трасса не открывает мастерскую и въезд в мир сама', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/crashedIn === 'ScrapyardIntro'\) markTip\('world_scrapyard'\)/);
    expect(main).toMatch(/crashedIn === 'FactoryIntro'\) markTip\('world_factory'\)/);
    expect(main).not.toMatch(/start\('Workshop'/);
  });

  it('мастерская освобождает свои холсты и картинки трассы, рисует только открытый район', () => {
    const ws = readFileSync('src/scenes/WorkshopScene.ts', 'utf8');
    expect(ws).toMatch(/SHUTDOWN, \(\) => releaseWorkshopArt\(this\)\)/);
    expect(ws).toMatch(/releaseTrackArt\(this\)/);
    expect(ws).not.toMatch(/for \(const d of DRAWN\) createCarTextures/);
    expect(ws).not.toMatch(/DISTRICTS\.flatMap\(\(d\) => districtBuildings/);
    expect(readFileSync('src/scenes/MenuScene.ts', 'utf8')).toMatch(/queueArt\(this, trackArtNames\(\)\)/);
  });

  it('трасса: земля мира — одной полосой, а не кусками по экрану', () => {
    const menu = readFileSync('src/scenes/MenuScene.ts', 'utf8');
    expect(menu).not.toMatch(/y \+= 1920\) strip\(/);
    expect(menu).not.toMatch(/GROUND_TILE \* 4\)/);
  });
});
