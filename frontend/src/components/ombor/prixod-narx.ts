import { t } from '../../i18n/til';
import type { OmborJoriyNarx } from '../../api/t2-ombor';

/** NARX-DINAMIKA-F2: prixod formasi uchun sof yordamchilar (QQS holati yorliqlari, «oxirgi ma'lum narx» matni). QQS bu yerda hisoblanmaydi. */
export type Nds = 'nds_siz' | 'nds_bilan' | 'nomalum';

export const ndsYorliq = (h: Nds): string => (h === 'nds_siz' ? t('QQS siz') : h === 'nds_bilan' ? t('QQS bilan') : t('QQS noma‘lum'));

const manbaYorliq = (tur: string | null | undefined): string => {
  switch (tur) {
    case 'prixod': return t('kirim (haqiqiy xarid)');
    case 'faktura': return t('faktura (haqiqiy xarid)');
    case 'kp': return t('tijorat taklifi');
    case 'katalog_nashr': return t('katalog nashri');
    case 'protokol': return t('narx protokoli');
    case 'qol': return t('qo‘lda kiritilgan');
    case 'indeks': return t('indeks bahosi');
    default: return t('manba noma‘lum');
  }
};

/** «Oxirgi ma'lum narx: 1 200 000 / tn · kirim (haqiqiy xarid) · 2026-12-01 · QQS siz». Noma'lum bo'lsa — 0 emas, «noma'lum». */
export function joriyNarxQatori(j: OmborJoriyNarx, birlik: string, pul: (v: number | null | undefined) => string): string {
  if (j.narx == null) return `${t('Oxirgi ma‘lum narx')}: ${t('noma‘lum')}`;
  const qqs = j.nds_holati === 'nomalum' ? t('QQS holati noma‘lum') : t('QQS siz');
  return [`${t('Oxirgi ma‘lum narx')}: ${pul(j.narx)} / ${birlik}`, manbaYorliq(j.manba_tur), j.sana ?? null, qqs, j.taxminiy ? t('taxminiy') : null].filter(Boolean).join(' · ');
}
