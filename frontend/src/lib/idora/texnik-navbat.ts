/**
 * texnik-navbat.ts — bosh muhandisning texnik qarorlar navbati (server: t2_texnik_qaror_navbat_v1). Sof mantiq: tur nomi, «nima qilish kerak» gapi, havola.
 * Navbat, sanoq, kechikish va «meniki» ni SERVER hisoblaydi; bu yerda qayta hisob yo'q. Har havola qaror chiqariladigan MAVJUD sahifaga olib boradi.
 */
import { kartaHavolasi } from '../kutilmoqda/kutilmoqda';
import type { Gap } from '../kutilmoqda/navbat';

export type QarorTuri = 'f2' | 'hujjat' | 'aosr' | 'chizma' | 'savol' | 'predpisaniya' | 'zamena';
export type QarorKartasi = {
  tur: QarorTuri; manba_jadval: string; manba_id: number; obyekt_id: number | null; obyekt_nom: string | null; sarlavha: string; kimdan: string | null;
  muddat: string | null; kun: number; kechikkan: boolean; meniki: boolean; holat: string; kim: string | null; soni: number;
  meta: { akt_id?: number; oy?: string | null; varaq?: string; nomidan?: string; mendan?: boolean; muhimlik?: string; resurs?: string; hujjat_id?: number; izoh?: string; ozgarish_tur?: string; qator_soni?: number };
  bildirishnoma_idlar: number[];
};
export type TurSanogi = { tur: QarorTuri; soni: number; kechikkan: number; kuzatuv: number };
export type TexnikNavbat = { jami: number; kechikkan: number; kuzatuv: number; boshqa: number; toliq: boolean; tanlangan: number; turlar: TurSanogi[]; qatorlar: QarorKartasi[] };

/** Filtr tartibi: eng ko'p kutiladigani oldin. */
export const TUR_TARTIBI: readonly QarorTuri[] = ['f2', 'aosr', 'hujjat', 'chizma', 'savol', 'predpisaniya', 'zamena'];
export const TUR_NOMI: Readonly<Record<QarorTuri, string>> = {
  f2: 'F-2', aosr: 'AOSR', hujjat: 'Hujjat', chizma: 'Chizma', savol: 'Savol va izoh', predpisaniya: 'Predpisaniya', zamena: 'Smeta o‘zgarishi',
};

/** Server javobi butunligi: buzuq javobda oq ekran emas, xato. */
export function navbatmi(x: unknown): x is TexnikNavbat {
  const d = x as Partial<TexnikNavbat> | null;
  return !!d && typeof d === 'object' && typeof d.jami === 'number' && typeof d.kechikkan === 'number' && Array.isArray(d.turlar) && Array.isArray(d.qatorlar)
    && d.qatorlar.every((q) => !!q && typeof q.manba_jadval === 'string' && typeof q.sarlavha === 'string' && !!q.meta);
}

const GAP: Readonly<Record<string, string>> = {
  f2_yakunlash: 'F-2 qoralamasi tayyor. Hajmini tekshirib, tasdiqlang',
  f2_tekshirish: 'PTO yubordi. Hajm va aktlarni tekshiring',
  f2_tasdiqlash: 'Tekshiruvdan o‘tgan. Tasdiq qoldi',
  f2_yuborilmagan: 'PTO hali tekshiruvga yubormagan',
  f2_qaytgan: 'Qaytarilgan: PTO tuzatib, qayta yuboradi',
  zanjir: 'Imzo navbati sizda. Ko‘rib, tasdiqlang yoki qaytaring',
  texnik: 'Texnik tekshiruv sizda: ish va hajm to‘g‘rimi?',
  tuzatish: 'Hujjat tuzatishga qaytdi. Tuzatib, qayta yuboring',
  qabul: 'Qabul qilasizmi yoki tuzatishga qaytarasizmi?',
  chizma_korish: 'Yangi chizma keldi. Qabul qiling yoki tuzatish so‘rang',
  chizma_taklif: 'Loyihachi smetaga {n} ta o‘zgarish taklif qildi',
  javob: 'Sizdan javob kutilmoqda',
  tekshir_yop: 'Bajarildi deyishdi. Tekshirib, yoping yoki qayta oching',
  qoralama_yubor: 'Qoralama tayyor. Tasdiqlasangiz ijrochiga ketadi',
  savol: 'Savolga javob bering',
  ichki_nazorat: 'Hujjat tashqariga ketishidan oldin ichki nazorat sizda',
  aosr_qoralama: '{n} ta qoralama akt bor. Tekshirib, tasdiqlang',
  ozgarish_tasdiq: 'Smeta o‘zgarishi tasdiq kutmoqda',
  zamena_asos: '{n} ta almashtirish asosi hali tasdiqlangan deb belgilanmagan',
};
const KIM: Readonly<Record<string, string>> = { rahbar: 'Qarorni rahbar chiqaradi', pto: 'Navbat PTO da', tasdiqlovchi: 'Buni boshqa tasdiqlovchi hal qiladi' };

/** Kartada nima qilish kerakligi; birovning navbati bo'lsa kim hal qilishi `kimGapi` da. */
export function qarorGapi(k: Pick<QarorKartasi, 'holat' | 'soni' | 'meniki'>): Gap | null {
  if (!k.meniki && (k.holat === 'qabul' || k.holat === 'texnik' || k.holat === 'zanjir')) return { matn: 'Kompaniyangiz javobi kutilmoqda' };
  const matn = GAP[k.holat];
  return matn ? (matn.includes('{n}') ? { matn, params: { n: k.soni } } : { matn }) : null;
}
export const kimGapi = (k: Pick<QarorKartasi, 'meniki' | 'kim'>): string | null => (k.meniki ? null : KIM[k.kim ?? 'rahbar'] ?? KIM.rahbar);

/** Qaror chiqariladigan mavjud sahifa. */
export function qarorHavolasi(k: Pick<QarorKartasi, 'manba_jadval' | 'manba_id' | 'obyekt_id' | 'holat' | 'meta'>): string {
  const ob = k.obyekt_id ?? '';
  const varaq = k.meta.varaq ? encodeURIComponent(k.meta.varaq) : '';
  switch (k.manba_jadval) {
    case 't2_akt': return `/admin/f2-tarix?obyekt=${ob}&akt=${k.manba_id}`;
    case 't2_nazorat_ichki_sorov': return k.meta.resurs === 'f2' ? `/admin/f2-tarix?obyekt=${ob}&akt=${k.meta.hujjat_id ?? ''}` : k.meta.resurs === 'aosr' ? `/admin/aosr?obyekt=${ob}` : '/admin/hujjat-aylanish';
    case 't2_aosr': return `/admin/aosr?obyekt=${ob}`;
    case 't2_chizma_taklif': return `/admin/chizmalar?taklif=1&varaq=${varaq}`;
    case 't2_tomon_taqdim': return k.meta.varaq ? `/admin/chizmalar?varaq=${varaq}` : kartaHavolasi({ ...k, navbat: k.holat === 'tuzatish' ? { amal: 'tuzat' } : null });
    case 't2_tomon_murojaat': return k.meta.mendan ? `/admin/murojaatlar?yonalish=mendan&id=${k.manba_id}` : kartaHavolasi(k);
    /* Bekor qilingan ish paneli shu yerda ochiladi; boshqa o'zgarish turi uchun smeta sahifasi. */
    case 't2_smeta_ozgarish': return `/admin/holat?obyekt=${ob}${k.meta.ozgarish_tur === 'olib_tashlash' ? '&panel=istisno' : ''}`;
    case 't2_ozgarish_reestr': return `/admin/holat?obyekt=${ob}&panel=versiya`;
    default: return kartaHavolasi(k);
  }
}
