import { describe, expect, it } from 'vitest';
import { defaultEconomy, mergeEconomy, normalizeEconomy } from '../src/core/economy';
import {
  CALENDAR_SKINS,
  DEFAULT_EQUIPPED,
  districtSkins,
  equippedSkin,
  equipSkin,
  grantSkin,
  normalizeStyle,
  ownsSkin,
  SKIN_SLOTS,
  skinById,
  skinBoltPrices,
  skinCoinPrices,
  SKINS,
  skinsOf,
  STARTER_SKIN,
} from '../src/core/skins';
import { AVATARS } from '../src/core/avatars';
import { CAR_STAGES, PRICES } from '../src/core/workshopData';
import { applyTransaction, defaultShop, PRODUCT_GRANTS } from '../src/core/shop';

describe('скины (этап 11.2): каталог', () => {
  it('у каждого слота — вещь «есть сразу» первой, детали — хром, ретро, неон', () => {
    for (const slot of SKIN_SLOTS) {
      const list = skinsOf(slot);
      expect(list.length).toBeGreaterThanOrEqual(3);
      if (slot !== 'outfit') expect(list[0].source).toBe('start');
    }
    expect(skinsOf('pieces').map((x) => x.id)).toEqual(['pieces-classic', 'pieces-retro', 'pieces-chrome', 'pieces-neon']);
    expect(new Set(SKINS.map((x) => x.id)).size).toBe(SKINS.length);
  });

  it('цены: за монеты или болты есть цена, у наград — нет; одежда — енот из AVATARS', () => {
    for (const it of SKINS) {
      if (it.source === 'coins' || it.source === 'bolts') expect(it.price).toBeGreaterThan(0);
      else expect(it.price).toBe(0);
      if (it.source === 'district') expect(it.district).toBeDefined();
      if (it.slot === 'outfit') expect(AVATARS[it.avatar!].stars).toBe(-1);
    }
    expect(PRICES.skins).toEqual(skinCoinPrices());
    expect(PRICES.skinBolts).toEqual(skinBoltPrices());
    // Награды районов — по одной на район, календаря — по очереди, набора — одна.
    expect(SKINS.filter((x) => x.source === 'district').map((x) => x.district).sort()).toEqual(['factory', 'garage', 'scrapyard']);
    expect(CALENDAR_SKINS.every((id) => skinById(id)?.source === 'daily')).toBe(true);
    expect(skinById(STARTER_SKIN)?.source).toBe('starter');
    expect(PRODUCT_GRANTS.starter.item).toBe(STARTER_SKIN);
  });
});

describe('скины: владение и надевание', () => {
  it('сразу — только стартовые; купленное — своё; чужое не надеть', () => {
    const e = defaultEconomy();
    expect(ownsSkin(e, 'rack-steel')).toBe(true);
    expect(ownsSkin(e, 'rack-red')).toBe(false);
    expect(equipSkin(e, 'rack-red')).toBe(e);
    const g = grantSkin(e, 'rack-red');
    expect(grantSkin(g, 'rack-red')).toBe(g);
    const w = equipSkin(g, 'rack-red');
    expect(equippedSkin(w, 'rack')).toBe('rack-red');
    expect(equippedSkin(e, 'rack')).toBe(DEFAULT_EQUIPPED.rack);
  });

  it('одежда — еноты в economy.skins, её надевает профиль', () => {
    const e = grantSkin(defaultEconomy(), 'outfit-racer');
    expect(e.skins).toEqual([skinById('outfit-racer')!.avatar]);
    expect(e.style.owned).toEqual([]);
    expect(equipSkin(e, 'outfit-racer')).toBe(e);
  });

  it('награда района — своя, когда машина мечты района собрана', () => {
    const e = defaultEconomy();
    expect(ownsSkin(e, 'rack-chrome')).toBe(false);
    const done = { ...e, workshop: { ...e.workshop, car: { ...e.workshop.car, garage: CAR_STAGES.length } } };
    expect(ownsSkin(done, 'rack-chrome')).toBe(true);
    expect(districtSkins(done.workshop).map((x) => x.id)).toEqual(['rack-chrome']);
    expect(equippedSkin(equipSkin(done, 'rack-chrome'), 'rack')).toBe('rack-chrome');
  });

  it('стартовый набор: скин при покупке, при восстановлении и по праву стора', () => {
    const r = applyTransaction(defaultShop(), 'starter', 'st-1')!;
    expect(r.grant.item).toBe(STARTER_SKIN);
    expect(applyTransaction(defaultShop(), 'starter', 'st-1', 'restore')!.grant).toEqual({ item: STARTER_SKIN });
    const e = { ...defaultEconomy(), shop: { ...defaultShop(), starter: true } };
    expect(ownsSkin(e, STARTER_SKIN)).toBe(true);
  });
});

describe('скины: сохранение', () => {
  it('normalizeStyle: мусор и чужие слоты отбрасываются', () => {
    const s = normalizeStyle({ owned: ['rack-red', 'rack-red', 'nope', 5], equipped: { rack: 'lamp-red', lamp: 'lamp-red', car: 7 } });
    expect(s.owned).toEqual(['rack-red']);
    expect(s.equipped.rack).toBe(DEFAULT_EQUIPPED.rack);
    expect(s.equipped.lamp).toBe('lamp-red');
    expect(s.equipped.car).toBe(DEFAULT_EQUIPPED.car);
    expect(normalizeEconomy({}).style).toEqual(normalizeStyle(undefined));
  });

  it('слияние устройств: купленное объединяется, надетое — с этого устройства', () => {
    const a = equipSkin(grantSkin(defaultEconomy(), 'rack-red'), 'rack-red');
    const b = equipSkin(grantSkin(defaultEconomy(), 'lamp-red'), 'lamp-red');
    const m = mergeEconomy(a, b);
    expect(m.style.owned.sort()).toEqual(['lamp-red', 'rack-red']);
    expect(m.style.equipped.rack).toBe('rack-red');
  });
});
