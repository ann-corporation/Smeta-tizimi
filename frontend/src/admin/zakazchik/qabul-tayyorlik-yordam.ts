/**
 * qabul-tayyorlik-yordam.ts — «Qabul tayyorligi» (ekspluatatsiyaga qabul) uchun sof yordamchilar. Yangi hisob/endpoint YO'Q:
 * faqat mavjud taqdim / murojaat / lab natija ma'lumotlarini sanaydi. Noma'lum (null) = «—», hech qachon 0 emas.
 */
import type { MurojaatQisqa, TaqdimQisqa } from '../../api/t2-tomon';

export type Belgi = 'tayyor' | 'ogoh' | 'yoq';
export type TaqdimYigindi = { jami: number; qabul: number; kutmoqda: number; rad: number; belgi: Belgi };

const KUTMOQDA = ['yuborilgan', 'ko_rilmoqda', 'tuzatish'];

/** resurs ('aosr' | 'f2') bo'yicha: qabul / hali qabul qilinmagan / rad. ✓ — kamida 1 ta va hammasi qabul; — hech narsa yo'q. */
export function taqdimYigindisi(taqdimlar: TaqdimQisqa[], resurs: string): TaqdimYigindi {
  const r = taqdimlar.filter((x) => x.resurs === resurs && x.holat !== 'qaytarilgan');
  const qabul = r.filter((x) => x.holat === 'qabul').length;
  const kutmoqda = r.filter((x) => KUTMOQDA.includes(x.holat)).length;
  const rad = r.filter((x) => x.holat === 'rad').length;
  return { jami: r.length, qabul, kutmoqda, rad, belgi: r.length === 0 ? 'yoq' : qabul === r.length ? 'tayyor' : 'ogoh' };
}

/** Ochiq murojaat: yopilmagan (ochiq, bajarildi — buyurtmachi hali tasdiqlamagan). Yopildi / bekor — yopiq. */
export const murojaatOchiqmi = (m: Pick<MurojaatQisqa, 'holat'>) => m.holat === 'ochiq' || m.holat === 'bajarildi';

/** Shu obyekt bo'yicha ochiq murojaatlar soni (obyekt_nom bo'yicha — MurojaatQisqa da obyekt_id yo'q). Obyekt nomi noma'lum bo'lsa null. */
export function ochiqMurojaatSoni(royxat: MurojaatQisqa[], obyektNom: string | null | undefined): number | null {
  if (!obyektNom) return null;
  return royxat.filter((m) => m.obyekt_nom === obyektNom && murojaatOchiqmi(m)).length;
}

/** Lab natijalari: jami va mos emas soni; ro'yxat bo'sh bo'lsa belgi 'yoq'. */
export function labYigindisi(royxat: Array<{ natija: string }>): { jami: number; mosEmas: number; belgi: Belgi } {
  const mosEmas = royxat.filter((x) => x.natija === 'mos_emas').length;
  return { jami: royxat.length, mosEmas, belgi: royxat.length === 0 ? 'yoq' : mosEmas === 0 ? 'tayyor' : 'ogoh' };
}
