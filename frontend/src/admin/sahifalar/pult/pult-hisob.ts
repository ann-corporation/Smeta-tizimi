/**
 * Superadmin pulti — sof hisob (egasi 05.12: «pult tizimning real holatini ikir-chikirigacha ko'rsatsin»).
 * Qoida: noma'lum qiymat NULL — 0 emas. Bitta xarajat noma'lum bo'lsa, sof foyda «noma'lum» bo'ladi va
 * alohida «ma'lum qismi bo'yicha» raqam ko'rsatiladi.
 */
import type { BTolov } from '../../../api/t2-boshqaruv';

export type XarajatManba = 'supabase' | 'cloudflare_pages' | 'cloudflare_workers' | 'cloudflare_r2' | 'ai_provayder' | 'claude_obuna' | 'boshqa';
export type XarajatQator = { manba: XarajatManba; nom: string; usd: number | null; izoh: string };

/** «YYYY-MM» — joriy oy (mahalliy vaqt). */
export const oyKaliti = (d: Date = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** Tasdiqlangan to'lovlar (haqiqiy pul tushumi): jami, shu oy va kompaniyalar kesimida. */
export function kirimHisobla(tolovlar: BTolov[] | null, oy: string = oyKaliti()) {
  if (!tolovlar) return null;
  const ok = tolovlar.filter((x) => x.holat === 'tasdiqlandi');
  const shuOy = ok.filter((x) => (x.hal_qilindi ?? x.vaqt).slice(0, 7) === oy);
  const kesim = new Map<number, { kompaniya_id: number; kompaniya: string; som: number; token: number; soni: number }>();
  for (const x of shuOy) {
    const k = kesim.get(x.kompaniya_id) ?? { kompaniya_id: x.kompaniya_id, kompaniya: x.kompaniya, som: 0, token: 0, soni: 0 };
    k.som += Number(x.summa_som) || 0; k.token += Number(x.token) || 0; k.soni += 1;
    kesim.set(x.kompaniya_id, k);
  }
  return {
    jamiSom: ok.reduce((a, x) => a + (Number(x.summa_som) || 0), 0),
    oySom: shuOy.reduce((a, x) => a + (Number(x.summa_som) || 0), 0),
    oyToken: shuOy.reduce((a, x) => a + (Number(x.token) || 0), 0),
    kutilmoqda: tolovlar.filter((x) => x.holat === 'kutilmoqda').length,
    kompaniyalar: [...kesim.values()].sort((a, b) => b.som - a.som),
  };
}

/**
 * Shu oy xarajatlari. AI provayder — real sarf (AI markazi). Qolganlari hozircha qo'lda kiritish jadvali yo'q,
 * shuning uchun NULL (noma'lum). Supabase — egasi qarori 04.12: Free tarif ($0).
 */
export function xarajatQatorlari(aiTannarxUsd: number | null): XarajatQator[] {
  return [
    { manba: 'ai_provayder', nom: 'AI provayderlari (OpenRouter)', usd: aiTannarxUsd, izoh: aiTannarxUsd == null ? 'AI markazi o‘qilmadi' : 'AI markazi — real sarf' },
    { manba: 'supabase', nom: 'Supabase (baza)', usd: 0, izoh: 'Free tarif (egasi qarori 04.12)' },
    { manba: 'cloudflare_pages', nom: 'Cloudflare Pages', usd: null, izoh: 'qo‘lda kiritilmagan' },
    { manba: 'cloudflare_workers', nom: 'Cloudflare Workers', usd: null, izoh: 'qo‘lda kiritilmagan' },
    { manba: 'cloudflare_r2', nom: 'Cloudflare R2 (disk)', usd: null, izoh: 'qo‘lda kiritilmagan' },
    { manba: 'claude_obuna', nom: 'Claude obunasi', usd: null, izoh: 'qo‘lda kiritilmagan' },
  ];
}

/** Sof natija (so'mda). kurs yoki biror xarajat noma'lum bo'lsa — sof = null, malumSof — faqat ma'lum qism. */
export function sofHisobla(kirimSom: number | null, xarajat: XarajatQator[], usdKurs: number | null) {
  const malumUsd = xarajat.reduce((a, x) => a + (x.usd ?? 0), 0);
  const nomalum = xarajat.filter((x) => x.usd == null).map((x) => x.nom);
  const kurs = usdKurs != null && Number.isFinite(usdKurs) && usdKurs > 0 ? usdKurs : null;
  const malumChiqimSom = kurs == null ? null : Math.round(malumUsd * kurs);
  const chiqimSom = nomalum.length || malumChiqimSom == null ? null : malumChiqimSom;
  const sofSom = kirimSom == null || chiqimSom == null ? null : kirimSom - chiqimSom;
  const malumSofSom = kirimSom == null || malumChiqimSom == null ? null : kirimSom - malumChiqimSom;
  return { malumUsd, nomalum, malumChiqimSom, chiqimSom, sofSom, malumSofSom };
}
