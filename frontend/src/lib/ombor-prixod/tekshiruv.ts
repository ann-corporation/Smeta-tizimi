/**
 * Ombor kirim/chiqimini SAQLASHDAN OLDIN tekshirish (sof mantiq): kelajak sana, birlik farqi, qoldiq yetmasligi,
 * takror hujjat raqami, narx sakrashi, ortiqcha miqdor. Chegara (foiz) FAQAT kompaniya kiritgan qiymat — bo'sh bo'lsa
 * ogohlantirish yo'q (tizim son o'ylab topmaydi). Noma'lum qiymat — tekshirilmaydi (0 deb olinmaydi).
 */
import { ayir, kopBol2 } from '../hisob-yadro';
import { birlikLugat } from '../ombor-moslash/lugat';

export type Chegara = { narxFoiz: number | null; miqdorFoiz: number | null };
export const BOSH_CHEGARA: Chegara = { narxFoiz: null, miqdorFoiz: null };

const toza = (s: string | null | undefined) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const musbat = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

export const kelajakSana = (sana: string, bugun: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(sana) && sana > bugun;

/** Sozlamadagi jsonb → chegara. Buzuq yoki bo'sh qiymat — null. */
export function chegaraOqi(q: unknown): Chegara {
  const x = q && typeof q === 'object' && !Array.isArray(q) ? q as Record<string, unknown> : {};
  return { narxFoiz: musbat(x.narx_foiz), miqdorFoiz: musbat(x.miqdor_foiz) };
}

export type QoldiqQatori = { nomi: string; birligi: string; qoldiq: number };

/** Shu nomdagi material omborda FAQAT boshqa birlikda bo'lsa — o'sha birliklar. Aks holda bo'sh. */
export function boshqaBirliklar(qatorlar: readonly QoldiqQatori[], nomi: string, birligi: string): string[] {
  const n = toza(nomi); const b = birlikLugat(birligi);
  if (!n || !toza(birligi)) return [];
  const shu = qatorlar.filter((q) => toza(q.nomi) === n);
  if (!shu.length || shu.some((q) => birlikLugat(q.birligi) === b)) return [];
  return [...new Set(shu.map((q) => q.birligi))];
}

/** Chiqimda ombordagi qoldiq yetmaydi: mavjud miqdor qaytadi. Material ro'yxatda topilmasa — null (server o'zi tekshiradi). */
export function yetmaganQoldiq(qatorlar: readonly QoldiqQatori[], nomi: string, birligi: string, miqdor: number): number | null {
  const n = toza(nomi); const b = birlikLugat(birligi);
  const shu = qatorlar.filter((q) => toza(q.nomi) === n && birlikLugat(q.birligi) === b);
  if (shu.length !== 1 || !(miqdor > 0)) return null;
  return miqdor > shu[0].qoldiq ? shu[0].qoldiq : null;
}

export type HujjatQatoriSf = {
  id: number; sana: string | null; nomi: string | null; postavshik: string | null; holat: string | null; manba: string | null; operatsiya: string | null;
  c11_sf_tasdiq: string | null; c11_storno_of_id: number | null; c11_juft_id: number | null;
  birligi?: string | null; obyomi?: number | null; narx?: number | null; izoh?: string | null;
};
export type TakrorHujjat = { id: number; sana: string | null; nomi: string | null; yetkazuvchi: string | null; birligi: string | null; obyomi: number | null; narx: number | null };

/** `c11_sf_tasdiq` dagi raqam («№» yoki «№ / sana») tekshirilayotgan raqamga tengmi. */
const sfRaqam = (s: string | null) => toza((s ?? '').split(' / ')[0]);
/** Ba'zi yo'llar (xarid bo'yicha qabul) raqamni faqat izohga yozadi: «Накладная № X». */
const izohRaqam = (s: string | null | undefined) => toza(/(?:Накладная|Hujjat)\s*№\s*([^;\s]+)/i.exec(s ?? '')?.[1]);

/** Shu raqamli (va yetkazuvchi ma'lum bo'lsa — shu yetkazuvchidan) faol kirim bormi. Bekor qilingan (teskari yozuvli) qator hisoblanmaydi. */
export function takrorHujjat(qatorlar: readonly HujjatQatoriSf[], raqam: string, yetkazuvchi: string): TakrorHujjat | null {
  const r = toza(raqam); const y = toza(yetkazuvchi);
  if (!r) return null;
  const bekor = new Set<number>();
  for (const q of qatorlar) {
    if (q.c11_storno_of_id != null) bekor.add(q.c11_storno_of_id);
    if (q.manba === 'ombor_tuzat_storno_v1' && q.c11_juft_id != null) bekor.add(q.c11_juft_id);
  }
  const t = qatorlar.find((q) => q.operatsiya === 'prixod' && (q.holat == null || q.holat === 'faol') && q.c11_storno_of_id == null
    && !(q.manba ?? '').includes('storno') && !bekor.has(q.id) && (sfRaqam(q.c11_sf_tasdiq) === r || izohRaqam(q.izoh) === r)
    && (!y || !toza(q.postavshik) || toza(q.postavshik) === y));
  return t ? { id: t.id, sana: t.sana, nomi: t.nomi, yetkazuvchi: t.postavshik, birligi: t.birligi ?? null, obyomi: t.obyomi ?? null, narx: t.narx ?? null } : null;
}

/** Narx (QQS siz) oxirgisidan chegaradan ko'proq qimmat bo'lsa — necha foiz. */
export function narxSakrashi(yangi: number | null, oxirgi: number | null, chegaraFoiz: number | null): number | null {
  if (chegaraFoiz == null || yangi == null || oxirgi == null || !(yangi > 0) || !(oxirgi > 0)) return null;
  const foiz = kopBol2(ayir(yangi, oxirgi), 100, oxirgi);
  return foiz > chegaraFoiz ? foiz : null;
}

/** Kelgani kutilgandan chegaradan ko'proq bo'lsa — necha foiz ortiq. */
export function ortiqMiqdor(keldi: number | null, kutilgan: number | null, chegaraFoiz: number | null): number | null {
  return narxSakrashi(keldi, kutilgan, chegaraFoiz);
}
