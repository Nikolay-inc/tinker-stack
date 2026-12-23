// Украшения 2.0: каталог, расстановка, перенос старых сохранений (tests/fixtures), премиум через тестовый стор.
import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DECOR,
  DECOR_REP_MAX,
  DECOR_TABS,
  decorAt,
  decorCount,
  decorFits,
  decorFlipped,
  decorInStock,
  decorItem,
  decorOfTab,
  decorPlacedCount,
  decorRep,
  defaultDecor,
  flipDecor,
  freePlaces,
  legacyId,
  mergeDecor,
  moveDecor,
  normalizeDecor,
  placeDecor,
  PREMIUM_DECOR,
  storeDecor,
  type Decor,
} from '../src/core/decor';
import { PLACE_KINDS, placeKind, PLACES } from '../src/core/decorPlaces';
import { balance, mergeEconomy } from '../src/core/economy';
import { decorOfPurchases, PRODUCT_GRANTS } from '../src/core/shop';
import { OLD_DECOR_SLOTS, oldDecorPrice, oldDecorVariants } from '../src/core/workshopData';
import { hasKey, LANGS, table } from '../src/i18n';
import { noAds } from '../src/monetization/ads';
import { productId } from '../src/monetization/config';
import * as M from '../src/monetization/index';
import { noStore, testStore } from '../src/monetization/store';
import { memoryBackend, migrate, SaveService } from '../src/save/SaveService';
import { premiumDecor, relocateDecor, removeDecor, setDecor } from '../src/workshopStore';

const ALL = ['garage', 'scrapyard', 'factory'] as const;
const RICH = { coins: 1e6, bolts: 1e6, premium: [] as string[] };
const SMALL = 0;
const LARGE = PLACE_KINDS.small;
const ROAD = PLACES - 1;
const put = (d: Decor, ...a: [(typeof ALL)[number], number, string, boolean?]) => {
  const r = placeDecor(d, a[0], a[1], a[2], RICH, ALL, a[3]);
  if (typeof r === 'string') throw new Error(r);
  return r;
};
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));

describe('каталог', () => {
  it('23 обычных и 6 премиум: цена одна, вкладки, премиум — и в своей, и в тематической', () => {
    expect(DECOR).toHaveLength(29);
    expect(PREMIUM_DECOR).toHaveLength(6);
    for (const d of DECOR) expect([d.coins, d.bolts, d.product].filter(Boolean), d.id).toHaveLength(1);
    expect(decorOfTab('all')).toHaveLength(29);
    expect(decorOfTab('premium')).toEqual(PREMIUM_DECOR);
    expect(DECOR_TABS.slice(2).flatMap(decorOfTab)).toHaveLength(29);
    for (const k of ['small', 'large', 'road'] as const) expect(DECOR.some((d) => d.coins && d.fits[0] === k)).toBe(true);
  });
  it('названия на трёх языках, у премиума — и описание', () => {
    for (const l of LANGS) for (const d of DECOR) expect(table(l)[`decor.${d.id}`], `${l} ${d.id}`).toBeTruthy();
    for (const d of PREMIUM_DECOR) expect(hasKey(`decor.${d.id}.text`)).toBe(true);
  });
  it('товары стора: decor_<id без prem_>', () => {
    for (const d of PREMIUM_DECOR) {
      expect(d.product).toBe(d.id.replace('prem_', 'decor_'));
      expect(productId(d.product!)).toBe(`com.severgames.tinkerstack.${d.product}`);
      expect(PRODUCT_GRANTS[d.product!]).toEqual({ decor: d.id });
    }
  });
});

describe('расстановка', () => {
  it('нельзя на неподходящее и на занятое место, в закрытый район, без денег', () => {
    const d = put(defaultDecor(), 'garage', SMALL, 'plant_pot').decor;
    expect(placeDecor(d, 'garage', SMALL, 'sign_arrow', RICH, ALL)).toBe('taken');
    expect(placeDecor(d, 'garage', SMALL + 1, 'plant_bush', RICH, ALL)).toBe('unfit');
    expect(placeDecor(d, 'garage', LARGE, 'light_bulbs_road', RICH, ALL)).toBe('unfit');
    expect(placeDecor(d, 'garage', ROAD, 'plant_pot', RICH, ALL)).toBe('unfit');
    expect(placeDecor(d, 'garage', PLACES, 'plant_pot', RICH, ALL)).toBe('bad');
    expect(placeDecor(d, 'garage', 1, 'nope', RICH, ALL)).toBe('bad');
    expect(placeDecor(d, 'factory', 1, 'plant_pot', RICH, ['garage'])).toBe('locked');
    expect(placeDecor(d, 'garage', 1, 'plant_pot', { coins: 1, bolts: 0, premium: [] }, ALL)).toBe('notEnoughCoins');
    expect(placeDecor(d, 'garage', LARGE, 'retro_soda', { coins: 0, bolts: 1, premium: [] }, ALL)).toBe('notEnoughBolts');
  });
  it('малое подходит и на большое место; свободные места — только подходящие и пустые', () => {
    expect(decorFits('plant_pot', LARGE)).toBe(true);
    const d = put(defaultDecor(), 'garage', LARGE, 'plant_bush').decor;
    const free = freePlaces(d, 'garage', 'plant_bush');
    expect(free).toHaveLength(PLACE_KINDS.large - 1);
    for (const s of free) expect(placeKind(s)).toBe('large');
    expect(freePlaces(d, 'scrapyard', 'flag_bunting_road')).toHaveLength(PLACE_KINDS.road);
  });
  it('одно и то же можно купить несколько раз; со склада — бесплатно и в любой район', () => {
    let d = put(defaultDecor(), 'garage', 0, 'plant_pot').decor;
    const two = put(d, 'garage', 1, 'plant_pot');
    expect(two.bought).toEqual({ currency: 'coins', amount: decorItem('plant_pot')!.coins });
    d = storeDecor(two.decor, 'garage', 0);
    expect([decorCount(d, 'plant_pot'), decorPlacedCount(d, 'plant_pot'), decorInStock(d, 'plant_pot', [])]).toEqual([2, 1, true]);
    const r = put(d, 'factory', 3, 'plant_pot');
    expect(r.bought).toBeNull();
    expect(decorInStock(r.decor, 'plant_pot', [])).toBe(false);
  });
  it('«Переставить» и «Заменить»: прежнее уходит на склад, ничего не теряется', () => {
    let d = put(defaultDecor(), 'garage', 0, 'plant_pot').decor;
    d = put(d, 'garage', 1, 'sign_arrow').decor;
    expect(moveDecor(d, 'garage', 0, 1)).toBe('taken');
    expect(moveDecor(d, 'garage', 0, ROAD)).toBe('unfit');
    expect(moveDecor(d, 'garage', 5, 6)).toBe('bad');
    d = moveDecor(d, 'garage', 0, 7) as Decor;
    expect([decorAt(d, 'garage', 0), decorAt(d, 'garage', 7)]).toEqual([null, 'plant_pot']);
    d = put(d, 'garage', 7, 'retro_cone_set', true).decor;
    expect(decorAt(d, 'garage', 7)).toBe('retro_cone_set');
    expect(decorInStock(d, 'plant_pot', [])).toBe(true);
    // Заменить на то же самое — не покупка.
    expect(put(d, 'garage', 7, 'retro_cone_set', true).bought).toBeNull();
  });
  it('разворот: переезжает с украшением, сбрасывается при замене и на складе, бесплатен', () => {
    let d = put(defaultDecor(), 'garage', 0, 'plant_pot').decor;
    expect(flipDecor(d, 'garage', 5)).toBeNull();
    d = flipDecor(d, 'garage', 0)!;
    expect(decorFlipped(d, 'garage', 0)).toBe(true);
    expect(d.bought).toEqual({ plant_pot: 1 });
    expect(flipDecor(d, 'garage', 0)!.flipped).toEqual({});
    d = moveDecor(d, 'garage', 0, 7) as Decor;
    expect([decorFlipped(d, 'garage', 0), decorFlipped(d, 'garage', 7)]).toEqual([false, true]);
    expect(put(d, 'garage', 7, 'sign_arrow', true).decor.flipped).toEqual({});
    expect(storeDecor(d, 'garage', 7).flipped).toEqual({});
    // Сохранение и слияние: свободное место берёт из облака и разворот, занятое — как на этом устройстве.
    expect(normalizeDecor(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(normalizeDecor({ ...d, flipped: { garage: [7, 8, 'x'], moon: [1] } }).flipped).toEqual({ garage: [7] });
    expect(mergeDecor(defaultDecor(), d).flipped).toEqual({ garage: [7] });
    expect(mergeDecor(flipDecor(d, 'garage', 7)!, d).flipped).toEqual({});
  });
  it('премиум: без покупки не ставится, купленный — сколько угодно раз', () => {
    const id = 'prem_gold_car';
    expect(placeDecor(defaultDecor(), 'garage', LARGE, id, RICH, ALL)).toBe('notOwned');
    let d = defaultDecor();
    for (const [i, x] of ALL.entries()) {
      const r = placeDecor(d, x, LARGE + i, id, { coins: 0, bolts: 0, premium: [id] }, ALL);
      if (typeof r === 'string') throw new Error(r);
      expect(r.bought).toBeNull();
      d = r.decor;
    }
    expect(decorPlacedCount(d, id)).toBe(3);
    expect(decorRep(d)).toBe(0);
  });
  it('репутация за украшения ограничена', () => {
    expect(decorRep({ ...defaultDecor(), bought: { sign_arrow: 500 } })).toBe(DECOR_REP_MAX);
  });
});

describe('перенос сохранений до 1.1', () => {
  it.each(['save-v13-mid', 'save-v13-full'])('%s: каждая покупка стала украшением, стоявшее стоит или на складе, баланс прежний', (name) => {
    const raw = fixture(name);
    const old = raw.economy.workshop.decor as { owned: string[]; placed: Record<string, number> };
    const save = migrate(raw);
    const d = save.economy.workshop.decor;
    expect(d.legacy).toEqual(old.owned);
    const count = (id: string) => old.owned.filter((k) => legacyId(k) === id).length;
    for (const it of DECOR) {
      expect(decorCount(d, it.id), it.id).toBe(count(it.id));
      expect(decorPlacedCount(d, it.id)).toBeLessThanOrEqual(decorCount(d, it.id));
    }
    // Стоявшее в районе — там же, пока есть подходящие места; остальное — на складе.
    for (const x of ALL) {
      const want = Object.entries(old.placed).filter(([k]) => k.startsWith(`${x}:`)).map(([k, v]) => legacyId(`${k}:${v}`));
      const stand = Object.values(d.placed[x] ?? {});
      for (const id of new Set(want)) {
        const n = want.filter((y) => y === id).length;
        const m = stand.filter((y) => y === id).length;
        if (m < n) expect(freePlaces(d, x, id), `${x} ${id}`).toHaveLength(0);
      }
      for (const [s, id] of Object.entries(d.placed[x] ?? {})) expect(decorFits(id, Number(s))).toBe(true);
    }
    // Потраченное — по старым ценам: монеты и болты игрока не меняются.
    const spent = (c: string) => old.owned.reduce((n, k) => ((p) => n + (p.currency === c ? p.amount : 0))(oldDecorPrice(k.split(':')[0] as 'garage', Number(k.split(':')[2]))), 0);
    const without = { ...save.economy, workshop: { ...save.economy.workshop, decor: defaultDecor() } };
    expect(balance(save.economy, 'coins')).toBe(balance(without, 'coins') - spent('coins'));
    // Повторная загрузка ничего не меняет.
    expect(migrate(JSON.parse(JSON.stringify(save))).economy.workshop.decor).toEqual(d);
  });
  it('облако: старое сохранение и новое устройство сливаются без потерь', () => {
    const cloud = migrate(fixture('save-v13-full')).economy;
    const local = migrate(fixture('save-v13-mid')).economy;
    local.workshop.decor = put(local.workshop.decor, 'garage', LARGE + 5, 'plant_bush').decor;
    const m = mergeEconomy(local, cloud).workshop.decor;
    expect(new Set(m.legacy)).toEqual(new Set([...cloud.workshop.decor.legacy, ...local.workshop.decor.legacy]));
    expect(m.bought.plant_bush).toBe(1);
    for (const [s, id] of Object.entries(local.workshop.decor.placed.garage)) expect(decorAt(m, 'garage', Number(s))).toBe(id);
    for (const it of DECOR) expect(decorPlacedCount(m, it.id)).toBeLessThanOrEqual(decorCount(m, it.id));
    expect(mergeDecor(m, m)).toEqual(m);
  });
  it('у каждого украшения есть картинка, у рисунков с надписью — и развёрнутая', () => {
    const drawn = readdirSync('public/art/workshop/decor');
    for (const { id } of DECOR) expect(drawn).toContain(`${id}.webp`);
    for (const id of ['flag_banner_road', 'prem_neon_arch']) expect(drawn).toContain(`${id}_flip.webp`);
  });

  it('старые покупки не превращаются в украшения без картинки (они скрыты)', () => {
    const drawn = readdirSync('public/art/workshop/decor').map((f) => f.replace('.webp', ''));
    for (let slot = 0; slot < OLD_DECOR_SLOTS; slot++) for (let v = 0; v < oldDecorVariants(slot); v++) expect(drawn).toContain(legacyId(`garage:${slot}:${v}`));
  });
  it('мусор отбрасывается, лишнее стоящее — на склад', () => {
    const d = normalizeDecor({ bought: { plant_pot: 1, nope: 4, prem_gold_car: 2 }, legacy: ['moon:1:0', 'garage:1:0'], placed: { garage: { 0: 'plant_pot', 1: 'plant_pot', 2: 'plant_bush', 99: 'plant_pot' }, moon: { 0: 'plant_pot' } } });
    expect(d).toEqual({ bought: { plant_pot: 1 }, legacy: ['garage:1:0'], placed: { garage: { 0: 'plant_pot' } }, flipped: {} });
  });
});

describe('премиум-украшения через тестовый стор', () => {
  const store = (mem: { v: string | null }) => testStore({ confirm: async () => true, storage: { get: () => mem.v, set: (v) => void (mem.v = v) }, locale: 'en-US' });
  const start = async (mem: { v: string | null }) => {
    SaveService.setBackend(memoryBackend());
    M.setMonetization({ ads: noAds, store: store(mem) });
    await M.startStore(null);
    await M.loadProducts();
  };
  beforeEach(() => void SaveService.setBackend(memoryBackend()));

  it('купил — поставил сколько угодно; повторная покупка — «уже ваше»; новое устройство — «Восстановить покупки»', async () => {
    const mem = { v: null as string | null };
    await start(mem);
    expect(typeof setDecor('garage', LARGE, 'prem_tyre_fountain')).toBe('string');
    expect(await M.buy('decor_tyre_fountain')).toBe('ok');
    expect(premiumDecor()).toEqual(['prem_tyre_fountain']);
    expect(typeof setDecor('garage', LARGE, 'prem_tyre_fountain')).not.toBe('string');
    expect(typeof setDecor('garage', LARGE + 1, 'prem_tyre_fountain')).not.toBe('string');
    expect(relocateDecor('garage', LARGE, LARGE + 2)).toBeTruthy();
    removeDecor('garage', LARGE + 1);
    expect(Object.values(SaveService.load().economy.workshop.decor.placed.garage)).toEqual(['prem_tyre_fountain']);
    expect(M.noAdsOwned()).toBe(false);
    expect(await M.buy('decor_tyre_fountain')).toBe('restored');
    // Чистое устройство, тот же аккаунт стора.
    SaveService.setBackend(memoryBackend());
    M.setMonetization({ ads: noAds, store: store(mem) });
    expect((await M.restorePurchases())?.decor).toBe(1);
    expect(premiumDecor()).toEqual(['prem_tyre_fountain']);
  });
  it('права — по купленным товарам, остальные товары украшений не дают', () => {
    expect(decorOfPurchases(['noads', 'decor_gold_car', 'coins_s'])).toEqual(['prem_gold_car']);
  });
  it('без стора (веб) премиум не купить', async () => {
    M.setMonetization({ ads: noAds, store: noStore });
    expect(M.storeSupported()).toBe(false);
    expect(premiumDecor()).toEqual([]);
  });
});
