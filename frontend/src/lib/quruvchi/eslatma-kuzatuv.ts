/**
 * quruvchi/eslatma-kuzatuv.ts — remark va predpisaniyalar KUZATUVCHISI: texnik nazorat / buyurtmachi / laboratoriya eslatmalari va
 * bitim nuqsonlari (mavjud yagona kamchilik ro'yxati, lib/nuqson/royxat) + mehnat muhofazasi (takroriy instruktaj muddati, lib/hse/hisob)
 * BITTA muddat jadvalida. Yopish/javob asl modulda (havola). HSE muddati faqat korxona davri kiritilgan bo'lsa hisoblanadi (davr yo'q —
 * «muddat hisoblanmaydi», taxmin yo'q). Pul yo'q.
 */
import { kechikkanmi, type Kamchilik, type KamchilikManba } from '../nuqson/royxat';
import type { OdamHolati, Odam } from '../hse/hisob';
import { kunFarqi } from './umumiy';

export type KuzatuvManba = KamchilikManba;
export const KUZATUV_MANBA_NOMI: Record<KuzatuvManba, string> = {
  remark: 'Remark', predpisaniya: 'Predpisaniya', lab: 'Laboratoriya', nuqson: 'Nuqson (bitim)', kafolat: 'Kafolat nuqsoni', hse: 'Mehnat muhofazasi',
};
export type KuzatuvQator = {
  kalit: string; manba: KuzatuvManba; sarlavha: string; joy: string | null; muddat: string | null;
  /** muddat − bugun (kun). Manfiy — o'tgan. null — muddat yo'q. */
  qolganKun: number | null; kechikkan: boolean; tekshiruvda: boolean; menga: boolean | null; havola: string;
};
export type Kuzatuv = {
  qatorlar: KuzatuvQator[];
  son: { ochiq: number; kechikkan: number; yaqin7: number; muddatsiz: number; tekshiruvda: number };
  hseDavrYoq: boolean;
};

export const YAQIN_KUN_7 = 7;

export function kuzatuv(p: {
  bugun: string;
  kamchiliklar: readonly Kamchilik[];
  hse: ReadonlyArray<{ odam: Odam; h: OdamHolati }> | null;
  hseDavrOy: number | null;
}): Kuzatuv {
  const { bugun } = p;
  const qatorlar: KuzatuvQator[] = [];
  for (const k of p.kamchiliklar) {
    if (k.holat !== 'ochiq' && k.holat !== 'tekshiruvda') continue;
    qatorlar.push({
      kalit: k.kalit, manba: k.manba, sarlavha: k.sarlavha, joy: [k.joy, k.qatorMatn].filter(Boolean).join(' / ') || null, muddat: k.muddat,
      qolganKun: k.muddat ? kunFarqi(bugun, k.muddat) : null, kechikkan: kechikkanmi(k, bugun), tekshiruvda: k.holat === 'tekshiruvda', menga: k.menga, havola: k.havola,
    });
  }
  for (const r of p.hse ?? []) {
    if (r.h.holat !== 'otgan' && r.h.holat !== 'yaqin') continue;
    const muddat = r.h.keyingi;
    qatorlar.push({
      kalit: `hse:${r.odam.kadrId}`, manba: 'hse', sarlavha: r.odam.ism, /* ekranda «Takroriy instruktaj» yorlig'i bilan */ joy: r.odam.lavozim, muddat,
      qolganKun: muddat ? kunFarqi(bugun, muddat) : null, kechikkan: r.h.holat === 'otgan', tekshiruvda: false, menga: true, havola: '/admin/hr', // «Mehnat muhofazasi» tabi Kadrlar sahifasida
    });
  }
  qatorlar.sort((a, b) => Number(b.kechikkan) - Number(a.kechikkan) || (a.qolganKun ?? 99999) - (b.qolganKun ?? 99999) || a.kalit.localeCompare(b.kalit));
  return {
    qatorlar,
    son: {
      ochiq: qatorlar.length,
      kechikkan: qatorlar.filter((q) => q.kechikkan).length,
      yaqin7: qatorlar.filter((q) => !q.kechikkan && q.qolganKun != null && q.qolganKun >= 0 && q.qolganKun <= YAQIN_KUN_7).length,
      muddatsiz: qatorlar.filter((q) => q.muddat == null).length,
      tekshiruvda: qatorlar.filter((q) => q.tekshiruvda).length,
    },
    hseDavrYoq: p.hse != null && p.hseDavrOy == null,
  };
}
