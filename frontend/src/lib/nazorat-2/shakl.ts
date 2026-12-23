/** Server javobi shakli (chegara tekshiruvi): sahifa (api/) va yordamchi (lib/jarvis/nazorat) bitta qoidadan o‘qiydi. Ro‘yxat massiv bo‘lmasa - javob yaroqsiz. */
import type { GrafikXom, KechikishXom, MaterialXom, OyXom } from './turlar';

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

export const kechikishShaklmi = (x: unknown): x is KechikishXom =>
  obyektmi(x) && x.ok === true && obyektmi(x.jami) && obyektmi(x.normalar) && Array.isArray(x.kimlar) && x.kimlar.every((k) => obyektmi(k) && Array.isArray(k.ishlar));

export function materialShaklmi(x: unknown): x is MaterialXom {
  if (!obyektmi(x) || x.ok !== true || !obyektmi(x.qamrov)) return false;
  const royxat = x.royxat;
  return obyektmi(royxat) && ['ortiq_olingan', 'ortiq_sarf', 'kam_sarf', 'faktsiz'].every((k) => { const r = royxat[k]; return obyektmi(r) && Array.isArray(r.top); });
}

export const grafikShaklmi = (x: unknown): x is GrafikXom =>
  obyektmi(x) && x.ok === true && typeof x.bugun === 'string' && Array.isArray(x.obyektlar) && typeof x.qolgan_soni === 'number';

export const oyShaklmi = (x: unknown): x is OyXom =>
  obyektmi(x) && x.ok === true && obyektmi(x.material) && Array.isArray(x.material.top) && obyektmi(x.ish_haqi) && obyektmi(x.mashina) && obyektmi(x.yetkazuvchi_qarz);
