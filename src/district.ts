// Новый район мастерской (часть Г3 обновления 1.1.0): открылся ли район, где игрок ещё не был, и что он уже видел.
// «Был» — заходил в мастерскую этого района (подсказка seen_<район>; до 1.1.0 — знакомство ws_<район>).

import { openDistricts } from './core/workshop';
import type { DistrictId } from './core/workshopData';
import { SaveService } from './save/SaveService';
import { markTip, tipSeen } from './tutorial';

type NewDistrict = Exclude<DistrictId, 'garage'>;

export const districtVisited = (d: DistrictId) => d === 'garage' || tipSeen(`seen_${d}`) || tipSeen(`ws_${d}`);

/** Открытый район, где игрок ещё не был (первый по порядку), или null. */
export function newDistrict(): NewDistrict | null {
  const d = openDistricts(SaveService.load().progress).find((x) => !districtVisited(x));
  return (d as NewDistrict | undefined) ?? null;
}

/** Район, об открытии которого окна ещё не было (покажется один раз — takeNewDistrict отмечает). */
export function takeNewDistrict(): NewDistrict | null {
  const d = newDistrict();
  if (!d || tipSeen(`open_${d}`)) return null;
  markTip(`open_${d}`);
  return d;
}

/** Игрок зашёл в мастерскую района. */
export function visitDistrict(d: DistrictId) {
  if (d !== 'garage') markTip(`seen_${d}`);
}
