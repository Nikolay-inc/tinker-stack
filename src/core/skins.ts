// Скины (этап 11.2, по образцу wardrobe.ts Glowtrail): детали, стеллаж, лампа, машина в гараже и одежда енота.
// Чистые данные и правила без Phaser: редкость, откуда берётся (монеты, болты, награда района, календарь, стартовый
// набор), что надето. Рисунки — src/ui/skinArt.ts, тексты — i18n `skin.<id>`. Одежда енота — это еноты-аватары
// (src/core/avatars.ts): купленные хранятся в economy.skins (номера аватаров, как редкий енот календаря),
// надетый — profile.avatar; остальное — economy.style.

import type { Workshop } from './workshop';
import { CAR_STAGES, type DistrictId } from './workshopData';

export type SkinSlot = 'pieces' | 'rack' | 'lamp' | 'car' | 'outfit';
export type Rarity = 'common' | 'rare' | 'epic' | 'special';
/** Откуда берётся: есть сразу, за монеты, за болты, награда района (собрана машина мечты), календарь, стартовый набор. */
export type SkinSource = 'start' | 'coins' | 'bolts' | 'district' | 'daily' | 'starter';
export type StyleSlot = Exclude<SkinSlot, 'outfit'>;

export const SKIN_SLOTS: readonly SkinSlot[] = ['pieces', 'rack', 'lamp', 'car', 'outfit'];
export const STYLE_SLOTS: readonly StyleSlot[] = ['pieces', 'rack', 'lamp', 'car'];

export interface SkinItem {
  id: string;
  slot: SkinSlot;
  rarity: Rarity;
  source: SkinSource;
  /** Цена: монеты (source 'coins') или болты ('bolts'); у остальных — 0. */
  price: number;
  /** Район, за машину мечты которого выдаётся (source 'district'). */
  district?: DistrictId;
  /** Одежда енота: номер аватара (AVATARS). */
  avatar?: number;
}

const s = (id: string, slot: SkinSlot, rarity: Rarity, source: SkinSource, price = 0, extra: Partial<SkinItem> = {}): SkinItem => ({ id, slot, rarity, source, price, ...extra });

/**
 * Каталог. Цены за монеты — 60…400 (их же берёт модель экономики, `skinCoinPrices`), за болты — 20…30
 * (болтов конечное число, поэтому немного и дёшево). Первая вещь слота — та, что есть сразу.
 */
export const SKINS: readonly SkinItem[] = [
  // Детали: цвета всегда узнаваемы, меняется отделка.
  s('pieces-classic', 'pieces', 'common', 'start'),
  s('pieces-retro', 'pieces', 'rare', 'coins', 220),
  s('pieces-chrome', 'pieces', 'epic', 'coins', 400),
  s('pieces-neon', 'pieces', 'epic', 'district', 0, { district: 'factory' }),
  // Стеллаж.
  s('rack-steel', 'rack', 'common', 'start'),
  s('rack-red', 'rack', 'common', 'coins', 90),
  s('rack-blue', 'rack', 'rare', 'bolts', 20),
  s('rack-chrome', 'rack', 'epic', 'district', 0, { district: 'garage' }),
  // Лампа над стеллажом.
  s('lamp-classic', 'lamp', 'common', 'start'),
  s('lamp-red', 'lamp', 'common', 'coins', 60),
  s('lamp-search', 'lamp', 'rare', 'district', 0, { district: 'scrapyard' }),
  s('lamp-neon', 'lamp', 'epic', 'starter'),
  // Машина в гараже — покраска седана мечты «Гаража» (мастерская, трасса за енотом).
  s('car-cherry', 'car', 'common', 'start'),
  s('car-sky', 'car', 'common', 'coins', 120),
  s('car-mint', 'car', 'rare', 'bolts', 25),
  s('car-gold', 'car', 'special', 'daily'),
  // Одежда енота: еноты-аватары за покупку (4–5 — за звёзды, в профиле; 6 «Хром» — календарь).
  s('outfit-chrome', 'outfit', 'special', 'daily', 0, { avatar: 6 }),
  s('outfit-welder', 'outfit', 'common', 'coins', 150, { avatar: 7 }),
  s('outfit-racer', 'outfit', 'rare', 'coins', 250, { avatar: 8 }),
  s('outfit-night', 'outfit', 'rare', 'bolts', 30, { avatar: 9 }),
  s('outfit-gold', 'outfit', 'epic', 'coins', 400, { avatar: 10 }),
];

export const skinById = (id: string) => SKINS.find((x) => x.id === id);
export const skinsOf = (slot: SkinSlot) => SKINS.filter((x) => x.slot === slot);
export const skinOfAvatar = (avatar: number) => SKINS.find((x) => x.avatar === avatar);

/** Цены скинов за монеты по возрастанию — для модели экономики. */
export const skinCoinPrices = () => SKINS.filter((x) => x.source === 'coins').map((x) => x.price).sort((a, b) => a - b);
/** Цены скинов за болты — для модели экономики. */
export const skinBoltPrices = () => SKINS.filter((x) => x.source === 'bolts').map((x) => x.price).sort((a, b) => a - b);

/** Скины 7-го дня календаря — по порядку, пока есть что дарить (дальше — монеты). */
export const CALENDAR_SKINS: readonly string[] = ['outfit-chrome', 'car-gold'];
/** Скин стартового набора (покупка в приложении, src/core/shop.ts). */
export const STARTER_SKIN = 'lamp-neon';

// ---------------------------------------------------------------------------
// Состояние

export interface StyleState {
  /** Купленные и полученные скины слотов pieces / rack / lamp / car (кроме тех, что есть сразу). */
  owned: string[];
  /** Надето по слотам. */
  equipped: Record<StyleSlot, string>;
}

export const DEFAULT_EQUIPPED: Record<StyleSlot, string> = { pieces: 'pieces-classic', rack: 'rack-steel', lamp: 'lamp-classic', car: 'car-cherry' };
export const defaultStyle = (): StyleState => ({ owned: [], equipped: { ...DEFAULT_EQUIPPED } });

/** Что нужно, чтобы знать, есть ли скин: свои скины, еноты (номера аватаров), мастерская (награды районов). */
export interface SkinOwner {
  style: StyleState;
  skins: number[];
  workshop: Pick<Workshop, 'car'>;
  /** Куплен стартовый набор — его скин свой и без записи в owned (восстановление прав стора на новом устройстве). */
  shop?: { starter: boolean };
}

/** Награда района открыта: машина мечты района собрана целиком. */
export const districtDone = (w: Pick<Workshop, 'car'>, d: DistrictId) => (w.car[d] ?? 0) >= CAR_STAGES.length;

export function ownsSkin(o: SkinOwner, id: string): boolean {
  const it = skinById(id);
  if (!it) return false;
  if (it.source === 'start') return true;
  if (it.avatar !== undefined) return o.skins.includes(it.avatar);
  if (it.source === 'district' && it.district && districtDone(o.workshop, it.district)) return true;
  if (it.source === 'starter' && o.shop?.starter) return true;
  return o.style.owned.includes(id);
}

/** Выдать скин (покупка, календарь, набор): одежда — в еноты, остальное — в style.owned. */
export function grantSkin<T extends SkinOwner>(o: T, id: string): T {
  const it = skinById(id);
  if (!it || ownsSkin(o, id)) return o;
  if (it.avatar !== undefined) return { ...o, skins: [...o.skins, it.avatar] };
  return { ...o, style: { ...o.style, owned: [...o.style.owned, id] } };
}

/** Надеть скин слота (кроме одежды — её надевает профиль): только свой. */
export function equipSkin<T extends SkinOwner>(o: T, id: string): T {
  const it = skinById(id);
  if (!it || it.slot === 'outfit' || !ownsSkin(o, id)) return o;
  return { ...o, style: { ...o.style, equipped: { ...o.style.equipped, [it.slot]: id } } };
}

/** Надетый скин слота (не свой или неизвестный — тот, что есть сразу). */
export function equippedSkin(o: SkinOwner, slot: StyleSlot): string {
  const id = o.style.equipped[slot];
  return id && skinById(id)?.slot === slot && ownsSkin(o, id) ? id : DEFAULT_EQUIPPED[slot];
}

/** Скины районов, которые открыты (машина собрана) — для уведомления «награда района». */
export const districtSkins = (w: Pick<Workshop, 'car'>) => SKINS.filter((x) => x.source === 'district' && x.district && districtDone(w, x.district));

// ---------------------------------------------------------------------------
// Нормализация и слияние

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function normalizeStyle(raw: unknown): StyleState {
  const st = defaultStyle();
  if (!isObj(raw)) return st;
  if (Array.isArray(raw.owned)) st.owned = [...new Set(raw.owned.filter((x): x is string => typeof x === 'string' && !!skinById(x) && skinById(x)!.slot !== 'outfit' && skinById(x)!.source !== 'start'))];
  if (isObj(raw.equipped))
    for (const slot of STYLE_SLOTS) {
      const id = raw.equipped[slot];
      if (typeof id === 'string' && skinById(id)?.slot === slot) st.equipped[slot] = id;
    }
  return st;
}

/** Слияние двух устройств: купленное — объединение, надетое — с этого устройства. */
export function mergeStyle(local: StyleState, cloud: StyleState | null): StyleState {
  if (!cloud) return local;
  return { owned: [...new Set([...local.owned, ...cloud.owned])], equipped: { ...local.equipped } };
}
