/**
 * «Hujjat izi» (egasi 22.12.2026): har amal hujjat qoldiradi. F-2 akt kartasidagi «Hujjatlar» bloki — shu aktga
 * (obyekt + oy) bog'liq rasmiy hujjatlar: qaysi biri bor, qaysi biri bir bosishda yasaladi, qaysi biri nega yo'q.
 * Sof funksiya: pul hisobi yo'q, yangi hujjat turi yo'q (reestr.ts dagi mavjud turlar); yasash — sahifadagi bilan
 * bir xil quruvchi (lib/oylik-hujjat/*), yuklab berish — faqat `hujjatTokenBilan`.
 */
import { t } from '../../i18n/til';

export type F2HujjatKalit = 'f2' | 'nakopitelniy' | 'm29' | 'forma3' | 'aosr';
export type F2HujjatHolat =
  /** Hujjat yozuvi aktning o'zida bor (fayl yoki qatorlar) — yuqoridagi «Ф-2 Excel» bilan olinadi. */
  | 'bor'
  /** Bir bosishda yasaladi (token bilan). */
  | 'yasash'
  /** Boshqa sahifada yasaladi (havola). */
  | 'havola'
  /** Hozir yasab bo'lmaydi — sabab ko'rsatiladi. */
  | 'yoq';

export type F2HujjatQator = { kalit: F2HujjatKalit; nom: string; holat: F2HujjatHolat; sabab: string | null; havola?: string };

export type F2HujjatKirish = {
  obyektId: number;
  akt: { id: number; oy: string | null; holat: string; raqam: string | null; qator_soni: number | null };
};

/** «YYYY-MM» yoki null (oy noma'lum — oylik hujjat yasalmaydi, 0/joriy oy deb taxmin qilinmaydi). */
export function aktOyi(oy: string | null | undefined): string | null {
  return oy && /^\d{4}-\d{2}/.test(oy) ? oy.slice(0, 7) : null;
}

/** Hujjatlar ro'yxati. Rasmiy nomlar ruscha (hujjat nomi), sabablar `t()` orqali. */
export function f2Hujjatlari(k: F2HujjatKirish): F2HujjatQator[] {
  const oy = aktOyi(k.akt.oy);
  const tasdiq = k.akt.holat === 'tasdiqlangan';
  const qatorBor = (k.akt.qator_soni ?? 0) > 0;
  const oylikSabab = !oy ? t('Akt oyi noma’lum — oylik hujjat yasalmaydi')
    : !tasdiq ? t('F2 hali tasdiqlanmagan — oylik hujjat tasdiqdan keyin yasaladi') : null;
  const q = (kalit: F2HujjatKalit, nom: string, holat: F2HujjatHolat, sabab: string | null, havola?: string): F2HujjatQator =>
    (havola ? { kalit, nom, holat, sabab, havola } : { kalit, nom, holat, sabab });
  return [
    q('f2', 'Ф-2 (акт выполненных работ)', qatorBor ? 'bor' : 'yoq', qatorBor ? null : t('Aktda qator tafsiloti yo‘q')),
    q('nakopitelniy', 'Накопительная ведомость', oylikSabab ? 'yoq' : 'yasash', oylikSabab),
    q('m29', 'М-29 (расход материалов)', oylikSabab ? 'yoq' : 'yasash', oylikSabab),
    oy && tasdiq
      ? q('forma3', 'Форма 3 (справка о стоимости)', 'havola', null, `/admin/nakopitelniy?obyekt=${k.obyektId}&davr=${encodeURIComponent(k.akt.oy ?? oy)}&f3=1`)
      : q('forma3', 'Форма 3 (справка о стоимости)', 'yoq', oylikSabab),
    q('aosr', 'АОСР (акт скрытых работ)', 'havola', null, `/admin/aosr?obyekt=${k.obyektId}${oy ? `&davr=${oy}` : ''}`),
  ];
}

/** Sanoq: jami / bor yoki yasaladigan / yo'q (blok sarlavhasi uchun). */
export function f2HujjatSanoq(qs: readonly F2HujjatQator[]): { jami: number; tayyor: number; yoq: number } {
  const yoq = qs.filter((x) => x.holat === 'yoq').length;
  return { jami: qs.length, tayyor: qs.length - yoq, yoq };
}
