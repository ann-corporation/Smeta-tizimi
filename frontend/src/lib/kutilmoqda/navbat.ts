/**
 * navbat.ts — «mendan nima kutilyapti» va «hozir kimda» gaplari (sof mantiq). Kim navbatda ekanini SERVER hisoblaydi; bu yerda faqat matn kaliti.
 */
import type { Karta, Navbat, ObyektIshi } from './kutilmoqda';

export type Gap = { matn: string; params?: Record<string, string | number> };

const ISH_GAPI: Record<ObyektIshi, string> = {
  usta_hajm: 'Usta bajargan ishini yubordi: {n} ta yozuv. Tasdiqlang yoki qaytaring',
  naryad: 'Usta naryadni bajardim dedi. Ishni ko‘rib, qabul qiling',
  material_tasdiq: 'Obyekt material so‘radi. Tasdiqlang yoki rad eting',
  material_xarid: 'Material tasdiqlangan. Endi sotib olish kerak',
  material_qabul: 'Material sotib olindi, yo‘lda. Kelganda qabul qiling',
};

/** Bitta karta xulosasi: nima qilish kerak. Navbat ma'lumoti bo'lmasa — null (karta eski ko'rinishda). */
export function kartaXulosasi(k: Pick<Karta, 'navbat'>): Gap | null {
  const n = k.navbat;
  if (!n) return null;
  if (n.ish) { const matn = ISH_GAPI[n.ish]; return matn ? (n.ish === 'usta_hajm' ? { matn, params: { n: n.soni ?? 1 } } : { matn }) : null; }
  if (n.amal === 'tolov') return { matn: 'Buyurtmachi pul o‘tkazganini xabar qildi. Pul kelgan bo‘lsa tasdiqlang' };
  if (n.amal === 'tuzat') return { matn: 'Hujjat tuzatishga qaytdi. Tuzatib, qayta yuboring' };
  if (n.amal === 'texnik') {
    if (n.nomidan_nom) return { matn: '{nom} nomidan tekshiring: ish va hajm to‘g‘rimi?', params: { nom: n.nomidan_nom } };
    return { matn: 'Texnik tekshiruv sizda: ish va hajm to‘g‘rimi?' };
  }
  if (n.amal === 'yakuniy') {
    if (n.texnik_qaror === 'qabul') return { matn: 'Texnik nazorat ma‘qulladi. Sizning qabulingiz qoldi' };
    if (n.texnik_qaror) return { matn: 'Texnik nazorat kamchilik topdi. Tuzatishga qaytaring' };
    return { matn: 'Qabul qilasizmi yoki tuzatishga qaytarasizmi?' };
  }
  if (n.qadam === 'tugadi') return null;
  return { matn: 'Kompaniyangiz javobi kutilmoqda. Qarorni rahbar yoki mas‘ul xodim chiqaradi' };
}

/** Hujjat hozir kimda (yuboruvchi va kuzatuvchi uchun). */
export function navbatGapi(n: Navbat): Gap {
  if (n.mening_navbatim) return kartaXulosasi({ navbat: n }) ?? { matn: 'Navbat sizda' };
  if (n.qadam === 'tugadi') return { matn: 'Hujjat bo‘yicha qaror chiqqan' };
  if (n.qadam === 'aloqa_yopiq') return { matn: 'Tomonlar aloqasi to‘xtatilgan — qaror chiqarib bo‘lmaydi' };
  const nom = n.kutilmoqda_nom ?? '—';
  if (n.qadam === 'texnik') return { matn: 'Hozir {nom} tekshiryapti (texnik nazorat)', params: { nom } };
  if (n.qadam === 'tuzatish') return { matn: '{nom} tuzatib, qayta yuborishi kutilmoqda', params: { nom } };
  return { matn: 'Hozir {nom} qarori kutilmoqda', params: { nom } };
}

/** Karta shu joyning o'zida ochiladimi (alohida sahifaga o'tmasdan qaror). */
export const joyidaOchiladi = (k: Pick<Karta, 'manba_jadval' | 'navbat'>): boolean => k.navbat?.amal != null && (k.manba_jadval === 't2_tomon_taqdim' || k.manba_jadval === 't2_tomon_tolov');

/** Yuborilganidan beri necha kun o'tgan (to'liq kunlar); sana noto'g'ri bo'lsa null. */
export function kunOtdi(vaqt: string | null | undefined, hozir: number = Date.now()): number | null {
  const x = vaqt ? Date.parse(vaqt) : NaN;
  return Number.isFinite(x) ? Math.max(0, Math.floor((hozir - x) / 86_400_000)) : null;
}
