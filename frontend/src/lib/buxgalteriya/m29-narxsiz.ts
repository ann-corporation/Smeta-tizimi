/**
 * M-29 narxli sarf -> daftar 2010 (ADR_BUXGALTERIYA_DAFTAR §2.4, bo'lak S2). Toza TS (UI matni t() orqali).
 * Qoida: baho topilmagan sarf provodka BERMAYDI va 0 deb sanalmaydi — foydalanuvchiga ogohlantirish sifatida ko'rsatiladi.
 */
import { t } from '../../i18n/til';
import type { M29Narxsiz } from '../../api/t2-bux-hisob';

const SABAB_NOM: Record<string, () => string> = {
  qoida_yoq: () => t('M-29 sarf qoidasi (m29.sarf) o‘chirilgan'),
  dt_kt_bir_xil: () => t('M-29 sarf qoidasida Dt va Kt bir xil'),
  ombor_kirim_ochirilgan: () => t('Ombor kirimi qoidasi (xarid.ombor) o‘chirilgan'),
  ombor_kirim_2010: () => t('Ombor kirimi to‘g‘ridan-to‘g‘ri 2010 ga yozilmoqda'),
  xarajat_mat_yoqilgan: () => t('Xarajat МАТ qoidasi (xarajat.mat) yoqilgan'),
};
export const m29SababNom = (s: string): string => (SABAB_NOM[s] ?? (() => s))();

export type M29Banner = { tur: 'ogoh' | 'xato'; matn: string };

/** Jurnal tepasidagi ogohlantirishlar: qoida o'chirilgan sababi (M-29 sarf 2010 ga tushmayapti) va narxsiz sarf soni. Hech narsa yo'q bo'lsa — bo'sh ro'yxat. */
export function m29Bannerlar(d: M29Narxsiz | null): M29Banner[] {
  if (!d) return [];
  const r: M29Banner[] = [];
  if (!d.qoida.yoqilgan && d.jami.m29_qator > 0 && d.qoida.sabab) {
    r.push({ tur: 'xato', matn: t('M-29 sarfi 2010 ga yozilmayapti: {sabab}. Material tannarxi ikki marta sanalmasligi uchun shunday qilingan.', { sabab: m29SababNom(d.qoida.sabab) }) });
  }
  if (d.qoida.yoqilgan && d.jami.narxsiz_qator > 0) {
    r.push({ tur: 'ogoh', matn: t('{n} ta M-29 sarf qatorining narxi topilmadi — ular 2010 ga tushmadi (0 deb sanalmaydi). Ombor prixodiga narx kiriting.', { n: d.jami.narxsiz_qator }) });
  }
  if (d.qoida.yoqilgan && d.qoida.ogohlantirish.includes('ombor_hisobi_mos_emas')) {
    r.push({ tur: 'ogoh', matn: t('M-29 sarf Kt hisobi ombor kirimi Dt hisobi bilan mos emas — zaxira hisobi muvozanatdan chiqadi (T).') });
  }
  return r;
}
