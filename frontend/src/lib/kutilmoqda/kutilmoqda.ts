/**
 * kutilmoqda.ts — «Sizdan kutilmoqda» (S1) toza mantiq: tur/amal nomlari va kartadan MAVJUD oqimga havola.
 * Yangi imzo/tasdiq mantiqi YO'Q: har tugma qaror chiqariladigan mavjud sahifaga yo'naltiradi (qaror o'sha yerda, qulf/step-up bilan).
 * Token kodi YO'Q: javob, ko'rish va imzolash bepul (egasi 2026-12-04), token amalni boshlagan tomondan yechiladi.
 */
export type KartaTuri = 'imzo' | 'tasdiq' | 'javob' | 'yuklash';
export type KartaAmali = 'ochish' | 'tasdiqlash' | 'rad' | 'izoh' | 'javob' | 'qabul' | 'yuklash';

export type Karta = {
  tur: KartaTuri; manba_jadval: string; manba_id: number; obyekt_id: number | null; sarlavha: string; kimdan: string | null;
  muddat: string | null; holat: 'yuborildi' | 'korildi'; amallar: KartaAmali[]; summa: number | null; yaratilgan: string;
  kechikkan: boolean; oqilmagan: boolean; bildirishnoma_idlar: number[];
};

/** Manba jadval -> mavjud oqim (karta tugmalari shu yerga olib boradi). */
export function kartaHavolasi(k: Pick<Karta, 'manba_jadval' | 'manba_id'>): string {
  const id = Number.isSafeInteger(k.manba_id) && k.manba_id > 0 ? k.manba_id : null;
  switch (k.manba_jadval) {
    case 't2_tomon_taqdim': return id ? `/admin/taqdimlar?id=${id}` : '/admin/taqdimlar';
    case 't2_hujjat_zanjir': return id ? `/admin/hujjat-aylanish?zanjir=${id}` : '/admin/hujjat-aylanish';
    case 't2_xat': return id ? `/admin/hujjat-aylanish?xat=${id}` : '/admin/hujjat-aylanish';
    case 't2_tomon_murojaat': return id ? `/admin/murojaatlar?id=${id}` : '/admin/murojaatlar';
    case 't2_topshiriq': return '/admin/topshiriqlar';
    case 't2_izoh': return '/admin/taqdimlar';
    default: return '/admin/bugun';
  }
}

/** Birlamchi (asosiy) tugma: birinchi «ochish»dan boshqa amal; bo'lmasa «ochish». */
export function asosiyAmal(amallar: readonly KartaAmali[]): KartaAmali {
  return amallar.find((a) => a !== 'ochish') ?? 'ochish';
}

/** Kartalarni tur bo'yicha sanash (filtr yorliqlari uchun). */
export function turSanoq(kartalar: readonly Karta[]): Record<KartaTuri, number> {
  const s: Record<KartaTuri, number> = { imzo: 0, tasdiq: 0, javob: 0, yuklash: 0 };
  for (const k of kartalar) if (k.tur in s) s[k.tur] += 1;
  return s;
}
