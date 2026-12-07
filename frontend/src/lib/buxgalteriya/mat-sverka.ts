/**
 * MAT sverka (ADR_BUXGALTERIYA_DAFTAR §3.2): A = buxgalteriya MAT, B = ombor prixodi MAT, farq = A − B.
 * Toza TS (UI matni t() orqali). Qoida: noma'lum (null) hech qachon 0 ga aylantirilmaydi; farq faqat serverdan keladi (bu yerda hisoblanmaydi).
 */
import { t } from '../../i18n/til';
import type { MatHolat } from '../../api/t2-bux-hisob';

export const MAT_HOLAT_NOM: Record<MatHolat, () => string> = {
  mos: () => t('Mos'),
  a_kop: () => t('A ko‘p (buxgalteriya > ombor)'),
  b_kop: () => t('B ko‘p (ombor > buxgalteriya)'),
  bir_tomon_yoq: () => t('Bir tomon yo‘q'),
  narxsiz: () => t('Narxsiz prixod bor'),
  malumot_yoq: () => t('Ma‘lumot yo‘q'),
  materialsiz: () => t('Materialsiz xarajat'),
};

const SABAB_NOM: Record<string, () => string> = {
  A_yoq: () => t('Buxgalteriya (A) summasi yo‘q'),
  A_material_yoq: () => t('A material kesimiga ega emas'),
  B_yoq: () => t('Ombor prixodi (B) yo‘q'),
  narxsiz: () => t('Narxsiz prixod bor — B to‘liq emas'),
  materialsiz_chelak: () => t('Materialga bo‘linmagan xarajat'),
};

export const matHolatNom = (h: MatHolat | string): string => (MAT_HOLAT_NOM[h as MatHolat] ?? (() => h))();
export const matSababNom = (s: string): string => (SABAB_NOM[s] ?? (() => s))();

/** Rang sinfi: mos — yashil, A/B ko'p — sariq/qizil, bir tomon yo'q — kulrang-qizil, narxsiz — sariq. */
export function matHolatSinf(h: MatHolat | string): string {
  switch (h) {
    case 'mos': return 'border-ok/50 bg-ok/10 text-ok';
    case 'a_kop': return 'border-warn/50 bg-warn/10 text-warn';
    case 'b_kop': return 'border-danger/50 bg-danger/10 text-danger';
    case 'narxsiz': return 'border-warn/50 bg-warn/10 text-warn';
    case 'bir_tomon_yoq': return 'border-danger/40 bg-danger/5 text-danger';
    default: return 'border-border bg-surface text-text-mute';
  }
}

/** Davr (YYYY-MM-DD) tekshiruvi: dan <= gacha. */
export const davrTogri = (dan: string, gacha: string): boolean => !dan || !gacha || dan <= gacha;
