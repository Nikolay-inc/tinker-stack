import { beforeEach, describe, expect, it } from 'vitest';
import { districtVisited, newDistrict, takeNewDistrict, visitDistrict } from '../src/district';
import { takeRepUp } from '../src/orders';
import { memoryBackend, SaveService } from '../src/save/SaveService';
import { markTip } from '../src/tutorial';

const pass = (n: number) => SaveService.update((d) => void (d.progress.stars[n] = 2));

beforeEach(() => {
  SaveService.setBackend(memoryBackend());
});

describe('новый район мастерской (1.1.0)', () => {
  it('открылся после уровня 30: окно один раз, напоминания — пока игрок не зайдёт', () => {
    expect(newDistrict()).toBeNull();
    pass(30);
    expect(newDistrict()).toBe('scrapyard');
    expect(takeNewDistrict()).toBe('scrapyard');
    expect(takeNewDistrict()).toBeNull();
    expect(newDistrict()).toBe('scrapyard');
    visitDistrict('scrapyard');
    expect(newDistrict()).toBeNull();
  });

  it('пропущенный уровень 30 тоже открывает район', () => {
    SaveService.update((d) => void (d.progress.skipped[30] = true));
    expect(newDistrict()).toBe('scrapyard');
  });

  it('кто был на «Свалке» до обновления (знакомство ws_scrapyard), окна не видит; «Завод» — покажет', () => {
    pass(30);
    pass(60);
    markTip('ws_scrapyard');
    expect(districtVisited('scrapyard')).toBe(true);
    expect(takeNewDistrict()).toBe('factory');
  });
});

describe('новый уровень репутации', () => {
  const steps = (n: number) =>
    SaveService.update((d) => {
      const ids = ['workbench', 'lift', 'tyres', 'welding', 'compressor', 'racks', 'paint-corner', 'radio-room', 'storage', 'neon-sign'];
      d.economy.workshop.buildings = Object.fromEntries(ids.map((id, i) => [id, Math.min(3, Math.max(0, n - i * 3))]).filter(([, v]) => v));
    });

  it('каждый уровень — один раз, болты за уровень; ступень — вместе с уровнем', () => {
    expect(takeRepUp()).toBeNull();
    steps(5);
    expect(takeRepUp()).toEqual({ level: 1, bolts: 2, tier: null });
    expect(takeRepUp()).toBeNull();
    steps(30);
    expect(takeRepUp()).toEqual({ level: 6, bolts: 5 * 2 + 10, tier: 1 });
  });

  it('старое сохранение: о прежних уровнях не сообщаем', () => {
    steps(12);
    SaveService.update((d) => void (d.economy.orders.levelSeen = null));
    expect(takeRepUp()).toBeNull();
    steps(15);
    expect(takeRepUp()).toEqual({ level: 3, bolts: 2, tier: null });
  });
});
