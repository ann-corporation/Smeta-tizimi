/**
 * Sinov (test) ma'lumotini oddiy foydalanuvchi tanlagichlaridan yashirish (egasi 2026-12-08, UX audit: 17 ish joyidan 12 tasi SINOV/test).
 * Sof funksiyalar (React yo'q). Faqat KO'RINISH: ruxsat berilmaydi/olinmaydi, ma'lumot o'chmaydi; superadmin tugma bilan hammasini ko'radi.
 *
 * Qoidalar (korinadiganlar):
 *  1) nomi «SINOV» / «TEST» (alohida so'z) bo'lgan joy — yashirin;
 *  2) shaxsiy ish joylaridan faqat BITTASI ko'rinadi (birinchisi; tartib shaxsiyBirinchi dan) — takroriy/test shaxsiylar yashirin;
 *     boshqa odamniki (a'zo emas, zo === false) hech qachon "o'ziniki" hisoblanmaydi;
 *  3) JORIY tanlangan joy HECH QACHON yashirilmaydi (foydalanuvchi o'zi turgan joydan «yo'qolib» qolmasin);
 *  4) natija bo'sh qolsa — filtr qo'llanmaydi (foydalanuvchi hech narsasiz qolmasin).
 */
type Joy = { id: number; nom: string; turi?: 'shaxsiy' | 'tashkilot' | string; azo?: boolean };

const SINOV_SOZ = /(^|[^\p{L}\p{N}])(sinov|test|синов|тест)([^\p{L}\p{N}]|$)/iu;

/** Nomi sinov/test belgisi bilan boshlanadigan yoki shunday so'zi bor joy. */
export const sinovNomiMi = (nom: string | null | undefined): boolean => SINOV_SOZ.test(nom ?? '');

export type KorinishNatija<T> = { korinadi: T[]; yashirin: number };

export function korinadiganlar<T extends Joy>(joylar: readonly T[], opt: { joriyId?: number | null; hammasi?: boolean }): KorinishNatija<T> {
  if (opt.hammasi) return { korinadi: [...joylar], yashirin: 0 };
  let shaxsiyKorildi = joylar.some((j) => j.id === opt.joriyId && j.turi === 'shaxsiy');
  const chiqish = joylar.filter((j) => {
    if (j.id === opt.joriyId) return true;
    if (sinovNomiMi(j.nom)) return false;
    if (j.turi === 'shaxsiy' && j.azo === false) return false; // boshqa odamning shaxsiy joyi (superadmin ro'yxati)
    if (j.turi === 'shaxsiy') { if (shaxsiyKorildi) return false; shaxsiyKorildi = true; }
    return true;
  });
  if (!chiqish.length) return { korinadi: [...joylar], yashirin: 0 };
  return { korinadi: chiqish, yashirin: joylar.length - chiqish.length };
}
