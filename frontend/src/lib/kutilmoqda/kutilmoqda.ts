/**
 * kutilmoqda.ts — «Sizdan kutilmoqda» (S1) toza mantiq: tur/amal nomlari va kartadan MAVJUD oqimga havola.
 * Yangi imzo/tasdiq mantiqi YO'Q: har tugma qaror chiqariladigan mavjud sahifaga yo'naltiradi (qaror o'sha yerda, qulf/step-up bilan).
 * Token kodi YO'Q: javob, ko'rish va imzolash bepul (egasi 2026-12-04), token amalni boshlagan tomondan yechiladi.
 */
export type KartaTuri = 'imzo' | 'tasdiq' | 'javob' | 'yuklash';
export type KartaAmali = 'ochish' | 'tasdiqlash' | 'rad' | 'izoh' | 'javob' | 'qabul' | 'yuklash';

/** Hujjat hozir kimda va men nima qila olaman (server: _t2_tomon_navbat_v1). Eski serverda yo'q. */
export type Navbat = {
  tomon?: 'yuboruvchi' | 'qabul' | 'vakil'; qadam?: 'texnik' | 'yakuniy' | 'tuzatish' | 'tugadi' | 'aloqa_yopiq' | 'tolov';
  amal?: 'texnik' | 'yakuniy' | 'tuzat' | 'tolov' | null; mening_navbatim?: boolean;
  kutilmoqda_kompaniya_id?: number | null; kutilmoqda_nom?: string | null; nomidan_nom?: string | null;
  ish?: ObyektIshi; soni?: number;
  texnik_qaror?: 'qabul' | 'tuzatish' | 'rad' | null; texnik_izoh?: string | null; resurs?: string; sana?: string | null; qamrov_id?: number;
};

/** Obyektdagi kundalik ish (server 20270220130000): qaror mavjud sahifada chiqariladi. */
export type ObyektIshi = 'usta_hajm' | 'naryad' | 'material_tasdiq' | 'material_xarid' | 'material_qabul';

export type Karta = {
  tur: KartaTuri; manba_jadval: string; manba_id: number; obyekt_id: number | null; sarlavha: string; kimdan: string | null;
  muddat: string | null; holat: 'yuborildi' | 'korildi'; amallar: KartaAmali[]; summa: number | null; yaratilgan: string;
  kechikkan: boolean; oqilmagan: boolean; bildirishnoma_idlar: number[];
  obyekt_nom?: string | null; navbat?: Navbat | null;
};

/** Manba jadval -> mavjud oqim (karta tugmalari shu yerga olib boradi). */
export function kartaHavolasi(k: Pick<Karta, 'manba_jadval' | 'manba_id'> & { navbat?: Navbat | null; obyekt_id?: number | null }): string {
  const id = Number.isSafeInteger(k.manba_id) && k.manba_id > 0 ? k.manba_id : null;
  switch (k.manba_jadval) {
    case 't2_tomon_taqdim': return id ? `/admin/taqdimlar?${k.navbat?.amal === 'tuzat' ? 'yonalish=yuborilgan&' : ''}id=${id}` : '/admin/taqdimlar';
    case 't2_tomon_tolov': return '/admin/taqdimlar';
    case 't2_hujjat_zanjir': return id ? `/admin/hujjat-aylanish?zanjir=${id}` : '/admin/hujjat-aylanish';
    case 't2_xat': return id ? `/admin/hujjat-aylanish?xat=${id}` : '/admin/hujjat-aylanish';
    case 't2_tomon_murojaat': return id ? `/admin/murojaatlar?id=${id}` : '/admin/murojaatlar';
    /* manba_id = obyekt: bitta obyektning hamma yuborilgan hajmlari bitta ro'yxatda. */
    case 't2_usta_fakt_qoralama': return id ? `/admin/fakt?obyekt=${id}` : '/admin/fakt';
    case 't2_naryad': return id ? `/admin/naryad?id=${id}` : '/admin/naryad';
    case 't2_erp_taminot': case 't2_zayavka_xarid': return '/admin/xarid';
    case 't2_topshiriq': return '/admin/topshiriqlar';
    /* Tasdiq kutayotgan F-2 (manba_id = akt). */
    case 't2_akt': return `/admin/f2-tarix?obyekt=${k.obyekt_id ?? ''}`;
    case 't2_izoh': return '/admin/taqdimlar';
    /* Subpudrat akti foizini tuzatish: javob kelishuvning «Hisob-kitob» qismida beriladi. */
    case 't2_sub_akt_tuzatish': return k.navbat?.qamrov_id ? `/admin/subpudrat?bolim=kelishuv&id=${k.navbat.qamrov_id}` : '/admin/subpudrat';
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
