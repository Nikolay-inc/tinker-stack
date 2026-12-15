// Скины поверх сохранения (этап 11.2): есть ли, что надето, купить, надеть, выдать в награду. Правила — core/skins.ts.

import { balance, spend, type Currency } from './core/economy';
import { equippedSkin, equipSkin, grantSkin, ownsSkin, skinById, type SkinItem, type StyleSlot } from './core/skins';
import { setAvatar } from './profile';
import { SaveService } from './save/SaveService';

const owner = () => SaveService.load().economy;

export const hasSkin = (id: string) => ownsSkin(owner(), id);
export const equipped = (slot: StyleSlot) => equippedSkin(owner(), slot);

/** Скин надет (одежда — енот профиля). */
export function isWorn(it: SkinItem): boolean {
  if (it.avatar !== undefined) return SaveService.load().profile.avatar === it.avatar;
  return it.slot !== 'outfit' && equipped(it.slot) === it.id;
}

/** Валюта цены скина (null — не продаётся). */
export const skinCurrency = (it: SkinItem): Currency | null => (it.source === 'coins' ? 'coins' : it.source === 'bolts' ? 'bolts' : null);

/** Сколько не хватает на скин (0 — хватает). */
export function skinShortage(it: SkinItem): number {
  const c = skinCurrency(it);
  if (!c) return 0;
  const d = SaveService.load();
  return Math.max(0, it.price - balance(d.economy, c, d.progress.stars));
}

/** Купить скин: 'ok', 'owned', 'not_for_sale' или 'not_enough' (ничего не списано). */
export function buySkin(id: string): 'ok' | 'owned' | 'not_for_sale' | 'not_enough' {
  const it = skinById(id);
  const c = it && skinCurrency(it);
  if (!it || !c) return 'not_for_sale';
  if (hasSkin(id)) return 'owned';
  let res: 'ok' | 'not_enough' = 'not_enough';
  SaveService.update((d) => {
    const paid = spend(d.economy, c, it.price, d.progress.stars);
    if (!paid) return;
    d.economy = grantSkin(paid, id);
    d.log.push({ t: new Date().toISOString(), ev: 'skin_buy', item: id, currency: c, amount: it.price });
    res = 'ok';
  });
  return res;
}

/** Надеть скин (свой): одежда — енот профиля, остальное — слот стиля. */
export function wearSkin(id: string): boolean {
  const it = skinById(id);
  if (!it || !hasSkin(id)) return false;
  if (it.avatar !== undefined) {
    if (!setAvatar(it.avatar)) return false;
  } else SaveService.update((d) => void (d.economy = equipSkin(d.economy, id)));
  SaveService.update((d) => void d.log.push({ t: new Date().toISOString(), ev: 'skin_equip', item: id }));
  return true;
}

/** Выдать скин в награду (календарь, стартовый набор); уже есть — ничего. Возвращает, выдан ли. */
export function giveSkin(id: string, source: string): boolean {
  if (hasSkin(id)) return false;
  SaveService.update((d) => {
    d.economy = grantSkin(d.economy, id);
    d.log.push({ t: new Date().toISOString(), ev: 'skin_grant', item: id, source });
  });
  return true;
}
