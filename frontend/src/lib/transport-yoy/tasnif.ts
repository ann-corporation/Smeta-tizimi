/**
 * Transport TASNIFI (egasi 04.12, A10) — SOF mantiq (DOM/tarmoq/DB yo'q).
 *
 * Qoida: har material uchun bitta transport usuli. Yo'l materiallari (ПГС, asfalt, shcheben) samosvalda t·km bilan tashiladi
 * yoki alohida «perevozka» / «avtovozka» ISHI bilan to'lanadi; sukut bo'yicha material podvaldagi transport % oladi.
 * «5% istisnosi»: material allaqachon t·km yoki perevozka/avtovozka ishi bilan qoplangan bo'lsa, % ikkinchi marta HISOBLANMAYDI
 * (podval transport-% bazasidan chiqariladi). Usullar: foiz (sukut) | tkm | narx_ichida | ish.
 *
 * Perevozka/avtovozka ishi namunasi SQL `_t2_transport_tashish_v1` bilan BIR XIL (umumiy fayl: tasnif-namunalar.json, ikki tomonda test):
 * shifr Е310/С310/Е311 (kirill/lotin), «Т·КМ» shifr, nomida перевозк / автовоз / perevozk / avtovozk. «Транспортные расходы…» va
 * «привозн…» podval qatorlari — EMAS (ular foiz usuli).
 */

/** Transport-% bazasidan chiqariladigan usullar (server `tr_ex_*`, hisob-yadro `trChiqaradimi`, Excel SUMIFS — hammasi shu ro'yxat). */
export const FOIZ_BAZASIDAN_CHIQADI = ['tkm', 'narx_ichida', 'ish'] as const;
export const foizBazasidanChiqadimi = (usul: string | null | undefined): boolean => (FOIZ_BAZASIDAN_CHIQADI as readonly string[]).includes(usul ?? '');

const TASHISH_KOD = /^\s*[ЕEСC]\s*31[01](?![0-9])/iu;
const TKM_KOD = /(^|\s)[ТT]·[КK][МM]\s*$/iu;
const TASHISH_NOM = /перевоз|автовоз|perevozk|avtovozk/iu;
const TASHISH_NOM_EMAS = /транспортные\s+расходы|привозн/iu;

export type TashishKirish = { tur?: string | null; kod?: string | null; nom?: string | null };

/** Perevozka / avtovozka ishi (yoki uning resursi)mi — material EMAS, haulage. Bo'lim (rz) hech qachon. */
export function perevozkaIshimi(q: TashishKirish): boolean {
  if ((q.tur ?? '') === 'rz') return false;
  const kod = q.kod ?? ''; const nom = q.nom ?? '';
  if (TASHISH_KOD.test(kod) || TKM_KOD.test(kod)) return true;
  return TASHISH_NOM.test(nom) && !TASHISH_NOM_EMAS.test(nom);
}

/** Faqat shifr bo'yicha Е310/С310/Е311 (F-2 Excel «Работы Е310/Е311» qatori; eski `tashishIshimi` bilan bir xil). */
export const tashishShifrimi = (kod: string | null | undefined): boolean => TASHISH_KOD.test(kod ?? '');

/** Nom so'zlari: kichik harf, ё=е, harf/raqam bo'yicha bo'lish, uzunligi >= 3, ma'nosiz so'zlarsiz (SQL `_t2_transport_nom_soz_v1`). */
export function nomSozlari(nom: string | null | undefined): string[] {
  return (nom ?? '').toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/).filter((w) => w.length >= 3 && !/^(для|при|тип|марка|класс)$/.test(w));
}

const UMUMIY = /^(перевоз|автовоз|автоперевоз|perevoz|avtovoz|транспорт|самосвал|автомоб|расстоян|груз)/;

/**
 * Material nomining birinchi mazmunli so'zi (dastlabki 3 harf) perevozka qatori nomidagi biror so'zga mos keladimi.
 * Faqat TAKLIF / ogohlantirish (hisobga ta'sir qilmaydi): SQL `_t2_transport_nom_mos_v1` bilan bir xil.
 */
export function nomMos(material: string | null | undefined, ish: string | null | undefined): boolean {
  const k = nomSozlari(material)[0];
  if (!k) return false;
  return nomSozlari(ish).some((v) => !UMUMIY.test(v) && v.slice(0, 3) === k.slice(0, 3));
}

export type TasnifQator = { tur?: string | null; kod?: string | null; nom?: string | null };
export type PerevozkaNomzod = { kod: string | null; nom: string };

/** Qatorlar ro'yxatidan perevozka/avtovozka qatorlari (resurs/ish — material emas). */
export function perevozkaQatorlari(qatorlar: readonly TasnifQator[]): PerevozkaNomzod[] {
  return qatorlar.filter((q) => perevozkaIshimi(q) && (q.nom ?? '').trim() !== '').map((q) => ({ kod: q.kod ?? null, nom: String(q.nom).trim() }));
}

export type GuruhUsuli = 'tkm' | 'ish';
export type GuruhTasnifi<T> = { guruh: T; usul: GuruhUsuli; qoplovchi: string | null };

/**
 * Import (smeta yuklash): «трансп.» varag'i guruhlari — har biri BITTA usulga: perevozka/avtovozka qatori materialni nomi bilan
 * qoplasa — `ish` (t·km qatori YARATILMAYDI: ikki marta haulage bo'lardi), aks holda `tkm`.
 */
export function guruhlarniTasnifla<T extends { material: string }>(guruhlar: readonly T[], perevozka: readonly PerevozkaNomzod[]): Array<GuruhTasnifi<T>> {
  return guruhlar.map((guruh) => {
    const p = perevozka.find((x) => nomMos(guruh.material, x.nom));
    return p ? { guruh, usul: 'ish' as const, qoplovchi: p.nom } : { guruh, usul: 'tkm' as const, qoplovchi: null };
  });
}
