/**
 * Ustama taqsimoti (ADR_BUXGALTERIYA_DAFTAR §2.6, S3): holat nomlari va ko'rik→tasdiq kaliti.
 * Toza TS (UI matni t() orqali). Qoida: noma'lum (null) hech qachon 0 ga aylantirilmaydi — server null + sabab qaytaradi.
 */
import { t } from '../../i18n/til';

export const USTAMA_HOLAT_NOM: Record<string, () => string> = {
  ko_rik: () => t('Ko‘rik'),
  yozildi: () => t('Yozildi'),
  ozgarish_yoq: () => t('O‘zgarish yo‘q'),
  yopiq_otkazildi: () => t('Yopiq oy — o‘tkazildi'),
  yopiq_ogohlantirish: () => t('Yopiq oy (qat‘iy blok o‘chiq) — yozildi'),
  baza_yoq: () => t('Baza yo‘q — taqsimlanmadi'),
  ustama_yoq: () => t('Ustama yo‘q'),
  pool_musbat_emas: () => t('Ustama qoldig‘i musbat emas'),
};

export const USTAMA_SABAB_NOM: Record<string, () => string> = {
  baza_yoq: () => t('Taqsimot bazasi (obyektlar xarajati yoki daromadi) yo‘q: ustama 2510 da qoladi.'),
  ustama_yoq: () => t('Shu oyda 2510 bo‘yicha harakat yo‘q.'),
  pool_musbat_emas: () => t('2510 oylik harakati musbat emas: taqsimlanmaydi.'),
  davr_yopiq: () => t('Oy yopilgan: provodka yozilmaydi.'),
  f2_baza_yoq: () => t('F-2 bajarilgan summasi (baza) yo‘q: tannarx hisoblanmadi.'),
  qoida_yoq: () => t('Taqsimot qoidasi (ustama.taqsimot) yo‘q yoki o‘chirilgan.'),
  dt_kt_bir_xil: () => t('Taqsimot qoidasida Dt va Kt bir xil.'),
  ulush_notogri: () => t('Taqsimlanadigan ulush 0 dan katta va 100 dan oshmasligi kerak.'),
  baza_notogri: () => t('Taqsimot bazasi 1 yoki 2 bo‘lishi kerak.'),
  qoldiq_dt_kt_bir_xil: () => t('Qoldiq qoidasida Dt va Kt bir xil.'),
};

export const ustamaHolatNom = (h: string): string => (USTAMA_HOLAT_NOM[h] ?? (() => h))();
export const ustamaSababNom = (s: string): string => (USTAMA_SABAB_NOM[s] ?? (() => s))();

/** Rang sinfi: yozildi/ko'rik — yashil/ko'k, baza yo'q va yopiq — sariq, qolganlari kulrang. */
export function ustamaHolatSinf(h: string): string {
  switch (h) {
    case 'yozildi': return 'border-ok/50 bg-ok/10 text-ok';
    case 'ko_rik': return 'border-accent/50 bg-accent/10 text-accent';
    case 'baza_yoq':
    case 'yopiq_otkazildi':
    case 'yopiq_ogohlantirish': return 'border-warn/50 bg-warn/10 text-warn';
    default: return 'border-border bg-surface text-text-mute';
  }
}

export type UstamaSoRov = { dan: string; gacha: string; baza: 1 | 2 | null };
/** Ko'rik kaliti: tasdiqlash FAQAT aynan shu parametrlar bilan ko'rik qilingan bo'lsa yoqiladi. */
export const ustamaKalit = (s: UstamaSoRov): string => `${s.dan}|${s.gacha}|${s.baza ?? ''}`;
/** YYYY-MM oylar ro'yxati (yangisi birinchi). */
export function ustamaOylar(n = 12, d = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; });
}
/** Oy oralig'i to'g'rimi: dan <= gacha (YYYY-MM satr taqqoslash) va 36 oydan oshmaydi. */
export function ustamaOraliqTogri(dan: string, gacha: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(dan) || !/^\d{4}-\d{2}$/.test(gacha) || dan > gacha) return false;
  const m = (x: string) => Number(x.slice(0, 4)) * 12 + Number(x.slice(5, 7));
  return m(gacha) - m(dan) <= 35;
}
