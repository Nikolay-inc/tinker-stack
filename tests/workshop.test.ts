import { describe, expect, it } from 'vitest';
import { balance, defaultEconomy, mergeEconomy, normalizeEconomy } from '../src/core/economy';
import { placeDecor } from '../src/core/decor';
import {
  ALL_BUILDINGS,
  buildCarStage,
  buildingFlipped,
  buildingStep,
  buyRoad,
  roadNext,
  roadNextPrice,
  roadSteps,
  buyStep,
  carBlock,
  carReady,
  carStageBuilding,
  carStageOfBuilding,
  carStage,
  defaultWorkshop,
  districtBuildings,
  districtOpen,
  earnChallenge,
  flipBuilding,
  freeTuning,
  mergeWorkshop,
  nextStep,
  nextToRestore,
  normalizeWorkshop,
  openDistricts,
  reputation,
  restoredCount,
  roadStep,
  stepBolts,
  tuningCandidates,
  tuningsPending,
  workshopBolts,
  workshopCoins,
  type Workshop,
} from '../src/core/workshop';
import { BUILDINGS, CAR_NEED, CAR_STAGES, CAR_TUNE, DISTRICTS, buildingBolts, roadPrice } from '../src/core/workshopData';

const ALL = ['garage', 'scrapyard', 'factory'] as const;
const RICH = 1e6;

/** Восстановить первые n построек района подряд. */
function restoreN(w: Workshop, d: (typeof ALL)[number], n: number): Workshop {
  for (let i = 0; i < n; i++) {
    const r = buyStep(w, BUILDINGS[d][i], RICH, ALL);
    if (typeof r === 'string') throw new Error(r);
    w = r.workshop;
  }
  return w;
}

describe('мастерская: районы и постройки', () => {
  it('3 района по 10 построек, id не повторяются, порядок — как в плане', () => {
    expect(DISTRICTS).toEqual(['garage', 'scrapyard', 'factory']);
    expect(ALL_BUILDINGS).toHaveLength(30);
    expect(new Set(ALL_BUILDINGS.map((b) => b.id)).size).toBe(30);
    for (const d of DISTRICTS) expect(districtBuildings(d).map((b) => b.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(BUILDINGS.garage[0]).toBe('workbench');
    expect(BUILDINGS.garage[9]).toBe('neon-sign');
  });

  it('районы открываются после уровней 30 и 60 (пройден или пропущен)', () => {
    expect(openDistricts({ stars: {} })).toEqual(['garage']);
    expect(districtOpen('scrapyard', { stars: { 29: 3 } })).toBe(false);
    expect(openDistricts({ stars: { 30: 1 } })).toEqual(['garage', 'scrapyard']);
    expect(openDistricts({ stars: {}, skipped: { 30: true, 60: true } })).toEqual(['garage', 'scrapyard', 'factory']);
  });

  it('ступени: руины → восстановлено → улучшено → тюнинг, цены в болтах; первое восстановление бесплатно', () => {
    expect(stepBolts('workbench', 1)).toBe(0);
    expect(stepBolts('lift', 1)).toBe(buildingBolts('garage', 1, 1));
    expect(stepBolts('lift', 2)).toBe(buildingBolts('garage', 1, 2));
    expect(stepBolts('lift', 3)).toBe(buildingBolts('garage', 1, 3));
    // Болтов за главу больше не становится — цены районов одинаковые.
    expect(stepBolts('press', 1)).toBe(buildingBolts('garage', 0, 1));
    let w = defaultWorkshop();
    expect(nextStep(w, 'workbench')).toEqual({ step: 1, bolts: 0 });
    for (const step of [1, 2, 3]) {
      const r = buyStep(w, 'workbench', RICH, ALL);
      if (typeof r === 'string') throw new Error(r);
      expect(r.step).toBe(step);
      w = r.workshop;
    }
    expect(buildingStep(w, 'workbench')).toBe(3);
    expect(buyStep(w, 'workbench', RICH, ALL)).toBe('maxed');
    expect(nextStep(w, 'workbench')).toBeNull();
  });

  it('восстанавливать — только по порядку; закрытый район и нехватка болтов — ошибка', () => {
    const w = defaultWorkshop();
    expect(buyStep(w, 'lift', RICH, ALL)).toBe('notNext');
    expect(buyStep(w, 'press', RICH, ['garage'])).toBe('locked');
    expect(buyStep(w, 'nope', RICH, ALL)).toBe('bad');
    const w1 = restoreN(w, 'garage', 1);
    expect(nextToRestore(w1, 'garage')?.id).toBe('lift');
    expect(buyStep(w1, 'lift', stepBolts('lift', 1) - 1, ALL)).toBe('notEnoughBolts');
    // Улучшать можно в любом порядке.
    const w3 = restoreN(w1, 'garage', 0);
    const up = buyStep(w3, 'workbench', RICH, ALL);
    expect(typeof up).toBe('object');
    expect(restoredCount(restoreN(w, 'garage', 10), 'garage')).toBe(10);
    expect(nextToRestore(restoreN(w, 'garage', 10), 'garage')).toBeNull();
  });
});

describe('мастерская: траты считаются из состояния', () => {
  it('болты построек и монеты дорог/украшений входят в баланс', () => {
    let e = { ...defaultEconomy(), coinsEarned: 500 };
    const stars = { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 }; // 30 болтов
    e = { ...e, workshop: restoreN(e.workshop, 'garage', 3) };
    const spent = stepBolts('lift', 1) + stepBolts('tyres', 1);
    expect(workshopBolts(e.workshop)).toBe(spent);
    expect(balance(e, 'bolts', stars)).toBe(30 - spent);
    const road = buyRoad(e.workshop, 'garage', balance(e, 'coins'), ALL);
    if (typeof road === 'string') throw new Error(road);
    e = { ...e, workshop: road.workshop };
    expect(road.coins).toBe(roadPrice('garage', 0));
    expect(workshopCoins(e.workshop)).toBe(roadPrice('garage', 0));
    expect(balance(e, 'coins')).toBe(500 - roadPrice('garage', 0));
  });

  it('дорога: участки от въезда, сначала весь щебень, потом асфальт и разметка; цены × район', () => {
    let w = defaultWorkshop();
    const bought: [number, number, number][] = [];
    for (let k = 0; k < 12; k++) {
      const r = buyRoad(w, 'scrapyard', RICH, ALL);
      if (typeof r === 'string') throw new Error(r);
      bought.push([r.i, r.step, r.coins]);
      w = r.workshop;
    }
    expect(bought.map(([i, s]) => `${i}:${s}`).join(' ')).toBe('0:1 1:1 2:1 3:1 0:2 1:2 2:2 3:2 0:3 1:3 2:3 3:3');
    expect(bought.map(([, , c]) => c)).toEqual([0, 1, 2].flatMap((s) => Array(4).fill(roadPrice('scrapyard', s))));
    expect(roadSteps(w, 'scrapyard')).toEqual([3, 3, 3, 3]);
    expect(roadPrice('scrapyard', 0)).toBeGreaterThan(roadPrice('garage', 0));
    expect(buyRoad(w, 'scrapyard', RICH, ALL)).toBe('maxed');
    expect(buyRoad(defaultWorkshop(), 'garage', roadPrice('garage', 0) - 1, ALL)).toBe('notEnoughCoins');
    expect(buyRoad(defaultWorkshop(), 'factory', RICH, ['garage'])).toBe('locked');
    // Старое сохранение с разными подъездами: следующий — самый неготовый участок.
    const old = { ...defaultWorkshop(), roads: { 'garage:0': 2, 'garage:2': 1 } };
    expect(roadNext(old, 'garage')).toEqual({ i: 1, step: 0 });
    expect(roadNextPrice(old, 'garage')).toBe(roadPrice('garage', 0));
  });

  it('репутация: каждые 5 купленных ступеней и украшений — болты', () => {
    let w = restoreN(defaultWorkshop(), 'garage', 4);
    expect(reputation(w)).toMatchObject({ level: 0, into: 4 });
    w = restoreN(w, 'garage', 0);
    const p = placeDecor(w.decor, 'garage', 0, 'plant_tyre_bed', { coins: 99, bolts: 0, premium: [] }, ALL);
    if (typeof p === 'string') throw new Error(p);
    const r = { workshop: { ...w, decor: p.decor } };
    expect(reputation(r.workshop)).toMatchObject({ points: 5, level: 1, into: 0, step: 5, bolts: 2, tier: 0 });
    const e = { ...defaultEconomy(), coinsEarned: 99, workshop: r.workshop };
    expect(balance(e, 'bolts', { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 })).toBe(30 + 2 - workshopBolts(r.workshop));
  });
});

describe('машина мечты', () => {
  it('8 этапов: первые — по числу восстановленных построек, поздние ждут свою постройку на ★★★', () => {
    expect(CAR_STAGES).toEqual(['body', 'frame', 'engine', 'wheels', 'paint', 'chrome', 'lights', 'drive']);
    expect(CAR_NEED).toHaveLength(8);
    expect(CAR_NEED[CAR_NEED.length - 1]).toBe(10);
    let w = defaultWorkshop();
    expect(carReady(w, 'garage')).toBe(false);
    expect(buildCarStage(w, 'garage', ALL)).toBe('notYet');
    for (let k = 0; k < CAR_STAGES.length; k++) {
      w = restoreN(w, 'garage', 0);
      while (restoredCount(w, 'garage') < CAR_NEED[k]) {
        const r = buyStep(w, nextToRestore(w, 'garage')!.id, RICH, ALL);
        if (typeof r === 'string') throw new Error(r);
        w = r.workshop;
      }
      const b = carStageBuilding('garage', k);
      expect(b === null).toBe(k < 4);
      if (b) {
        while (buildingStep(w, b) < 3) {
          expect(carReady(w, 'garage')).toBe(false);
          expect(carBlock(w, 'garage', k).building).toBe(b);
          expect(buildCarStage(w, 'garage', ALL)).toBe('notYet');
          const need = buildingStep(w, b) ? b : nextToRestore(w, 'garage')!.id;
          const r = buyStep(w, need, RICH, ALL);
          if (typeof r === 'string') throw new Error(r);
          w = r.workshop;
        }
      }
      const r = buildCarStage(w, 'garage', ALL);
      if (typeof r === 'string') throw new Error(r);
      w = r;
      expect(carStage(w, 'garage')).toBe(k + 1);
    }
    expect(buildCarStage(w, 'garage', ALL)).toBe('done');
    expect(buildCarStage(w, 'factory', ['garage'])).toBe('locked');
  });

  it('у каждого района 4 разные постройки для поздних этапов; постройка знает свой этап', () => {
    for (const d of DISTRICTS) {
      const ids = Object.values(CAR_TUNE[d]);
      expect(new Set(ids).size).toBe(4);
      for (const id of ids) expect(BUILDINGS[d]).toContain(id);
    }
    expect(carStageOfBuilding('paint-corner')).toBe(4);
    expect(carStageOfBuilding('dyno')).toBe(7);
    expect(carStageOfBuilding('workbench')).toBeNull();
  });

  it('этапы, собранные по старым правилам, остаются; следующий ждёт только своё условие', () => {
    const w = normalizeWorkshop({ buildings: Object.fromEntries(BUILDINGS.garage.slice(0, 8).map((id) => [id, 1])), car: { garage: 7 } });
    expect(carStage(w, 'garage')).toBe(7);
    expect(carReady(w, 'garage')).toBe(false);
    expect(carBlock(w, 'garage', 7)).toEqual({ restore: 10, building: 'lift' });
    expect(normalizeWorkshop({ buildings: { workbench: 1 }, car: { garage: 8 } }).car.garage).toBe(8);
  });
});

describe('награды испытаний', () => {
  it('шаг дороги сразу, тюнинг постройки — на выбор, один раз за испытание', () => {
    let w = restoreN(defaultWorkshop(), 'garage', 2);
    const up = buyStep(w, 'lift', RICH, ALL);
    if (typeof up === 'string') throw new Error(up);
    w = up.workshop;
    const g = earnChallenge(w, '10', ['garage']);
    expect(g).not.toBeNull();
    expect(g!.road).toBe('garage:0');
    expect(g!.coins).toBe(0);
    w = g!.workshop;
    expect(roadStep(w, 'garage', 0)).toBe(1);
    // Бесплатный шаг дороги не считается тратой.
    expect(workshopCoins(w)).toBe(0);
    expect(earnChallenge(w, '10', ['garage'])).toBeNull();
    expect(tuningsPending(w)).toEqual(['10']);
    expect(tuningCandidates(w, ['garage'])).toEqual(['lift']);
    expect(freeTuning(w, 'workbench')).toBe('notUpgraded');
    const before = workshopBolts(w);
    const t = freeTuning(w, 'lift');
    if (typeof t === 'string') throw new Error(t);
    expect(buildingStep(t, 'lift')).toBe(3);
    expect(workshopBolts(t)).toBe(before);
    expect(tuningsPending(t)).toEqual([]);
    expect(freeTuning(t, 'lift')).toBe('none');
  });

  it('все дороги с разметкой — монеты вместо шага', () => {
    const w = defaultWorkshop();
    for (let i = 0; i < 4; i++) w.roads[`garage:${i}`] = 3;
    const g = earnChallenge(w, '20', ['garage'])!;
    expect(g.road).toBeNull();
    expect(g.coins).toBe(100);
  });
});

describe('сохранение мастерской', () => {
  it('normalizeWorkshop отбрасывает мусор и ограничивает ступени', () => {
    expect(normalizeWorkshop(null)).toEqual(defaultWorkshop());
    const w = normalizeWorkshop({
      buildings: { workbench: 7, lift: 1.5, nope: 2, tyres: -1 },
      roads: { 'garage:0': 9, 'garage:9': 1, 'moon:0': 1 },
      decor: { owned: ['garage:1:0', 'garage:99:0', 'garage:0:9', 5], placed: { 'garage:1': 0, 'garage:2': 0 } },
      car: { garage: 20, moon: 3 },
      challenges: { earned: ['10', '10', 3], tuned: { '10': 'workbench', '20': 'lift' }, roads: { '10': 'garage:0:0' } },
    });
    expect(w.buildings).toEqual({ workbench: 3, lift: 1 });
    expect(w.roads).toEqual({ 'garage:0': 3 });
    expect(w.decor.legacy).toEqual(['garage:1:0']);
    expect(Object.values(w.decor.placed.garage)).toHaveLength(1);
    expect(w.car).toEqual({ garage: 8 });
    expect(w.challenges).toEqual({ earned: ['10'], tuned: { '10': 'workbench' }, roads: { '10': 'garage:0:0' } });
  });

  it('разворот постройки: туда и обратно, мусор отбрасывается, при слиянии важнее это устройство', () => {
    const w = flipBuilding(flipBuilding(defaultWorkshop(), 'workbench'), 'press');
    expect([buildingFlipped(w, 'workbench'), buildingFlipped(w, 'press'), buildingFlipped(w, 'conveyor')]).toEqual([true, true, false]);
    expect(flipBuilding(w, 'nope')).toBe(w);
    expect(normalizeWorkshop({ ...w, flip: { ...w.flip, nope: true, conveyor: 1 } }).flip).toEqual(w.flip);
    const back = flipBuilding(w, 'press');
    expect(buildingFlipped(mergeWorkshop(back, w), 'press')).toBe(false);
    expect(buildingFlipped(mergeWorkshop(defaultWorkshop(), w), 'press')).toBe(true);
  });
  it('слияние устройств: ступени — максимум, купленное — объединение, баланс не удваивается', () => {
    const a = restoreN(defaultWorkshop(), 'garage', 3);
    const b = restoreN(defaultWorkshop(), 'garage', 5);
    b.decor.bought.plant_tyre_bed = 1;
    b.decor.placed.garage = { 0: 'plant_tyre_bed' };
    const m = mergeWorkshop(a, b);
    expect(restoredCount(m, 'garage')).toBe(5);
    expect(m.decor).toEqual(b.decor);
    expect(mergeWorkshop(m, m)).toEqual(m);
    const ea = { ...defaultEconomy(), coinsEarned: 100, workshop: a };
    const eb = { ...defaultEconomy(), coinsEarned: 100, workshop: b };
    const me = mergeEconomy(ea, eb);
    expect(balance(me, 'coins')).toBe(85);
    expect(normalizeEconomy(JSON.parse(JSON.stringify(me)))).toEqual(me);
  });
});
