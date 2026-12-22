/**
 * Sahifa konteksti — xotira moduli uni faqat shu kichik interfeys orqali iste'mol qiladi.
 * Sahifa kontekstini va yordamchiga kirish nuqtasini boshqa ish (wt8-ai-har-joyda) boshqaradi; bu yerda uning fayllari import qilinmaydi:
 * ular istalgan manbadan (server `joriy-sahifa`, mijoz `so.obyekt_id`) shu shaklni to'ldirib beradi.
 */
import type { XotiraKonteksti } from './xotira';

export type SahifaKonteksti = {
  kompaniyaId: number | null;
  obyektId?: number | null;
  aktId?: number | null;
  sahifa?: string | null;
};

const id = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);

/** Xotira doirasi: kompaniya bo'lmasa (global/superadmin rejim) xotira umuman berilmaydi. */
export function xotiraDoirasi(s: SahifaKonteksti | null | undefined, actorId: number): XotiraKonteksti | null {
  const k = id(s?.kompaniyaId); const a = id(actorId);
  return k != null && a != null ? { kompaniyaId: k, actorId: a, obyektId: id(s?.obyektId) } : null;
}

/** Qadalgan faktlar: faqat id'lar (ko'rsatkich), qiymat emas — qiymat har navbatda bazadan o'qiladi. */
export function qadalganFaktlar(s: SahifaKonteksti | null | undefined): string[] {
  if (!s) return [];
  return [
    id(s.obyektId) != null ? `joriy obyekt_id=${s.obyektId}` : '',
    id(s.aktId) != null ? `joriy akt_id=${s.aktId}` : '',
    typeof s.sahifa === 'string' && /^\/[a-z0-9/_-]{1,120}$/i.test(s.sahifa) ? `sahifa=${s.sahifa}` : '',
  ].filter(Boolean);
}
