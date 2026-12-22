/**
 * Arifmetik nazorat: miqdor × narx = qator summasi; qatorlar yig'indisi = hujjat jami; QQS izchilligi.
 * Hujjatning O'Z raqamlari saqlanadi — bu yerda hech narsa «to'g'rilanmaydi», faqat farq summasi bilan ko'rsatiladi.
 * Noma'lum (null) qiymat nol deb olinmaydi: tekshiruv shu qator uchun o'tkazib yuboriladi va «to'liq emas» deyiladi.
 */
import { foiz2, kop2, qosh, yaxlit2 } from '../hisob-yadro';
import type { OqilganHujjat, OqilganQator } from './turlar';

export type FarqTuri = 'qator_summa' | 'nds_stavka' | 'nds_bilan' | 'jami_siz' | 'jami_nds' | 'jami_bilan';
/** farq = hujjatda yozilgan − kutilgan (hisoblangan). */
export type Farq = { tur: FarqTuri; kutilgan: number; hujjatda: number; farq: number };
export type Yetishmaydi = 'miqdor' | 'birlik' | 'narx';
export type QatorNazorat = { farqlar: Farq[]; yetishmaydi: Yetishmaydi[] };
export type HujjatNazorat = {
  qatorlar: QatorNazorat[]; hujjat: Farq[];
  /** Hujjat jami tekshirilmadi: hujjatda jami yo'q yoki biror qatorda summa noma'lum. */
  tekshirilmadi: FarqTuri[];
  toza: boolean;
};

/** So'm uchun 1 so'm yoki 0,01% (qaysi biri katta) — yaxlitlash shovqini farq hisoblanmaydi. */
export const chegara = (x: number) => Math.max(1, Math.abs(x) * 0.0001);
export const farqMi = (kutilgan: number, hujjatda: number) => Math.abs(hujjatda - kutilgan) > chegara(kutilgan);
const yaxlit = yaxlit2; // pul yaxlitlash faqat hisob-yadrodan
const mk = (tur: FarqTuri, kutilgan: number, hujjatda: number): Farq => ({ tur, kutilgan: yaxlit(kutilgan), hujjatda: yaxlit(hujjatda), farq: yaxlit(hujjatda - kutilgan) });

export function qatorNazorat(q: OqilganQator): QatorNazorat {
  const farqlar: Farq[] = [];
  const yetishmaydi: Yetishmaydi[] = [];
  if (q.miqdori == null) yetishmaydi.push('miqdor');
  if (!q.birligi) yetishmaydi.push('birlik');
  if (q.narxi == null) yetishmaydi.push('narx');
  if (q.miqdori != null && q.narxi != null && q.jamiNdsSiz != null && farqMi(kop2(q.miqdori, q.narxi), q.jamiNdsSiz)) farqlar.push(mk('qator_summa', kop2(q.miqdori, q.narxi), q.jamiNdsSiz));
  if (q.jamiNdsSiz != null && q.ndsStavkasi != null && q.ndsSummasi != null && farqMi(foiz2(q.jamiNdsSiz, q.ndsStavkasi), q.ndsSummasi)) farqlar.push(mk('nds_stavka', foiz2(q.jamiNdsSiz, q.ndsStavkasi), q.ndsSummasi));
  if (q.jamiNdsSiz != null && q.ndsSummasi != null && q.jamiNdsBilan != null && farqMi(qosh(q.jamiNdsSiz, q.ndsSummasi), q.jamiNdsBilan)) farqlar.push(mk('nds_bilan', qosh(q.jamiNdsSiz, q.ndsSummasi), q.jamiNdsBilan));
  return { farqlar, yetishmaydi };
}

/** Maydon bo'yicha yig'indi: biror qatorda null bo'lsa — yig'indi noma'lum (null). */
function yig(qatorlar: readonly OqilganQator[], k: 'jamiNdsSiz' | 'ndsSummasi' | 'jamiNdsBilan'): number | null {
  let s = 0;
  for (const q of qatorlar) { const v = q[k]; if (v == null) return null; s = qosh(s, v); }
  return s;
}

export function hujjatNazorat(h: OqilganHujjat): HujjatNazorat {
  const qatorlar = h.qatorlar.map(qatorNazorat);
  const hujjat: Farq[] = [];
  const tekshirilmadi: FarqTuri[] = [];
  const tekshir = (tur: FarqTuri, jami: number | null, k: 'jamiNdsSiz' | 'ndsSummasi' | 'jamiNdsBilan') => {
    const s = yig(h.qatorlar, k);
    if (jami == null || s == null) { tekshirilmadi.push(tur); return; }
    if (farqMi(s, jami)) hujjat.push(mk(tur, s, jami));
  };
  tekshir('jami_siz', h.jamiNdsSiz, 'jamiNdsSiz');
  tekshir('jami_nds', h.ndsSummasi, 'ndsSummasi');
  tekshir('jami_bilan', h.jamiNdsBilan, 'jamiNdsBilan');
  // Hujjat darajasida QQS izchilligi: siz + nds = bilan (uchalasi hujjatning o'zida bo'lsa).
  if (h.jamiNdsSiz != null && h.ndsSummasi != null && h.jamiNdsBilan != null && farqMi(qosh(h.jamiNdsSiz, h.ndsSummasi), h.jamiNdsBilan)) hujjat.push(mk('nds_bilan', qosh(h.jamiNdsSiz, h.ndsSummasi), h.jamiNdsBilan));
  const toza = hujjat.length === 0 && qatorlar.every((q) => q.farqlar.length === 0);
  return { qatorlar, hujjat, tekshirilmadi, toza };
}

/** Farq turi -> foydalanuvchi matni (t() bilan chaqiruvchida o'raladi). */
export const FARQ_MATNI: Readonly<Record<FarqTuri, string>> = {
  qator_summa: 'Miqdor × narx qator summasiga teng emas',
  nds_stavka: 'QQS summasi stavkaga mos emas',
  nds_bilan: 'QQS siz + QQS = QQS bilan emas',
  jami_siz: 'Qatorlar yig‘indisi hujjat jamiga (QQS siz) teng emas',
  jami_nds: 'Qatorlardagi QQS yig‘indisi hujjatdagi QQS ga teng emas',
  jami_bilan: 'Qatorlar yig‘indisi hujjat jamiga (QQS bilan) teng emas',
};
