/**
 * kafolat.ts - oddiy pudrat / subpudrat shartnomasi bo'yicha yakuniy qabuldan keyingi nuqsonlar: SOF mantiq (tarmoq, DB va pul yo'q).
 * Jadval o'sha t2_bitim_nuqson (20270305100000), yagona ro'yxatga `royxat.ts` dagi `kafolatDan` bilan kiradi. Noma'lum = null (0 emas).
 */
import type { NuqsonHolat } from '../bitim/uk-topshirish';

export type Yonalish = 'debitor' | 'kreditor';
export type KafolatNuqson = {
  id: number; shartnoma_id: number; shartnoma_raqam: string | null; yonalish: Yonalish; obyekt_id: number | null; obyekt_nom: string | null;
  sarlavha: string; tavsif: string | null; joy: string | null; aniqlangan_sana: string; muddat: string; masul_nom: string | null; bildirgan_nom: string;
  asos_ref: string | null; yopish_ref: string | null; izoh: string | null; holat: NuqsonHolat; versiya: number; kechikkan: boolean;
  /** Kafolat tugagandan keyin topilgan. null - kafolat muddati noma'lum. */ kafolatdan_keyin: boolean | null;
};
export type KafolatSonlar = { ochiq: number; kechikkan: number; tekshiruvda: number; kafolatdan_keyin: number; jami: number; /** null - bu yo'nalishda bilib bo'lmaydi. */ eslatma: number | null; eslatmaBogsiz: number | null };
export type KafolatObyekt = { id: number; nom: string; qabul: string | null; tugash: string | null };
export type KafolatHolati = {
  shartnomaId: number; yonalish: Yonalish; qabul: string | null; kafolatOy: number | null; tugash: string | null; bugun: string;
  obyektlar: KafolatObyekt[]; yopiqObyektSoni: number; yozaOladi: boolean; sonlar: KafolatSonlar; nuqsonlar: KafolatNuqson[];
};

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const son = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const matn = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const sana = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const HOLATLAR: readonly NuqsonHolat[] = ['ochiq', 'jarayonda', 'bartaraf', 'tasdiqlandi', 'bekor'];

/** Shakli buzuq qator - null: ro'yxat jimgina qisqarmaydi, chaqiruvchi butun javobni «noto'g'ri» deydi. */
export function nuqsonTekshir(x: unknown): KafolatNuqson | null {
  const q = obj(x); const id = son(q?.id); const shartnoma = son(q?.shartnoma_id); const versiya = son(q?.versiya);
  const holat = HOLATLAR.find((h) => h === q?.holat); const topilgan = sana(q?.aniqlangan_sana); const muddat = sana(q?.muddat); const sarlavha = matn(q?.sarlavha);
  if (!q || id == null || shartnoma == null || versiya == null || !holat || !topilgan || !muddat || !sarlavha || (q.yonalish !== 'debitor' && q.yonalish !== 'kreditor')) return null;
  return {
    id, shartnoma_id: shartnoma, shartnoma_raqam: matn(q.shartnoma_raqam), yonalish: q.yonalish, obyekt_id: son(q.obyekt_id), obyekt_nom: matn(q.obyekt_nom),
    sarlavha, tavsif: matn(q.tavsif), joy: matn(q.joy), aniqlangan_sana: topilgan, muddat, masul_nom: matn(q.masul_nom), bildirgan_nom: matn(q.bildirgan_nom) ?? '',
    asos_ref: matn(q.asos_ref), yopish_ref: matn(q.yopish_ref), izoh: matn(q.izoh), holat, versiya, kechikkan: q.kechikkan === true,
    kafolatdan_keyin: typeof q.kafolatdan_keyin === 'boolean' ? q.kafolatdan_keyin : null,
  };
}
export function nuqsonlarTekshir(x: unknown): KafolatNuqson[] | null {
  if (!Array.isArray(x)) return null;
  const r = x.map(nuqsonTekshir);
  return r.every((n): n is KafolatNuqson => n != null) ? r : null;
}
export function kafolatTekshir(x: unknown): KafolatHolati | null {
  const q = obj(x); const s = obj(q?.sonlar); const id = son(q?.shartnoma_id); const bugun = sana(q?.bugun); const nuqsonlar = nuqsonlarTekshir(q?.nuqsonlar);
  const soni = (['ochiq', 'kechikkan', 'tekshiruvda', 'kafolatdan_keyin', 'jami'] as const).map((k) => son(s?.[k]));
  if (!q || id == null || !bugun || !nuqsonlar || soni.some((n) => n == null) || !Array.isArray(q.obyektlar) || (q.yonalish !== 'debitor' && q.yonalish !== 'kreditor')) return null;
  const [ochiq, kechikkan, tekshiruvda, kafolatdan_keyin, jami] = soni as number[];
  return {
    shartnomaId: id, yonalish: q.yonalish, qabul: sana(q.qabul), kafolatOy: son(q.kafolat_oy), tugash: sana(q.kafolat_tugash), bugun,
    obyektlar: q.obyektlar.flatMap((o): KafolatObyekt[] => { const z = obj(o); const oid = son(z?.id); return z && oid != null ? [{ id: oid, nom: matn(z.nom) ?? String(oid), qabul: sana(z.qabul), tugash: sana(z.tugash) }] : []; }),
    yopiqObyektSoni: son(q.yopiq_obyekt_soni) ?? 0, yozaOladi: q.yoza_oladi === true,
    sonlar: { ochiq, kechikkan, tekshiruvda, kafolatdan_keyin, jami, eslatma: son(s?.eslatma), eslatmaBogsiz: son(s?.eslatma_bogsiz) }, nuqsonlar,
  };
}

/** Keyingi holatlar (bazadagi t2_bitim_nuqson_shartnoma_otish_v1 bilan bir xil). «Tuzatildi» degan odamning o'zi tasdiqlay olmasligini server tekshiradi. */
export const OTISH: Readonly<Record<NuqsonHolat, readonly NuqsonHolat[]>> = {
  ochiq: ['jarayonda', 'bartaraf', 'bekor'], jarayonda: ['bartaraf', 'bekor'], bartaraf: ['tasdiqlandi', 'ochiq'], tasdiqlandi: [], bekor: [],
};

/** Yakuniy qabul bormi: shartnomaniki yoki kamida bitta obyektniki. */
export const qabulBor = (k: Pick<KafolatHolati, 'qabul' | 'obyektlar'>): boolean => k.qabul != null || k.obyektlar.some((o) => o.qabul != null);

export type NuqsonShakl = { obyekt: string; sarlavha: string; tavsif: string; joy: string; topilgan: string; muddat: string; asos: string; masul: string };
export type ShaklXato = 'OBYEKT_KERAK' | 'YAKUNIY_QABUL_YOQ' | 'SARLAVHA_KERAK' | 'SANA_KELAJAKDA' | 'SANA_QABULDAN_OLDIN' | 'MUDDAT_KERAK' | 'MUDDAT_NOTOGRI' | 'HUJJAT_KERAK';
/** Yuborishdan oldingi tekshiruv; server ham aynan shuni tekshiradi. */
export function shaklXatosi(f: NuqsonShakl, k: Pick<KafolatHolati, 'qabul' | 'obyektlar' | 'bugun'>): ShaklXato | null {
  const ob = k.obyektlar.length === 1 ? k.obyektlar[0] : k.obyektlar.find((o) => String(o.id) === f.obyekt) ?? null;
  if (k.obyektlar.length > 0 && !ob) return 'OBYEKT_KERAK';
  const qabul = k.qabul ?? ob?.qabul ?? null;
  if (!qabul) return 'YAKUNIY_QABUL_YOQ';
  if (f.sarlavha.trim().length < 3) return 'SARLAVHA_KERAK';
  const topilgan = sana(f.topilgan) ?? k.bugun;
  if (topilgan > k.bugun) return 'SANA_KELAJAKDA';
  if (topilgan < qabul) return 'SANA_QABULDAN_OLDIN';
  if (!sana(f.muddat)) return 'MUDDAT_KERAK';
  if (f.muddat < topilgan) return 'MUDDAT_NOTOGRI';
  return f.asos.trim() !== '' && f.asos.trim().length < 3 ? 'HUJJAT_KERAK' : null;
}

/**
 * Ushlanmani qaytarishdan oldingi ogohlantirish. Hech narsani to'smaydi, faqat aytadi. Yakuniy qabul sanasi yo'q shartnomada nuqson bo'lishi mumkin emas,
 * lekin ochiq zamechaniya bo'lishi mumkin. `toliqEmas`: ba'zi obyektlar odamga yopiq, son to'liq emas (ko'ringani 0 bo'lsa ham jim qolmaydi).
 * `bogsiz`: qaysi obyekt va shartnomaga tegishliligi yozilmagan zamechaniyalar.
 */
export type Ogoh = { nuqson: number; kechikkan: number; eslatma: number; bogsiz: number; keyin: number; toliqEmas: boolean };
export function ushlanmaOgohi(k: KafolatHolati): Ogoh | null {
  const o = { nuqson: k.sonlar.ochiq, kechikkan: k.sonlar.kechikkan, eslatma: k.sonlar.eslatma ?? 0, bogsiz: k.sonlar.eslatmaBogsiz ?? 0, keyin: k.sonlar.kafolatdan_keyin, toliqEmas: k.yopiqObyektSoni > 0 };
  return o.toliqEmas || o.nuqson + o.eslatma + o.bogsiz + o.keyin > 0 ? o : null;
}
