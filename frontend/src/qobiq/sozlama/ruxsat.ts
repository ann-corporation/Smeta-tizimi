/**
 * Sozlama 3 qatlami ko'rinish qoidalari (F4, egasi 09.12 §7) — sof funksiyalar (React yo'q), qatlam/bo'lim reestri `qobiq-reestr.json` `sozlama`.
 *  - Men: hamma.
 *  - Kompaniya: FAQAT ruxsatlilar ko'radi va tahrirlaydi (rahbar/direktor, yoki bo'limning capability si bor); shaxsiy ish joyida foydalanuvchi o'zi
 *    bilan erkin (rol/modulni o'zi tahrirlaydi). Kompaniya tanlanmagan (global rejim) bo'lsa — yo'q.
 *  - Pult: faqat platforma superadmini.
 * Bu KO'RINISH qoidasi: ruxsatni server (company.*, platforma superadmin) har so'rovda baribir tekshiradi (fail-closed).
 */
import type { SozlamaBolim, SozlamaQatlam } from '../reestr';

export type SozlamaKontekst = {
  superadmin: boolean;
  /** Tanlangan kompaniya (global rejimda null). */
  joriyId: number | null;
  turi?: 'shaxsiy' | 'tashkilot';
  isDirector: boolean;
  permissions?: readonly string[] | null;
};

const KOMPANIYA_UMUMIY = ['company.member.manage', 'company.profile.update'];

/** Kompaniya qatlamini umuman ochishga haqi bormi (kamida bitta bo'limi ko'rinadi). */
export function kompaniyaniBoshqaradi(k: SozlamaKontekst): boolean {
  if (k.joriyId == null) return false;
  if (k.superadmin || k.turi === 'shaxsiy' || k.isDirector) return true;
  return KOMPANIYA_UMUMIY.some((p) => k.permissions?.includes(p));
}

export function bolimKorinadi(b: Pick<SozlamaBolim, 'qatlam' | 'ruxsat'>, k: SozlamaKontekst): boolean {
  if (b.qatlam === 'men') return true;
  if (b.qatlam === 'pult') return k.superadmin;
  if (k.joriyId == null) return false;
  if (k.superadmin || k.turi === 'shaxsiy' || k.isDirector) return true;
  return b.ruxsat ? !!k.permissions?.includes(b.ruxsat) : false;
}

export function qatlamKorinadi(q: Pick<SozlamaQatlam, 'kod' | 'kim'>, bolimlar: readonly SozlamaBolim[], k: SozlamaKontekst): boolean {
  if (q.kim === 'superadmin' && !k.superadmin) return false;
  return bolimlar.some((b) => b.qatlam === q.kod && bolimKorinadi(b, k));
}

/** Ilova (windows/android) shu qatlamni ko'rsatadimi: reestr `platforma` ro'yxati bo'yicha. */
export function qatlamPlatformada(q: Pick<SozlamaQatlam, 'platforma'>, platforma: string): boolean {
  return q.platforma.includes(platforma);
}