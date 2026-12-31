/** Asbob va uskunalar: tur va sof mantiq (guruhlash, qaysi harakat mumkin, yuk yasash). Qoidalarni baza tekshiradi (t2_ombor_asbob_yoz_v1); pul yo'q. */
import { MATERIAL_DARAXT } from '../material-katalog/daraxt';

export type AsbobJoy = 'ombor' | 'kadr' | 'yaroqsiz' | 'tamir' | 'yoqolgan' | 'chiqarilgan';
export type AsbobSoni = { jami: number } & Record<AsbobJoy, number>;
export type Asbob = {
  id: number; nom: string; kategoriya: string; inv_raqam: string | null; zavod_raqam: string | null; hisob_turi: 'dona' | 'soni'; birlik: string;
  qiyoslash_muddat: string | null; qiyoslash_hujjat: string | null; /** null — muddat kiritilmagan (noma'lum) */ qiyoslash_otgan: boolean | null;
  os_inv_raqam: string | null; izoh: string | null; versiya: number; /** Karta hozir qaysi omborda. */ sklad?: string | null; kechikkan: number; soni: AsbobSoni; kimda: { kadr_id: number; ism: string; obyekt: string | null; soni: number }[];
};
export type AsbobXulosa = { asboblar: number; mavjud: number; qolda: number; kechikkan: number; yaroqsiz: number; qiyoslash_otgan: number };
export type AsbobQolda = {
  asbob_id: number; nom: string; inv_raqam: string | null; zavod_raqam: string | null; hisob_turi: 'dona' | 'soni'; birlik: string; kadr_id: number; ism: string; lavozim: string | null; kadr_faol: boolean;
  obyekt_id: number | null; obyekt: string | null; soni: number; sana: string; muddat: string | null; kechikkan: number;
  /** Asbobning ombori yopilgan: tanlangan faol omborga qaytariladi. */ sklad_yopiq?: boolean; sklad?: string | null;
};
export type AsbobXodim = { kadr_id: number; ism: string; lavozim: string | null };
export type AsbobAmalTuri = 'kirim' | 'berish' | 'qaytarish' | 'topshirish' | 'shikast' | 'tamirga' | 'tamirdan' | 'yoqotish' | 'topildi' | 'chiqarish' | 'storno';
export type AsbobHarakat = {
  id: number; operatsiya_id: number; asbob_id: number; nom: string; inv_raqam: string | null; zavod_raqam: string | null; birlik: string; amal: AsbobAmalTuri; soni: number; dan: string | null; ga: string | null; sana: string;
  qaytarish_muddati: string | null; dan_kadr_id: number | null; dan_ism: string | null; dan_obyekt: string | null; ga_kadr_id: number | null; ga_ism: string | null; ga_obyekt: string | null;
  sabab: string | null; izoh: string | null; storno_of: number | null; bekor: boolean; /** Shu yozuvga biriktirilgan foto (hujjatlar reestri). */ document_id?: number | null; /** Harakat bo'lgan ombor (asbob keyin boshqa omborga o'tgan bo'lishi mumkin). */ sklad?: string | null;
};
export type KadrAsbob = Pick<AsbobQolda, 'asbob_id' | 'nom' | 'inv_raqam' | 'zavod_raqam' | 'birlik' | 'obyekt_id' | 'obyekt' | 'soni' | 'sana' | 'muddat' | 'kechikkan'> & { sklad_id: number; sklad: string | null; /** Obyekt sizga ochiq emas — nomi yashirilgan. */ obyekt_yopiq?: boolean };
export type KadrAsboblari = { ok: true; bugun: string; kadr: AsbobXodim; asboblar: KadrAsbob[]; harakatlar_jami: number; harakatlar: AsbobHarakat[] };

/** Asbob harakatini yozish: omborchi (warehouse.write) yoki prorab (warehouse.receive); server ham shuni tekshiradi. Ruxsatlar kelmagan eski sessiya — tugmalar ko'rinadi. */
export const asbobYozadi = (p: readonly string[] | null | undefined): boolean => p == null || p.includes('warehouse.write') || p.includes('warehouse.receive');

const GURUH = 'asbob_sarf';
/** Kategoriya kodlari — material katalogining «Asbob, inventar» guruhi (ikkinchi ro'yxat yo'q). */
export const asbobKategoriyalari = (til: 'uz' | 'ru' | 'en') => {
  const g = MATERIAL_DARAXT.find((x) => x.kod === GURUH)!;
  return [{ kod: GURUH, nom: g.nom[til] }, ...g.kichik.map((k) => ({ kod: `${GURUH}.${k.kod}`, nom: k.nom[til] }))];
};
/** O'lchov asbobi: qiyoslash muddati so'raladi. */
export const olchovmi = (kategoriya: string) => kategoriya === `${GURUH}.olchov_asbob`;

export type Guruh = { kalit: string; nom: string; izoh: string | null; kadrId: number | null; kadrFaol: boolean; jami: number; kechikkan: number; qatorlar: AsbobQolda[] };
/** «Kimda»: odam yoki obyekt bo'yicha. Kechikkani borlar tepada, keyin alifbo. Obyektsiz berilgan — alohida guruh (nom bo'sh). */
export function kimdaGuruhla(qatorlar: readonly AsbobQolda[], boyicha: 'odam' | 'obyekt'): Guruh[] {
  const m = new Map<string, Guruh>();
  for (const q of qatorlar) {
    const kalit = boyicha === 'odam' ? `k${q.kadr_id}` : `o${q.obyekt_id ?? ''}`;
    const g = m.get(kalit) ?? { kalit, nom: boyicha === 'odam' ? q.ism : q.obyekt ?? '', izoh: boyicha === 'odam' ? q.lavozim : null, kadrId: boyicha === 'odam' ? q.kadr_id : null, kadrFaol: boyicha === 'odam' ? q.kadr_faol : true, jami: 0, kechikkan: 0, qatorlar: [] };
    g.jami += q.soni; g.kechikkan += q.kechikkan; g.qatorlar.push(q); m.set(kalit, g);
  }
  return [...m.values()].sort((a, b) => Number(b.kechikkan > 0) - Number(a.kechikkan > 0) || a.nom.localeCompare(b.nom));
}

export type OmborHarakati = 'berish' | 'kirim' | 'shikast' | 'tamirga' | 'tamirdan' | 'yoqotish' | 'topildi' | 'chiqarish';
/** Bitta asbob bilan ombordan turib qilinadigan harakatlar: qayerdan va eng ko'pi nechta. Bo'sh joydan harakat taklif qilinmaydi. */
export function mumkinHarakatlar(a: Pick<Asbob, 'hisob_turi' | 'soni'>): { amal: OmborHarakati; dan: 'ombor' | 'yaroqsiz' | 'tamir' | 'yoqolgan' | null; chegara: number | null }[] {
  const s = a.soni;
  const l: { amal: OmborHarakati; dan: 'ombor' | 'yaroqsiz' | 'tamir' | 'yoqolgan' | null; chegara: number | null }[] = [];
  if (s.ombor > 0) l.push({ amal: 'berish', dan: 'ombor', chegara: s.ombor });
  if (a.hisob_turi === 'soni' || s.jami === 0) l.push({ amal: 'kirim', dan: null, chegara: a.hisob_turi === 'dona' ? 1 : null });
  if (s.tamir > 0) l.push({ amal: 'tamirdan', dan: 'tamir', chegara: s.tamir });
  if (s.yaroqsiz > 0) l.push({ amal: 'tamirga', dan: 'yaroqsiz', chegara: s.yaroqsiz });
  if (s.yoqolgan > 0) l.push({ amal: 'topildi', dan: 'yoqolgan', chegara: s.yoqolgan });
  if (s.ombor > 0) l.push({ amal: 'shikast', dan: 'ombor', chegara: s.ombor }, { amal: 'tamirga', dan: 'ombor', chegara: s.ombor }, { amal: 'yoqotish', dan: 'ombor', chegara: s.ombor });
  for (const dan of ['yaroqsiz', 'yoqolgan', 'ombor'] as const) if (s[dan] > 0) l.push({ amal: 'chiqarish', dan, chegara: s[dan] });
  return l;
}
export const sababKerak = (amal: string) => amal === 'shikast' || amal === 'yoqotish' || amal === 'chiqarish';

/** Butun musbat son yoki null («1,5», «0», «abc» — null). */
export const butunSon = (s: string): number | null => { const m = /^\s*([1-9]\d{0,6})\s*$/.exec(s); return m && Number(m[1]) <= 1_000_000 ? Number(m[1]) : null; };

export type QaytarishHolati = 'yaroqli' | 'shikastlangan' | 'yoqolgan';
export type QaytarishTanlovi = { olindi: boolean; soni: string; holat: QaytarishHolati; sabab: string };
export const lotKaliti = (q: { asbob_id: number; obyekt_id: number | null }) => `${q.asbob_id}:${q.obyekt_id ?? ''}`;
/** Qaytarish qatorlari: faqat belgilanganlar. null — biror qatorda son yoki sabab noto'g'ri (yozib bo'lmaydi). */
export function qaytarishQatorlari(lotlar: readonly Pick<AsbobQolda, 'asbob_id' | 'obyekt_id' | 'soni'>[], tanlov: Readonly<Record<string, QaytarishTanlovi>>) {
  const chiq: { asbob_id: number; obyekt_id: number | null; soni: number; holat: QaytarishHolati; sabab?: string }[] = [];
  for (const q of lotlar) {
    const x = tanlov[lotKaliti(q)];
    if (!x?.olindi) continue;
    const soni = butunSon(x.soni); const sabab = x.sabab.trim();
    if (soni == null || soni > q.soni || (x.holat !== 'yaroqli' && sabab.length < 3)) return null;
    chiq.push({ asbob_id: q.asbob_id, obyekt_id: q.obyekt_id, soni, holat: x.holat, ...(sabab ? { sabab } : {}) });
  }
  return chiq.length ? chiq : null;
}

/** Shu odam uchun yo'nalish: berildi (+), qaytdi (−). Bekor qilingan va storno yozuvlari kartochkaga kirmaydi. */
export function kartochkaQatorlari(harakatlar: readonly AsbobHarakat[], kadrId: number) {
  return harakatlar.filter((h) => !h.bekor && h.amal !== 'storno').map((h) => ({ h, berildi: h.ga_kadr_id === kadrId ? h.soni : null, qaytdi: h.dan_kadr_id === kadrId ? h.soni : null }));
}
