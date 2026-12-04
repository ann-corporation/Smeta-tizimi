/**
 * Kirish sahifasi uchun yengil yordamchilar: taklif / ulashish havolasidan kelingan bo'lsa — kutilayotgan kod (bir martalik).
 * Alohida modul: kirish (intro) sahifasi QoshilSahifa/UlashSahifa ni (ular `api/t2-*` → supabase → hisob-yadro zanjirini tortadi)
 * statik import qilmasin — INTRO-TEZLIK-20261203.
 */
export const QOSHIL_KALIT = 't2_qoshil_kod';
export const ULASH_KALIT = 't2_ulash_kod';
export const kodniTozala = (kod: string) => kod.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);

/** Taklif havolasidan kelingan bo'lsa — kod (bir martalik). */
export function kutilayotganTaklifKodi(): string | null {
  try { const k = sessionStorage.getItem(QOSHIL_KALIT); return k ? kodniTozala(k) : null; } catch { return null; }
}

/** Ulashish havolasidan kelingan bo'lsa — kod (bir martalik). */
export function kutilayotganUlashKodi(): string | null {
  try { const k = sessionStorage.getItem(ULASH_KALIT); return k ? kodniTozala(k) : null; } catch { return null; }
}
