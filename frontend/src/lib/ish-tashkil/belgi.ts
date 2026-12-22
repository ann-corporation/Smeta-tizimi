/**
 * ish-tashkil/belgi.ts - raqam yonidagi belgilar: daraja, manba, tekshiruv; qator yonidagi qaror.
 * Faqat kodlar qaytadi (matnni UI t() orqali beradi). Pul arifmetikasi YO'Q.
 */
import type { HolatQator, QarorQator, TekshiruvDarajasi } from './tekshir';

export type RaqamBelgisi = { daraja: string; manba: string; tekshiruv: TekshiruvDarajasi; tekshirilmagan: boolean; versiya: number; hisoblangan: string };

/** Darajasiz yoki manbasiz raqam «noma'lum daraja/manba» deb belgilanadi, jimgina qoldirilmaydi. */
export function raqamBelgisi(h: HolatQator): RaqamBelgisi {
  return {
    daraja: h.daraja ?? 'daraja_nomalum', manba: h.manba || 'manba_nomalum', tekshiruv: h.tekshiruv,
    tekshirilmagan: h.tekshiruv === 'tekshirilmagan', versiya: h.versiya, hisoblangan: h.hisoblangan,
  };
}

/** Ikki sessiya bir xil raqamni olganini solishtirish: (kalit, versiya, qiymat matni) bir xil. */
export const birXilRaqam = (a: HolatQator, b: HolatQator): boolean => a.kalit === b.kalit && a.versiya === b.versiya && a.qiymat === b.qiymat;

/** Qator yonida ko'rsatiladigan amaldagi qaror(lar), eng yangisi birinchi. */
export function qatorQarori(qarorlar: readonly QarorQator[], qatorId: number): QarorQator[] {
  return qarorlar.filter((q) => q.qator_id === qatorId && q.amalda).sort((a, b) => b.id - a.id);
}
