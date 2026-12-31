/**
 * Ko'rib chiqishdagi savollarni guruhlash. Ikki shubha alohida: hajm qanday o'qilgani va qaysi norma tanlangani.
 * Hajm ustun va birlik bo'yicha bir marta solishtiriladi (asl yozuv o'qilgan qiymat yonida), bitta normaga tushgan qatorlar birga tasdiqlanadi.
 * Faqat o'zida g'alati yozuvi bor qator alohida so'raladi.
 */
import { birlikOl } from './birlik';
import { birgaTasdiqlanadimi, hajmQoy, hajmSavolMatni, ichidaSavoli, normaSavoli, normaTanla, ochiqIzohlar } from './moslash';
import { soz } from './oqish-katak';
import type { AiKatalog } from '../smeta-ai/worker';
import type { TanlovNomzodi } from '../smeta-ai/protokol';
import type { HajmSavoli, RoyxatQatori } from './turlar';

type Asl = { hajm: string; birlik: string; ustun: string };
export const aslYozuv = (q: RoyxatQatori): Asl => q.ish.asl ?? { hajm: q.ish.hajm ?? '', birlik: q.ish.birlik ?? '', ustun: '' };
/** Hujjatdagi asl yozuv, birligi bilan. */
export const aslMatni = (q: RoyxatQatori): string => { const a = aslYozuv(q); return q.ish.manba.tur === 'matn' && !a.ustun ? a.hajm : `${a.hajm} ${a.birlik}`.trim(); };
/** Bir ustun va bir birlikdagi, shubhasiz o'qilgan qatorlar: «м2» haqiqatan м2 ekani va sonlar to'g'ri o'qilgani bir marta ko'riladi. */
export type HajmGuruhi = { kalit: string; ustun: string; birlik: string; koef: string; olchov: string; qatorlar: RoyxatQatori[]; /** Ko'rsatiladigan qatorlar: birinchisi, eng kichigi va eng kattasi — masshtab xatosi shu yerda ko'zga tashlanadi. */ namuna: RoyxatQatori[] };
export type UstunSavoli = { kalit: string; tur: HajmSavoli['tur']; ustun: string; birlik: string; javoblar: string[]; qatorlar: RoyxatQatori[] };
/** Bir xil izohli qatorlar. */
export type IzohGuruhi = { izoh: string; qatorlar: RoyxatQatori[] };
export type IchidaSavoli = { kalit: string; qatorlar: RoyxatQatori[] };
export type NormaSavoli = { kalit: string; tanlangan: NonNullable<RoyxatQatori['niyat']['tanlangan']>; nomzodlar: TanlovNomzodi[]; /** Nomlari ham bir xil: bitta ish bir necha joyda takrorlangan. */ birXilNom: boolean; qatorlar: RoyxatQatori[] };
/** Yengil shubha (norma so'z qo'shgan, qalinlik aytilmagan): ikkala nom yonma-yon o'qiladigan kichik bo'laklarda tasdiqlanadi. Almashgan so'z bunga kirmaydi. */
export const BIRGA_BOLAK = 10;
export type Savollar = { hajm: HajmGuruhi[]; ustun: UstunSavoli[]; ichida: IchidaSavoli[]; /** Izohlar hajm yonida bo'lak-bo'lak (BIRGA_BOLAK) o'qiladi. */ izoh: IzohGuruhi[]; norma: NormaSavoli[]; birga: RoyxatQatori[] };

function guruhla<T>(l: readonly T[], kalit: (x: T) => string): Array<[string, T[]]> {
  const m = new Map<string, T[]>();
  for (const x of l) { const k = kalit(x), bor = m.get(k); if (bor) bor.push(x); else m.set(k, [x]); }
  return [...m];
}
const nomKaliti = (q: RoyxatQatori): string => soz(q.ish.nom).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const qiymat = (q: RoyxatQatori): number => Math.abs(Number(q.niyat.hajm?.qiymat ?? 0));

/** Oddiy o'qilgan, lekin hali hujjat bilan solishtirilmagan hajm. */
export const hajmKutadi = (q: RoyxatQatori): boolean => !q.chiqarilgan && !q.hajmTasdiq && !!q.niyat.hajm && !q.birlikNomalum && hajmSavolMatni(q) == null;
/** Shu qatorning o'zida javob beriladigan hajm savoli. */
export const hajmYakka = (q: RoyxatQatori): boolean => !q.chiqarilgan && (!q.ish.hajmSavoli || !!q.izohShubha) && hajmSavolMatni(q) != null;

export function savollar(qatorlar: readonly RoyxatQatori[]): Savollar {
  const l = qatorlar.filter(q => !q.chiqarilgan);
  const hajm = guruhla(l.filter(hajmKutadi), q => { const a = aslYozuv(q); return `${soz(a.ustun)}|${soz(a.birlik || q.ish.birlik)}|${q.niyat.birlik}`; }).map(([kalit, x]): HajmGuruhi => {
    const a = aslYozuv(x[0]), t = [...x].sort((p, q) => qiymat(p) - qiymat(q));
    return { kalit, ustun: a.ustun, birlik: a.birlik || (x[0].ish.birlik ?? ''), koef: birlikOl(x[0].ish.birlik)?.koef ?? '1', olchov: x[0].niyat.birlik, qatorlar: x, namuna: [...new Set([x[0], t[0], t[t.length - 1]])] };
  });
  const ustun = guruhla(l.filter(q => q.ish.hajmSavoli && !q.izohShubha && hajmSavolMatni(q) != null), q => { const a = aslYozuv(q), s = q.ish.hajmSavoli!; return `${s.tur}|${soz(a.ustun)}|${soz(q.ish.birlik)}|${s.javoblar.map(j => j.nom).join('|')}`; })
    .map(([kalit, x]): UstunSavoli => ({ kalit, tur: x[0].ish.hajmSavoli!.tur, ustun: aslYozuv(x[0]).ustun, birlik: x[0].ish.birlik ?? '', javoblar: x[0].ish.hajmSavoli!.javoblar.map(j => j.nom), qatorlar: x }));
  // Guruhda chiqarib qo'yilgan qator ham ko'rinadi: savol aynan «qaysi biri olinadi».
  const ochiq = new Set(l.filter(ichidaSavoli).map(q => q.ish.ichidaGuruh ?? q.ish.id));
  const ichida = guruhla(qatorlar.filter(q => ochiq.has(q.ish.ichidaGuruh ?? q.ish.id)), q => q.ish.ichidaGuruh ?? q.ish.id).map(([kalit, x]) => ({ kalit, qatorlar: x }));
  const norma = guruhla(l.filter(normaSavoli), q => `${q.niyat.tanlangan!.workId}|${q.niyat.birlik}|${q.niyat.taxmin ?? ''}`).filter(([, x]) => x.length > 1).map(([kalit, x]): NormaSavoli => {
    const n = new Map<string, TanlovNomzodi>();
    for (const q of x) for (const c of q.niyat.nomzodlar) if (!n.has(c.id)) n.set(c.id, c);
    return { kalit, tanlangan: x[0].niyat.tanlangan!, nomzodlar: [...n.values()].slice(0, 8), birXilNom: new Set(x.map(nomKaliti)).size === 1, qatorlar: x };
  });
  const guruhda = new Set(norma.flatMap(g => g.qatorlar));
  // O'zida hajm savoli bor qatorning izohi shu savol yonida ko'rinadi: ikki marta so'ralmaydi.
  const izoh = guruhla(l.flatMap(q => (hajmYakka(q) ? [] : ochiqIzohlar(q).map(izoh => ({ izoh, q })))), x => x.izoh).map(([izoh, x]): IzohGuruhi => ({ izoh, qatorlar: x.map(y => y.q) }));
  return { hajm, ustun, ichida, izoh, norma, birga: l.filter(q => !guruhda.has(q) && birgaTasdiqlanadimi(q)) };
}

export const hajmTasdiqla = (q: RoyxatQatori): RoyxatQatori => ({ ...q, hajmTasdiq: true });
/** Hajm shu qatorning o'zida, izohi yonida ko'rilgan yoki qo'lda yozilgan. */
export const hajmYakkaTasdiq = (q: RoyxatQatori): RoyxatQatori => ({ ...hajmTasdiqla(q), ...(q.ish.hajmIzohlari ? { izohTasdiq: q.ish.hajmIzohlari } : {}) });
/** Bir bo'lak izohga javob: hajmni o'zgartirmaydigani yopiladi; o'zgartiradigani bor qatorda hajm alohida so'raladi. */
export function izohJavobi(qatorlar: readonly RoyxatQatori[], korilgan: readonly string[], ozgartiradi: ReadonlySet<string>): RoyxatQatori[] {
  const k = new Set(korilgan);
  return qatorlar.map(q => {
    const bor = ochiqIzohlar(q).filter(x => k.has(x));
    if (!bor.length || q.chiqarilgan || hajmYakka(q)) return q;
    if (!bor.some(x => ozgartiradi.has(x))) return { ...q, izohTasdiq: [...(q.izohTasdiq ?? []), ...bor] };
    const { hajmTasdiq: _h, ...x } = q;
    return { ...x, izohShubha: true };
  });
}
/** Ustun savoliga javob: har qatorga o'zining shu nomli qiymati qo'yiladi, birlik masshtabi saqlanadi. Tanlangan ustuni bo'sh qator savolligicha qoladi. */
export function ustunJavobi(q: RoyxatQatori, javob: string, katalog: AiKatalog): RoyxatQatori {
  const hajm = q.ish.hajmSavoli?.javoblar.find(j => j.nom === javob)?.hajm;
  if (!hajm) return q;
  const koef = birlikOl(q.ish.birlik)?.koef ?? '1';
  return hajmTasdiqla(hajmQoy(q, koef === '1' ? hajm : `${hajm}*${koef}`, katalog));
}
/** «Jami» yoki qismlari: belgilanganlari olinadi, qolgani chiqarib qo'yiladi. */
export const ichidaJavobi = (q: RoyxatQatori, olinsin: boolean): RoyxatQatori => ({ ...q, chiqarilgan: !olinsin, ichidaTasdiq: true });
export const normaTasdiqla = (q: RoyxatQatori, yakka: boolean): RoyxatQatori => ({ ...q, ...(yakka ? { yakkaTasdiq: true as const } : {}), niyat: { ...q.niyat, tasdiqlandi: true }, qoshimchalar: q.qoshimchalar.map(x => ({ ...x, tasdiqlandi: true })) });
export const normaJavobi = (q: RoyxatQatori, n: TanlovNomzodi, katalog: AiKatalog): RoyxatQatori =>
  normaTanla(q.niyat.nomzodlar.some(x => x.id === n.id) ? q : { ...q, niyat: { ...q.niyat, nomzodlar: [...q.niyat.nomzodlar, n] } }, n.id, katalog);

/** Ro'yxat smetaga o'tguncha foydalanuvchi necha marta alohida qaror qiladi. */
export function qarorlar(qatorlar: readonly RoyxatQatori[]): { hajm: number; norma: number; jami: number } {
  const l = qatorlar.filter(q => !q.chiqarilgan), s = savollar(l), guruhda = new Set(s.norma.flatMap(g => g.qatorlar.map(q => q.ish.id)));
  const yolgiz = l.filter(q => normaSavoli(q) && !guruhda.has(q.ish.id) && !birgaTasdiqlanadimi(q));
  const hajm = (s.hajm.length ? 1 : 0) + s.ustun.length + s.ichida.length + Math.ceil(s.izoh.length / BIRGA_BOLAK) + l.filter(q => hajmYakka(q) || q.birlikNomalum || (!q.niyat.hajm && hajmSavolMatni(q) == null)).length;
  const norma = s.norma.length + yolgiz.length + Math.ceil(s.birga.length / BIRGA_BOLAK) + l.filter(q => !q.niyat.tanlangan).length;
  return { hajm, norma, jami: hajm + norma };
}
