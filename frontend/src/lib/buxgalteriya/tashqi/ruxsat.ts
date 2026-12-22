/**
 * Tashqi eksport: ruxsat va token qarori.
 *  - Ko'rish: faqat moliyaviy ma'lumotni allaqachon o'qiy oladigan rollar (`accounting.read` / `financial.read`); server ham har o'qishda
 *    `accounting.read` ni tekshiradi. Eksport yangi ma'lumot ochmaydi: jurnal, to'lov, QQS reestri, kontragent — Buxgalteriya sahifasida
 *    ko'rinadiganning o'zi. Obyekt foyda/zarari, tannarx tahlili, ustama foizi EKSPORTGA KIRMAYDI.
 *  - Token: Excel hujjatlar mavjud yo'l (`hujjatTokenBilan`: hisoblangan formula kataklari bo'yicha) orqali. Matn/XML fayllarida formula katagi
 *    yo'q, ularning tarifi egasi qarorini kutmoqda — shuning uchun `MATN_FORMAT_TOKEN = null`: yuklash o'chiq, sababi ko'rsatiladi.
 *    Qaror kelganda: 'qator' qo'yiladi (token: har eksport qatori = bir birlik) yoki boshqa qoida yoziladi.
 */
export const KORISH_RUXSATLARI: ReadonlyArray<string> = ['accounting.read', 'financial.read'];

/** `perm` yo'q (eski sessiya/superadmin yo'li) — sahifaning o'zidagi qoida kabi: ruxsat berilgan, server baribir tekshiradi. */
export function eksportKorishRuxsati(perm: ReadonlyArray<string> | undefined | null): boolean {
  if (!perm) return true;
  return KORISH_RUXSATLARI.some((k) => perm.includes(k));
}

export type MatnTokenQoidasi = null | 'qator';
export const MATN_FORMAT_TOKEN: MatnTokenQoidasi = null;

export const HUJJAT_KALITLARI = { bank: 'BUX_EKSPORT_BANK', bux1c: 'BUX_EKSPORT_1C', soliq: 'BUX_EKSPORT_QQS' } as const;
