/**
 * TENDER puli: egasi qoidasi — asosiy raqam QQS BILAN (12 %), yonida QQS siz; noma'lum — null («kiritilmagan»), 0 emas.
 * Narxlar bazada NDS siz saqlanadi. Hisob-kitob YAGONA yadrodan (`hisob-yadro`): yangi yaxlitlash/QQS formulasi yozilmaydi.
 */
import { ayirma2, NDS_SUKUT_FOIZ, ndsFoizTozala, qatorSumma, qqsAjrat2, qqsBilan, qqsOshir2, qqsSumma, yaxlit2, yaxlit2N, yigindi2Qatiy } from '../hisob-yadro';

export const TENDER_QQS_SUKUT = NDS_SUKUT_FOIZ;
/** Qator summasi (NDS siz) = ROUND(miqdor × narx, 2); biri noma'lum — null. Yagona yadrodan. */
export { qatorSumma };

export type PulJuft = { qqsBilan: number | null; qqsSiz: number | null; qqs: number | null; foiz: number | null };

/** NDS siz summa + stavkadan [QQS bilan (asosiy), QQS siz, QQS summasi]. Stavka berilmasa tender sukuti (12) EMAS — noma'lum. */
export function pulJuft(qqsSizSumma: number | null | undefined, foiz: number | null | undefined): PulJuft {
  const f = ndsFoizTozala(foiz);
  const siz = yaxlit2N(qqsSizSumma);
  return { qqsBilan: f == null ? null : qqsBilan(siz, f), qqsSiz: siz, qqs: f == null ? null : qqsSumma(siz, f), foiz: f };
}

/** `narxQqsBilan` — narx QQS bilan kelishilgan bo'lsa aynan o'sha narx (bazada `narx_qqs_bilan`); null — narx QQSsiz kelishilgan. */
export type KelishuvQatori = { miqdor: number | null; narx: number | null; narxQqsBilan?: number | null };
/** Hamma qator QQS bilan kelishilganmi (bitta taklif va buyurtmada usul bitta: baza aralashtirmaydi). */
export const qqsliKelishuv = (qatorlar: readonly KelishuvQatori[]): boolean => qatorlar.length > 0 && qatorlar.every((x) => x.narxQqsBilan != null);
/** Hujjat ustunida ko'rinadigan narx va summa: kelishilgan usulda. */
export const kelishuvQatorSumma = (x: KelishuvQatori, qqsli: boolean): number | null => qatorSumma(x.miqdor, qqsli ? x.narxQqsBilan : x.narx);

/**
 * Taklif, hisob va qarz ko'rinishining YAGONA jami. QQS bilan kelishilgan: jami = yig'indi ROUND(miqdor × narx, 2), QQSsiz va QQS qismi shu jamidan ajratiladi
 * (25 × 1 150 000 = 28 750 000,00); baza qarzni ham aynan shunday yozadi (20270303134000). QQSsiz kelishilgan: avvalgi pulJuft.
 */
export function kelishuvJuft(qatorlar: readonly KelishuvQatori[], foiz: number | null | undefined): PulJuft {
  const qqsli = qqsliKelishuv(qatorlar);
  const jami = yigindi2Qatiy(qatorlar.map((x) => kelishuvQatorSumma(x, qqsli)));
  if (!qqsli) return pulJuft(jami, foiz);
  const f = ndsFoizTozala(foiz);
  const siz = jami == null || f == null ? null : qqsAjrat2(jami, f);
  return { qqsBilan: jami, qqsSiz: siz, qqs: jami == null || siz == null ? null : ayirma2(jami, siz), foiz: f };
}

/** Yozilgan birlik narxidan taklif qatori: QQSsiz narx doim, QQS bilan kelishilgan bo'lsa o'sha narx ham (server ikkalasi mosligini tekshiradi). */
export const taklifNarxi = (yozilgan: number, qqsli: boolean, foiz: number | null): { narx: number; narx_qqs_bilan?: number } =>
  (qqsli && foiz != null ? { narx: qqsAjrat2(yozilgan, foiz), narx_qqs_bilan: yaxlit2(yozilgan) } : { narx: yozilgan });
/** Usul almashganda yozib qo'yilgan narx ham o'giriladi: raqam ma'nosi jim o'zgarmaydi. */
export const narxniOgir = (narx: number, qqsligaMi: boolean, foiz: number): number => (qqsligaMi ? qqsOshir2(narx, foiz) : qqsAjrat2(narx, foiz));

/** Ikki juftning yig'indisi (tovar + yetkazish); biri noma'lum — o'sha ustun noma'lum. */
export const juftQosh = (a: PulJuft, b: PulJuft): PulJuft => ({ qqsBilan: yigindi2Qatiy([a.qqsBilan, b.qqsBilan]), qqsSiz: yigindi2Qatiy([a.qqsSiz, b.qqsSiz]), qqs: yigindi2Qatiy([a.qqs, b.qqs]), foiz: a.foiz });

/** Byudjetga nisbatan tejam, ikkalasi QQS bilan. Biri noma'lum — null (0 emas). Musbat = tejam, manfiy = oshib ketdi. */
export function tejam(byudjetQqsBilan: number | null | undefined, golibQqsBilan: number | null | undefined): { summa: number; foiz: number | null } | null {
  if (byudjetQqsBilan == null || golibQqsBilan == null || !Number.isFinite(byudjetQqsBilan) || !Number.isFinite(golibQqsBilan)) return null;
  const summa = yaxlit2(byudjetQqsBilan - golibQqsBilan);
  return { summa, foiz: byudjetQqsBilan > 0 ? yaxlit2((summa / byudjetQqsBilan) * 100) : null };
}
