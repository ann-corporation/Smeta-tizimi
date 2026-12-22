/**
 * ish-tashkil/tekshir.ts - WP-23 server javoblarini API chegarasida tekshirish (qoida 16).
 * Kutilgan ro'yxat massiv bo'lmasa oddiy xato tashlanadi; `data?.qatorlar.find(...)` kabi tekshirilmagan murojaat yo'q.
 * Qiymatlar (summa) MATN bo'lib keladi va matn bo'lib qoladi: bu yerda pul arifmetikasi yo'q.
 */
export type Daraja = 'ustamasiz' | 'ustamali' | 'qqs_bilan';
export type TekshiruvDarajasi = 'tekshirilmagan' | 'mustaqil_tekshirilgan' | 'egasi_tasdiqlagan';

export type HolatQator = {
  kalit: string; versiya: number; qiymat: string | null; daraja: Daraja | null; manba: string;
  hisoblangan: string; topilma_id: number | null; tekshiruv: TekshiruvDarajasi;
};
export type QarorQator = {
  id: number; obyekt_id: number; qator_id: number | null; mavzu: string; qaror: string; kim: string; qaror_sanasi: string;
  asos: string; almashtirdi_id: number | null; amalda: boolean; yaratildi: string;
};
export type TopilmaHolat = 'topildi' | 'tekshirildi' | 'tasdiqlandi' | 'rad';
export type TopilmaQator = {
  id: number; obyekt_id: number; qator_id: number | null; mavzu: string; matn: string | null; qiymat: string | null;
  daraja: Daraja | null; manba: string; topdi_kim: string; holat: TopilmaHolat; tekshirilmagan: boolean; versiya: number;
};
export type SavolQator = {
  id: number; sarlavha: string; matn: string | null; holat: string; muddat: string | null; obyekt_id: number | null;
  ijrochi_foydalanuvchi_id: number | null; kutayotgan_foydalanuvchi_id: number | null; natija_fayl: string | null; savol: boolean; versiya: number;
};
export type IshJoyiBoshqa = { actor_id: number; sessiya: string; nom: string | null; boshlandi: string; yangilandi: string };
export type BelgilaJavob = { boshqalar: IshJoyiBoshqa[]; ogohlantirish: boolean };

const obj = (j: unknown, nom: string): Record<string, unknown> => {
  if (typeof j !== 'object' || j === null || Array.isArray(j)) throw new Error(`${nom}: javob obyekt emas`);
  const o = j as Record<string, unknown>;
  if (o.ok !== true) throw new Error(`${nom}: ${typeof o.code === 'string' ? o.code : typeof o.error === 'string' ? o.error : 'server xatosi'}`);
  return o;
};
function royxat<T>(j: unknown, nom: string, kalit: string): T[] {
  const v = obj(j, nom)[kalit];
  if (!Array.isArray(v)) throw new Error(`${nom}: "${kalit}" massiv emas`);
  return v as T[];
}

export const holatJavobi = (j: unknown): HolatQator[] => royxat<HolatQator>(j, 'holat', 'qatorlar');
export const qarorJavobi = (j: unknown): QarorQator[] => royxat<QarorQator>(j, 'qaror', 'qatorlar');
export const topilmaJavobi = (j: unknown): TopilmaQator[] => royxat<TopilmaQator>(j, 'topilma', 'qatorlar');
export const savolJavobi = (j: unknown): SavolQator[] => royxat<SavolQator>(j, 'savol', 'qatorlar');
export function belgilaJavobi(j: unknown): BelgilaJavob {
  const boshqalar = royxat<IshJoyiBoshqa>(j, 'ish_joyi', 'boshqalar');
  return { boshqalar, ogohlantirish: boshqalar.length > 0 };
}
