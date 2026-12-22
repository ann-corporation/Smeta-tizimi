/**
 * ESF kanonik hujjati uchun QAT'IY validator (toza funksiya). Hech narsa tuzatmaydi va to'ldirmaydi — faqat xato ro'yxati.
 *  - 'chiquvchi' (biz chiqaradigan ESF): IKPU (17 raqam), o'lchov kodi va aniq birlik narxi majburiy.
 *  - 'kiruvchi' (yetkazuvchidan kelgan ESF): kodlar majburiy emas, lekin arifmetika va rekvizitlar bir xil qat'iy.
 * Arifmetika butun tiyinda: NDS siz + QQS = NDS bilan AYNAN; jami = qatorlar yig'indisi AYNAN;
 * QQS = ROUND(NDS siz × stavka / 100, 2) (hisob-yadro `qqsSumma`) ±1 tiyin (qator yaxlitlash farqi uchun).
 */
import { NDS_SUKUT_FOIZ, qqsSumma } from '../hisob-yadro';
import { esfSana, somTiyin, tiyinSom, type EsfHujjat } from './esf-hujjat';
import { stirYaroqli } from './esf-tayyorlash';

export type EsfRejim = 'chiquvchi' | 'kiruvchi';
export type EsfXatoKod =
  | 'VERSIYA' | 'RAQAM_YOQ' | 'SANA_XATO' | 'SHARTNOMA_YOQ' | 'STIR_XATO' | 'BIR_XIL_STIR' | 'QATOR_YOQ' | 'QATOR_KOP'
  | 'NOM_YOQ' | 'IKPU_YOQ' | 'IKPU_XATO' | 'BIRLIK_YOQ' | 'MIQDOR_XATO' | 'NARX_YOQ' | 'NARX_MOS_EMAS'
  | 'SUMMA_YOQ' | 'SUMMA_MANFIY' | 'SUMMA_MOS_EMAS' | 'QQS_STAVKA_NOMALUM' | 'QQS_STAVKA_MOS_EMAS' | 'JAMI_MOS_EMAS' | 'TARTIB_XATO';
export interface EsfXato { kod: EsfXatoKod; joy: string }
export interface EsfValidatsiya { ok: boolean; xatolar: EsfXato[] }

/** Ruxsat etilgan QQS stavkalari: 0 (QQS siz / imtiyoz) va qonuniy sukut stavka (hisob-yadro). */
export const ESF_QQS_STAVKALAR: ReadonlyArray<number> = [0, NDS_SUKUT_FOIZ];
export const ESF_QATOR_CHEGARA = 1000;
const IKPU = /^\d{17}$/;
const bor = (v: string | null | undefined) => typeof v === 'string' && v.trim() !== '';
const butun = (v: number | null): v is number => v != null && Number.isSafeInteger(v);

export function esfValidatsiya(h: EsfHujjat, rejim: EsfRejim = 'chiquvchi'): EsfValidatsiya {
  const x: EsfXato[] = [];
  const xato = (kod: EsfXatoKod, joy: string) => x.push({ kod, joy });
  if (h?.versiya !== 'qurai-esf-v1') return { ok: false, xatolar: [{ kod: 'VERSIYA', joy: 'versiya' }] };

  if (!bor(h.hujjat.raqam) || (h.hujjat.raqam as string).length > 64) xato('RAQAM_YOQ', 'hujjat.raqam');
  if (esfSana(h.hujjat.sana) !== h.hujjat.sana || h.hujjat.sana == null) xato('SANA_XATO', 'hujjat.sana');
  if (!bor(h.shartnoma.raqam)) xato('SHARTNOMA_YOQ', 'shartnoma.raqam');
  if (h.shartnoma.sana == null || esfSana(h.shartnoma.sana) !== h.shartnoma.sana) xato('SANA_XATO', 'shartnoma.sana');
  if (!stirYaroqli(h.sotuvchi.stir)) xato('STIR_XATO', 'sotuvchi.stir');
  if (!stirYaroqli(h.xaridor.stir)) xato('STIR_XATO', 'xaridor.stir');
  if (bor(h.sotuvchi.stir) && h.sotuvchi.stir === h.xaridor.stir) xato('BIR_XIL_STIR', 'xaridor.stir');

  if (!Array.isArray(h.qatorlar) || h.qatorlar.length === 0) { xato('QATOR_YOQ', 'qatorlar'); return { ok: false, xatolar: x }; }
  if (h.qatorlar.length > ESF_QATOR_CHEGARA) xato('QATOR_KOP', 'qatorlar');

  h.qatorlar.forEach((q, i) => {
    const p = `qatorlar[${i}]`;
    if (q.tartib !== i + 1) xato('TARTIB_XATO', `${p}.tartib`);
    if (!bor(q.nom)) xato('NOM_YOQ', `${p}.nom`);
    if (!bor(q.ikpu)) { if (rejim === 'chiquvchi') xato('IKPU_YOQ', `${p}.ikpu`); }
    else if (!IKPU.test(q.ikpu as string)) xato('IKPU_XATO', `${p}.ikpu`);
    if (!bor(q.birlikKodi) && rejim === 'chiquvchi') xato('BIRLIK_YOQ', `${p}.birlikKodi`);
    if (q.miqdor == null || !Number.isFinite(q.miqdor) || q.miqdor <= 0) xato('MIQDOR_XATO', `${p}.miqdor`);

    const net = q.summaNdsizTiyin, qqs = q.qqsTiyin, bilan = q.summaNdsBilanTiyin;
    if (!butun(net) || !butun(qqs) || !butun(bilan)) { xato('SUMMA_YOQ', `${p}.summa`); return; }
    if (net < 0 || qqs < 0 || bilan < 0) xato('SUMMA_MANFIY', `${p}.summa`);
    if (net + qqs !== bilan) xato('SUMMA_MOS_EMAS', `${p}.summa`);

    if (q.qqsFoiz == null || !ESF_QQS_STAVKALAR.includes(q.qqsFoiz)) xato('QQS_STAVKA_NOMALUM', `${p}.qqsFoiz`);
    else {
      const kutilgan = somTiyin(qqsSumma(tiyinSom(net), q.qqsFoiz));
      if (kutilgan == null || Math.abs(kutilgan - qqs) > 1) xato('QQS_STAVKA_MOS_EMAS', `${p}.qqs`);
    }

    if (q.narxTiyin == null) { if (rejim === 'chiquvchi') xato('NARX_YOQ', `${p}.narx`); }
    else if (q.miqdor != null && Number.isInteger(q.miqdor) && q.narxTiyin * q.miqdor !== net) xato('NARX_MOS_EMAS', `${p}.narx`);
  });

  const yig = (f: (q: EsfHujjat['qatorlar'][number]) => number | null) => {
    const v = h.qatorlar.map(f);
    return v.every(butun) ? v.reduce<number>((s, n) => s + (n as number), 0) : null;
  };
  const tekJ = (joy: string, jami: number | null, hisob: number | null) => { if (!butun(jami) || hisob == null || jami !== hisob) xato('JAMI_MOS_EMAS', joy); };
  tekJ('jami.summaNdsiz', h.jami.summaNdsizTiyin, yig((q) => q.summaNdsizTiyin));
  tekJ('jami.qqs', h.jami.qqsTiyin, yig((q) => q.qqsTiyin));
  tekJ('jami.summaNdsBilan', h.jami.summaNdsBilanTiyin, yig((q) => q.summaNdsBilanTiyin));
  return { ok: x.length === 0, xatolar: x };
}

/** Xato kodining odam tilidagi nomi (UI t() orqali tarjima qiladi). */
export const ESF_XATO_NOMI: Record<EsfXatoKod, string> = {
  VERSIYA: 'Hujjat versiyasi tanilmadi', RAQAM_YOQ: 'ESF raqami yo‘q', SANA_XATO: 'Sana yo‘q yoki noto‘g‘ri', SHARTNOMA_YOQ: 'Shartnoma raqami yo‘q',
  STIR_XATO: 'STIR 9 yoki 14 raqam bo‘lishi kerak', BIR_XIL_STIR: 'Sotuvchi va xaridor STIR bir xil', QATOR_YOQ: 'Qator yo‘q', QATOR_KOP: 'Qatorlar juda ko‘p',
  NOM_YOQ: 'Qator nomi yo‘q', IKPU_YOQ: 'IKPU kodi yo‘q', IKPU_XATO: 'IKPU 17 raqam bo‘lishi kerak', BIRLIK_YOQ: 'O‘lchov birligi kodi yo‘q',
  MIQDOR_XATO: 'Miqdor musbat son bo‘lishi kerak', NARX_YOQ: 'Birlik narxi aniqlanmadi', NARX_MOS_EMAS: 'Narx × miqdor summaga teng emas',
  SUMMA_YOQ: 'Summa noma’lum yoki tiyindan mayda', SUMMA_MANFIY: 'Summa manfiy', SUMMA_MOS_EMAS: 'NDS siz + QQS ≠ NDS bilan',
  QQS_STAVKA_NOMALUM: 'QQS stavkasi noma’lum yoki ruxsat etilmagan', QQS_STAVKA_MOS_EMAS: 'QQS summasi stavkaga mos emas',
  JAMI_MOS_EMAS: 'Jami qatorlar yig‘indisiga teng emas', TARTIB_XATO: 'Qator tartib raqami noto‘g‘ri',
};
