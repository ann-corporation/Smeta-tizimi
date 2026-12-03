/**
 * QQS / ESF holati uchun toza hisob (DOM/tarmoq yo'q). S7.
 * Qoida (T — buxgalter tasdiqlasin): 2026-01-01 dan har ESF xavf darajasi oladi; YUQORI xavfli ESF bo'yicha kiruvchi QQS faqat to'langandan keyin hisobga olinadi.
 * null = noma'lum (0 emas): xavfi kiritilmagan ESF «past» emas, alohida «xavf noma'lum» holatida turadi.
 * Pul — faqat `lib/hisob-yadro` orqali. Didox/Soliq integratsiyasi yo'q: ma'lumot qo'lda yoki kelajakdagi webhook orqali kiradi.
 */
import { yaxlit2 } from '../hisob-yadro';
import type { BuxQqsHolat, EsfHolat, EsfXavf, QqsHolat } from '../../api/t2-bux-hisob';

export const QQS_HOLATLAR: ReadonlyArray<QqsHolat> = ['tan_olingan', 'tolov_kutilmoqda', 'xavf_nomalum', 'esf_kutilmoqda', 'esf_rad', 'esf_yoq', 'qqs_yoq'];

/** Server tasnifining aynan nusxasi (SQL: t2_bux_qqs_holat_v1) — UI oldindan ko'rsatish va testlar uchun. */
export function kiruvchiQqsHolati(a: { nds: number; esfHolat: EsfHolat | null; esfXavf: EsfXavf | null; tolanganSana: string | null }, gacha: string): QqsHolat {
  if (a.nds === 0) return 'qqs_yoq';
  if (a.esfHolat == null) return 'esf_yoq';
  if (a.esfHolat === 'rad') return 'esf_rad';
  if (a.esfHolat === 'kutilmoqda') return 'esf_kutilmoqda';
  if (a.esfXavf == null) return 'xavf_nomalum';
  if (a.esfXavf === 'past' || a.esfXavf === 'orta') return 'tan_olingan';
  return a.tolanganSana != null && a.tolanganSana <= gacha ? 'tan_olingan' : 'tolov_kutilmoqda';
}

/** Holat nomi va izohi (kalitlar t() lugʻatida). */
export const QQS_HOLAT_NOM: Record<QqsHolat, { nom: string; izoh: string; ogohlantirish: boolean }> = {
  tan_olingan: { nom: 'Hisobga olinadi', izoh: 'ESF qabul qilingan va xavf past/o‘rta yoki yuqori xavfli ESF to‘langan.', ogohlantirish: false },
  tolov_kutilmoqda: { nom: 'To‘lov kutilmoqda', izoh: 'Yuqori xavfli ESF: kiruvchi QQS faqat to‘langandan keyin hisobga olinadi.', ogohlantirish: true },
  xavf_nomalum: { nom: 'Xavf noma‘lum', izoh: 'ESF qabul qilingan, lekin xavf darajasi kiritilmagan. Noma‘lum — «past» emas: hisobga olinmaydi.', ogohlantirish: true },
  esf_kutilmoqda: { nom: 'ESF kutilmoqda', izoh: 'ESF hali qabul qilinmagan: QQS hisobga olinmaydi.', ogohlantirish: true },
  esf_rad: { nom: 'ESF rad etilgan', izoh: 'Rad etilgan ESF bo‘yicha QQS hisobga olinmaydi.', ogohlantirish: true },
  esf_yoq: { nom: 'ESF kiritilmagan', izoh: 'Hujjat bo‘yicha ESF holati kiritilmagan: QQS hisobga olinmaydi.', ogohlantirish: true },
  qqs_yoq: { nom: 'QQS yo‘q', izoh: 'QQS summasi nol (masalan, QQS to‘lamaydigan kontragent).', ogohlantirish: false },
};

export type DeklaratsiyaKiritish = { chiqarilgan: number | null; kirish: number | null };
export type DeklaratsiyaTekshiruv = {
  /** Sotuv reyestri − deklaratsiyadagi chiqarilgan QQS (null = deklaratsiya summasi kiritilmagan). */
  chiqarilganFarq: number | null;
  /** Hisobga olinadigan kiruvchi QQS − deklaratsiyadagi kiruvchi QQS (null = kiritilmagan). */
  kirishFarq: number | null;
  mos: boolean | null;
};

/** QQS reyestri ↔ deklaratsiya yig'indisi. Kiritilmagan summa = tekshirilmagan (null), 0 emas. Kiruvchi QQS faqat «hisobga olinadi» qismi bilan solishtiriladi. */
export function deklaratsiyaTekshir(h: Pick<BuxQqsHolat, 'sotuv_nds_reyestr' | 'xarid_jami'>, d: DeklaratsiyaKiritish): DeklaratsiyaTekshiruv {
  const tan = h.xarid_jami.tan_olingan?.nds ?? 0;
  const chiqarilganFarq = d.chiqarilgan == null ? null : yaxlit2(h.sotuv_nds_reyestr - d.chiqarilgan);
  const kirishFarq = d.kirish == null ? null : yaxlit2(tan - d.kirish);
  const mos = chiqarilganFarq == null && kirishFarq == null ? null : chiqarilganFarq !== 0 && chiqarilganFarq != null ? false : kirishFarq !== 0 && kirishFarq != null ? false : true;
  return { chiqarilganFarq, kirishFarq, mos };
}

/** Hisobga olinmagan (e'tibor talab) kiruvchi QQS yig'indisi va soni: tan_olingan/qqs_yoq dan boshqa hamma holat. */
export function eTiborTalab(h: Pick<BuxQqsHolat, 'xarid_jami'>): { soni: number; nds: number } {
  let soni = 0; let nds = 0;
  for (const k of QQS_HOLATLAR) {
    if (!QQS_HOLAT_NOM[k].ogohlantirish) continue;
    const j = h.xarid_jami[k]; if (!j) continue;
    soni += j.soni; nds += j.nds;
  }
  return { soni, nds: yaxlit2(nds) };
}
