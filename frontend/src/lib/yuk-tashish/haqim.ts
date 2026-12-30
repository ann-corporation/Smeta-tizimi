/**
 * «Menga qarz» (tashuvchi): yetkazilgan reyslar mijoz bo'yicha. Kelishilgan narx QQS siz, QQS alohida — faqat hisob-yadro bilan qo'shiladi.
 * To'lov tushgani faqat to'lov ko'zgusi (t2_yb_tolov) bor reysda ma'lum. Qolganida tizim bilmaydi: summa «kelishilgan» deyiladi, «qarz» deb da'vo qilinmaydi.
 */
import { qqsSumma, yigindi2Qatiy } from '../hisob-yadro';

export type HaqReys = { bronId: number; kompaniyaId: number | null; mijoz: string | null; yuk: string | null; holat: 'yetkazildi' | 'yopildi' | 'nizo'; narx: number | null; qqsFoiz: number | null; tolovShakli: string | null; yetkazildi: string | null; tolovHolat: string | null };
export type Haqim = { toliq: boolean; reyslar: HaqReys[] };

const soMi = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const son = (v: unknown): number | null => (v == null || v === '' || typeof v === 'boolean' || !Number.isFinite(Number(v)) ? null : Number(v));
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

export function haqimTekshir(x: unknown): Haqim {
  if (!soMi(x) || !Array.isArray(x.reyslar)) throw new Error('JAVOB_NOTOGRI');
  return {
    toliq: x.toliq === true,
    reyslar: x.reyslar.map((r): HaqReys => {
      const id = soMi(r) ? son(r.bron_id) : null;
      /* Tushunarsiz qator jim tashlanmaydi: jami kam chiqib qolardi. */
      if (!soMi(r) || id == null || (r.holat !== 'yetkazildi' && r.holat !== 'yopildi' && r.holat !== 'nizo')) throw new Error('JAVOB_NOTOGRI');
      return { bronId: id, kompaniyaId: son(r.kompaniya_id), mijoz: matn(r.mijoz), yuk: matn(r.yuk), holat: r.holat, narx: son(r.narx_qqs_siz), qqsFoiz: son(r.qqs_foiz), tolovShakli: matn(r.tolov_shakli), yetkazildi: matn(r.yetkazildi_vaqt), tolovHolat: matn(r.tolov_holat) };
    }),
  };
}

/** Provayder pulni tashuvchiga chiqargan — to'langan. */
const tolanganmi = (r: HaqReys) => r.tolovHolat === 'chiqarildi';
/** Pul mijozga qaytarilgan (yoki qaytarilmoqda) — tashuvchining haqi emas. */
const qaytganmi = (r: HaqReys) => r.tolovHolat === 'qaytarildi' || r.tolovHolat === 'qaytarish_sorovi' || r.tolovHolat === 'bekor';
const engEski = (l: readonly HaqReys[]) => l.map((r) => r.yetkazildi).filter((v): v is string => v != null).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;

export type MijozHaqi = {
  kalit: string; mijoz: string | null; soni: number; /** Tomonlar hali tasdiqlamagan reyslar (yuk egasi tasdig'i kutilmoqda). */ tasdiqsiz: number;
  /** QQS siz; birorta narx noma'lum bo'lsa — null. */ asos: number | null; /** QQS alohida; foiz noma'lum — null. */ qqs: number | null;
  shakllar: string[]; /** Eng eski yetkazilgan reys sanasi. */ engEski: string | null;
  /** Hamma reysda to'lov holati ma'lum (shunda «to'lanmagan» deyish mumkin). */ tolovMalum: boolean;
};
export type HaqimXulosa = { mijozlar: MijozHaqi[]; tolangan: number; nizoda: number; /** To'lovi qaytarilgan reyslar soni. */ qaytgan: number };

/** Mijozlar bo'yicha: to'langani ma'lum, puli qaytarilgan va nizodagi reyslar yig'indiga kirmaydi, soni alohida aytiladi. Eng eski kutayotgan mijoz birinchi. */
export function haqimXulosa(h: Haqim): HaqimXulosa {
  const kutilgan = h.reyslar.filter((r) => r.holat !== 'nizo' && !tolanganmi(r) && !qaytganmi(r));
  const guruh = new Map<string, HaqReys[]>();
  for (const r of kutilgan) { const k = r.kompaniyaId != null ? String(r.kompaniyaId) : `nom:${r.mijoz ?? ''}`; guruh.set(k, [...(guruh.get(k) ?? []), r]); }
  const mijozlar = [...guruh].map(([kalit, l]): MijozHaqi => ({
    kalit, mijoz: l.find((r) => r.mijoz)?.mijoz ?? null, soni: l.length, tasdiqsiz: l.filter((r) => r.holat === 'yetkazildi').length,
    asos: yigindi2Qatiy(l.map((r) => r.narx)), qqs: yigindi2Qatiy(l.map((r) => qqsSumma(r.narx, r.qqsFoiz))),
    shakllar: [...new Set(l.flatMap((r) => (r.tolovShakli ? [r.tolovShakli] : [])))], engEski: engEski(l), tolovMalum: l.every((r) => r.tolovHolat != null),
  })).sort((a, b) => (a.engEski ?? '9').localeCompare(b.engEski ?? '9') || a.kalit.localeCompare(b.kalit));
  return { mijozlar, tolangan: h.reyslar.filter((r) => r.holat !== 'nizo' && tolanganmi(r)).length, nizoda: h.reyslar.filter((r) => r.holat === 'nizo').length, qaytgan: h.reyslar.filter((r) => r.holat !== 'nizo' && qaytganmi(r)).length };
}
