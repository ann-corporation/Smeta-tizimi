/**
 * Obyekt foyda/zarar daftardan (ADR_BUXGALTERIYA_DAFTAR §3.2, yo'l xaritasi S4).
 * Toza TS (UI matni t() orqali). Qoida: noma'lum (null) hech qachon 0 ga aylantirilmaydi; foyda_A / foyda_B faqat serverdan keladi (bu yerda hisoblanmaydi).
 */
import { t } from '../../i18n/til';

const SABAB_NOM: Record<string, () => string> = {
  daromad_yoq: () => t('Daromad (9010) yozuvi yo‘q'),
  xarajat_2010_yoq: () => t('Daftarda 2010 xarajat yo‘q (МАТ dan tashqari)'),
  A_yoq: () => t('Buxgalteriya MAT (A) summasi yo‘q'),
  B_yoq: () => t('Ombor prixodi MAT (B) yo‘q'),
  narxsiz: () => t('Narxsiz prixod bor — B to‘liq emas'),
  ustama_taqsimlanmagan: () => t('Ustama hali taqsimlanmagan'),
};
export const pnlSababNom = (s: string): string => (SABAB_NOM[s] ?? (() => s))();

const KAT_NOM: Record<string, () => string> = {
  'ЧЕЛ': () => t('Mehnat (ЧЕЛ)'), 'МАШ': () => t('Mexanizm (МАШ)'), 'МАТ': () => t('Material (МАТ), daftar 2010'), 'ОБ': () => t('Uskuna (ОБ)'),
  SUB: () => t('Subpudrat (SUB)'), OTK: () => t('O‘tkazma (OTK)'), NAK: () => t('Ustama (NAK)'), NOMALUM: () => t('Kategoriyasiz'),
};
export const pnlKatNom = (k: string): string => (KAT_NOM[k] ?? (() => k))();

/** Foyda ranggi: plyus — yashil, minus — qizil, noma'lum — kulrang. */
export function pnlFoydaSinf(v: number | null | undefined): string {
  if (v == null) return 'text-text-mute';
  return v >= 0 ? 'text-ok' : 'text-danger';
}

/** MAT kategoriyasi drill-down uchun alohida ekranga (MAT sverka) yo'naltiriladi; boshqalari provodkalar ro'yxatiga. */
export const pnlMatKat = (k: string): boolean => k === 'МАТ';
