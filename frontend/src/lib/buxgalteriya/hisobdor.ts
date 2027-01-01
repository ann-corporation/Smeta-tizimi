/** Xodimga hisobot sharti bilan berilgan naqd pul (20270304110500): javob shakli, qator turi va xato matnlari. Hisob-kitob serverda. */
import { t } from '../../i18n/til';
import { kassaYetmaydiMatni, pulSon } from './pul';

export type HisobdorXodim = { kadr_id: number; ism: string | null; qoldiq: number; lavozim?: string | null; faol?: boolean; berilgan?: number; qaytgan?: number; hisobot?: number; oxirgi_berilgan?: string | null; eng_eski?: string | null };
export type HisobdorOrder = { id: number; tur: 'kirim' | 'chiqim'; raqam: number; yil: number; sana: string; summa: number; asos: string | null; holat?: string };
export type HisobdorChek = { id: number; tur: ChekTur; chek_raqam: string; chek_sana: string; summa: number; dt_kod: string; izoh: string | null; obyekt: string | null; material: string | null; keyin_qarzga?: boolean; manba_bekor?: boolean | null };
export type HisobdorHisobot = { id: number; raqam: number; yil: number; sana: string; summa: number; izoh: string | null; holat: 'faol' | 'bekor'; cheklar: HisobdorChek[] };
export type HisobdorKirim = { id: number; sana: string; nomi: string | null; hajm: number | null; birlik: string | null; obyekt: string | null; postavshik: string | null; summa: number | null; qarzda: boolean };
export type HisobdorXarajat = { id: number; sana: string; kat: string; summa: number; hujjat: string | null; izoh: string | null; obyekt: string | null };
export type Hisobdor = {
  ok: true; tor: boolean; hisob: string; hisob_bor?: boolean; xodimlar: HisobdorXodim[]; jami?: number; jurnal?: number; xodimsiz?: HisobdorOrder[]; xodimsiz_jami?: number; boshqa_yozuv?: number;
  kadr_id?: number | null; orderlar?: HisobdorOrder[] | null; hisobotlar?: HisobdorHisobot[] | null; kirimlar?: HisobdorKirim[] | null; xarajatlar?: HisobdorXarajat[] | null;
};
export type ChekTur = 'yangi' | 'xarajat' | 'ombor' | 'hisob';
export type HisobdorShubha = { kod: string; qator?: number; qoldiq?: number; jami?: number; kirim?: number; chek?: number };
export type HisobdorJavob = { ok: boolean; code?: string; error?: string; xabar?: string; qator?: number; qolgan?: number; qoldiq?: number; shubha?: HisobdorShubha[]; raqam?: number; yil?: number; xodimda?: number; manfiy_qoldiq?: boolean };

const son = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** Shakli notanish javob ekranga chiqmaydi (null). */
export function hisobdorTekshir(x: unknown): Hisobdor | null {
  const d = x as Hisobdor | null;
  if (!d || d.ok !== true || typeof d.hisob !== 'string' || !Array.isArray(d.xodimlar) || !d.xodimlar.every((k) => son(k.kadr_id) && son(k.qoldiq))) return null;
  if (d.tor) return d;
  return son(d.jami) && son(d.jurnal) && son(d.boshqa_yozuv) && son(d.xodimsiz_jami) && Array.isArray(d.xodimsiz) ? d : null;
}

export const CHEK_TUR: Record<ChekTur, () => string> = {
  xarajat: () => t('Oldin yozilgan xarajat'), ombor: () => t('Ombor kirimi'), yangi: () => t('Obyektning yangi xarajati'), hisob: () => t('Ofis va boshqa xarajat'),
};
/** Mehnat, material va subpudrat bu yerda yo'q: ular oylik, ombor va shartnomadan keladi, aks holda ikki marta sanaladi. */
export const YANGI_KAT: Array<[string, () => string]> = [['МАШ', () => t('Mashina')], ['ОБ', () => t('Uskuna')], ['OTK', () => t('Boshqa')]];

/** Eng eski hisobotsiz pul necha kundan beri turibdi (bugun berilgan bo'lsa 0). */
export function kunOtdi(sana: string | null | undefined, bugun: string): number | null {
  if (!sana) return null;
  const k = Math.round((Date.parse(`${bugun}T00:00:00Z`) - Date.parse(`${sana}T00:00:00Z`)) / 86_400_000);
  return Number.isFinite(k) ? Math.max(0, k) : null;
}

export function shubhaMatni(s: HisobdorShubha): string {
  const q = s.qator ? `${t('{n}-chek', { n: s.qator })}: ` : '';
  const m: Record<string, () => string> = {
    TAKROR_CHEK: () => t('shu raqam, sana va summadagi chek oldin yozilgan'),
    OXSHASH_XARAJAT: () => t('shu obyektda yaqin sanada xuddi shu summali xarajat bor. Bitta xarajat bo‘lsa, «Oldin yozilgan xarajat»ni tanlang'),
    SUMMA_FARQ: () => t('ombordagi kirim {a}, cheklar {b}', { a: pulSon(s.kirim ?? 0), b: pulSon(s.chek ?? 0) }),
    NARXSIZ_KIRIM: () => t('ombor kirimining narxi yozilmagan, summani solishtirib bo‘lmadi'),
    QARZ_YOPILGAN: () => t('bu yetkazib beruvchining qarzi boshqa to‘lov bilan yopilgan ko‘rinadi'),
    QOLDIQDAN_KOP: () => t('cheklar {a}, xodimda esa {b} bor. Farqi kompaniyaning xodimga qarzi bo‘lib turadi', { a: pulSon(s.jami ?? 0), b: pulSon(s.qoldiq ?? 0) }),
  };
  return q + (m[s.kod]?.() ?? s.kod);
}

export function hisobdorXato(r: HisobdorJavob): string {
  const kassa = kassaYetmaydiMatni(r as never);
  if (kassa) return kassa;
  const q = r.qator ? `${t('{n}-chek', { n: r.qator })}: ` : '';
  const m: Record<string, () => string> = {
    FUNKSIYA_YOQ: () => t('Xodimdagi naqd pul hisobi serverda hali yoqilmagan.'),
    PERMISSION_DENIED: () => t('Bu amal uchun buxgalteriya ruxsati kerak.'),
    KADR_YOQ: () => t('Xodimni tanlang.'),
    KASSA_MAYDON: () => t('Sana va summani kiriting (summa tiyingacha).'),
    ORDER_YOQ: () => t('Order topilmadi yoki bekor qilingan.'),
    ORDER_HISOBDOR_EMAS: () => t('Bu order xodimga berilgan pul emas.'),
    HISOBOT_MAYDON: () => t('Hisobot sanasi va kamida bitta chek kerak.'),
    HISOBOT_YOQ: () => t('Hisobot topilmadi.'),
    ALLAQACHON_BEKOR: () => t('Bu hisobot allaqachon bekor qilingan.'),
    DAVR_YOPIQ: () => t('Bu sana yopilgan oyda. Davrni qayta oching yoki sanani o‘zgartiring.'),
    CHEK_RAQAM: () => t('chek raqamini yozing'),
    CHEK_SANA: () => t('chek sanasi noto‘g‘ri yoki hisobot sanasidan keyin'),
    CHEK_SUMMA: () => t('summa noto‘g‘ri (tiyingacha yoziladi)'),
    CHEK_TUR: () => t('xarajat turini tanlang'),
    KAT_INVALID: () => t('xarajat turini tanlang'),
    OBYEKT_YOQ: () => t('obyektni tanlang'),
    IZOH_KERAK: () => t('nimaga sarflanganini yozing'),
    XARAJAT_YOQ: () => t('tanlangan xarajat topilmadi yoki bekor qilingan'),
    KIRIM_YOQ: () => t('tanlangan ombor kirimi topilmadi yoki bekor qilingan'),
    KIRIM_JURNALDA_YOQ: () => t('bu kirim hali jurnalga tushmagan: avval «Hujjatlardan yangilash»ni bosing'),
    HUJJATDAN_KOP: () => t('summa hujjatning yopilmagan qismidan ko‘p (qolgani {q})', { q: pulSon(r.qolgan ?? 0) }),
    MEHNAT_OYLIKDA: () => t('ish haqi bu yerdan yozilmaydi: u oylikdan keladi'),
    MATERIAL_OMBORDA: () => t('material ombor kirimi orqali yoziladi'),
    SUB_SHARTNOMADA: () => t('subpudrat puli shartnoma bo‘yicha to‘lanadi'),
    HISOB_NOTOGRI: () => t('xarajat hisobini tanlang (25xx yoki 94xx)'),
    QOIDA_OCHIRILGAN: () => t('bu xarajat turining hisobi hali belgilanmagan: «Qoidalar» bo‘limida belgilang'),
  };
  const f = r.code ? m[r.code] : undefined;
  return f ? q + f() : r.xabar || r.error || r.code || t('Saqlab bo‘lmadi.');
}
