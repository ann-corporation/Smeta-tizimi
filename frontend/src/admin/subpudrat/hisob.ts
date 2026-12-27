/**
 * Narx usullarini yonma-yon solishtirish (saqlashdan OLDIN). Qurish qoidasi serverdagi `_t2_sub_qamrov_qur_v1` bilan bir xil;
 * pul faqat lib/hisob-yadro orqali, ustamali — mavjud kaskad (`ustamaliHisobla`). Aniq yakuniy raqamni server saqlaganda beradi.
 * Noma'lum = null, 0 emas.
 */
import { ayirma2, kesimYigish, kopN, qatorSumma, yaxlit2N, yigindi2Qatiy, type Kesim } from '../../lib/hisob-yadro';
import { ustamaliHisobla, type UstamaNatija } from '../../lib/ustamali-summa';
import { NAKRUTKA_KOEF_KODLAR, type NakrutkaKoeffitsientlar } from '../../api/t2-nakrutka';
import { avlodlar, barglar, razdelNomi, type Daraxt, type Qd } from './daraxt';
import type { Param, Qator, Usul, Versiya } from './api';

export type TanlanganIsh = { q: Qd; hajm: number; narx: number | null };
export type Barg = { kat: string | null; trUsul: string | null; summa: number | null };
export type Tomonlama = { bolim: string | null; summa: number | null; barglar: Barg[] };

/** SP kaskad foizlari: foiz usulida kiritilgan kodlar, boshqasi 0; НДС = shartnoma QQS i. */
export function spKoeflari(usul: Usul, param: Param, qqs: number): NakrutkaKoeffitsientlar {
  return Object.fromEntries(NAKRUTKA_KOEF_KODLAR.map((k) => [k, k === 'НДС' ? qqs : usul === 'foiz' ? param.foizlar?.[k] ?? 0 : 0])) as NakrutkaKoeffitsientlar;
}

/** BP tomonidagi smeta puli (ajratilayotgan hajmga mutanosib). */
export function bpTomoni(d: Daraxt, ish: TanlanganIsh): Tomonlama {
  const ulush = ish.hajm / (ish.q.hajm as number);
  const b = barglar(d, ish.q).map((x) => ({ kat: x.kat, trUsul: x.transport_usul, summa: x.summa == null ? null : kopN(x.summa, ulush, 2) }));
  return { bolim: razdelNomi(d, ish.q), summa: yigindi2Qatiy(b.map((x) => x.summa)), barglar: b };
}

/** SP tomoni: tanlangan usulda uning narxi. `birlik` usulida narx kiritilmagan bo'lsa summa null. */
export function spTomoni(d: Daraxt, ish: TanlanganIsh, usul: Usul, param: Param): Tomonlama {
  const q = ish.q;
  const bolim = razdelNomi(d, q);
  const ulush = ish.hajm / (q.hajm as number);
  const bolalar = avlodlar(d, q.id);
  const narxi = (n: number | null): number | null => {
    if (usul === 'foiz') return n;
    if (param.k == null || n == null) return null;
    return yaxlit2N(kopN(n, param.k, 6));
  };
  if (usul === 'birlik') {
    const n = yaxlit2N(ish.narx);
    const s = qatorSumma(ish.hajm, n);
    return { bolim, summa: s, barglar: [{ kat: bolalar.length ? 'ЧЕЛ' : q.kat, trUsul: bolalar.length ? null : q.transport_usul, summa: s }] };
  }
  const manba = bolalar.length ? bolalar : [q];
  const b = manba.map((c) => {
    const hajm = c === q ? ish.hajm : c.hajm != null ? kopN(c.hajm, ulush, 6) : c.norma != null ? kopN(c.norma, ish.hajm, 6) : null;
    return { kat: c.kat, trUsul: c.transport_usul, summa: qatorSumma(hajm, narxi(c.narx)) };
  });
  return { bolim, summa: yigindi2Qatiy(b.map((x) => x.summa)), barglar: b };
}

export const kesimi = (qismlar: Tomonlama[]): Kesim => kesimYigish(qismlar.flatMap((x) => x.barglar), (x) => x.kat, (x) => x.summa, undefined, (x) => x.trUsul);
/** Kelishilgan qatorlardan (server versiyasi) SP kesimi. */
export const versiyaKesimi = (qatorlar: Qator[]): Kesim => kesimYigish(
  qatorlar.flatMap((q): Array<Pick<Qator, 'kat' | 'transport_usul' | 'summa'>> => (q.bolalar.length ? q.bolalar : [q])), (x) => x.kat, (x) => x.summa, undefined, (x) => x.transport_usul);
export const versiyaDirekt = (qatorlar: Qator[]): number | null => yigindi2Qatiy(qatorlar.map((q) => q.summa));
export const spUstamali = (kesim: Kesim, usul: Usul, param: Param, qqs: number): UstamaNatija => ustamaliHisobla(kesim, spKoeflari(usul, param, qqs));

export type Jamlanma = { direkt: number | null; ustamali: number | null; qqsBilan: number | null };
export function jamla(qismlar: Tomonlama[], u: UstamaNatija | null): Jamlanma {
  const direkt = yigindi2Qatiy(qismlar.map((x) => x.summa));
  const tola = direkt != null;
  return { direkt, ustamali: tola ? u?.ustamali ?? null : null, qqsBilan: tola ? u?.ndsBilan ?? null : null };
}
export type Marja = { bp: Jamlanma; sp: Jamlanma; marja: number | null; marjaDirekt: number | null; foiz: number | null };
export function marjaHisobi(bp: Jamlanma, sp: Jamlanma): Marja {
  const marja = ayirma2(bp.ustamali, sp.ustamali);
  return { bp, sp, marja, marjaDirekt: ayirma2(bp.direkt, sp.direkt), foiz: marja != null && bp.ustamali ? (marja / bp.ustamali) * 100 : null };
}

/** Razdellar bo'yicha guruhlash (tartib saqlanadi). */
export function razdellarga<T extends { bolim: string | null }>(a: T[]): Array<{ bolim: string | null; qismlar: T[] }> {
  const m = new Map<string | null, T[]>();
  for (const x of a) { const g = m.get(x.bolim); if (g) g.push(x); else m.set(x.bolim, [x]); }
  return [...m].map(([bolim, qismlar]) => ({ bolim, qismlar }));
}

/**
 * «Sizga qoladi (marja)» — bosh pudratchining YAGONA ta'rifi (ustamali, QQS siz): smeta puli ustama bilan − subpudrat narxi.
 * Kelishuv oynasi ham, doska ham shuni chaqiradi. Smeta o'zgarib qator topilmasa — null.
 */
export function kelishuvMarjasi(d: Daraxt, v: Versiya, usul: Usul, qqs: number, ustamaHisobla: (k: Kesim) => UstamaNatija | null): Marja | null {
  const ishlar = v.qatorlar.flatMap((q) => {
    const s = d.id.get(q.qator_id);
    return s && q.hajm != null && (s.hajm ?? 0) > 0 ? [{ q: s, hajm: q.hajm, narx: null }] : [];
  });
  if (ishlar.length !== v.qatorlar.length) return null;
  const bp = ishlar.map((i) => bpTomoni(d, i));
  const u = spUstamali(versiyaKesimi(v.qatorlar), usul, v.param, qqs);
  const direkt = versiyaDirekt(v.qatorlar);
  return marjaHisobi(jamla(bp, ustamaHisobla(kesimi(bp))), { direkt, ustamali: direkt == null ? null : u.ustamali, qqsBilan: null });
}

/**
 * Foiz usuli subpudratchiga smeta narxi va foizni ko'rsatmasligi uchun tayyor birlik narxga aylantiriladi (QQS siz, 2 xona).
 * Narx chiqmasa (smetada narx yo'q) — null: taklif yuborilmaydi.
 */
export function foizdanBirlikNarx(d: Daraxt, q: Qd, hajm: number, param: Param, ustamaHisobla: (k: Kesim) => UstamaNatija): number | null {
  const bp = bpTomoni(d, { q, hajm, narx: null });
  if (bp.direkt == null) return null;
  const u = ustamaHisobla(kesimi([bp]));
  return u.ustamali == null || !(hajm > 0) ? null : yaxlit2N(u.ustamali / hajm);
}
