/**
 * Oxirgi ishlatilgan obyekt (+ davr) — navigatsiya oqimi (2026-11-11). Endi YAGONA sozlama: `lib/sozlama/foydalanuvchi-sozlama.ts`
 * (kalit `oxirgi_obyekt`): mahalliy qiymat darhol, server qiymati fonda sinxronlanadi — obyekt boshqa qurilmada ham eslab qolinadi.
 * Bu ko'rinish qulayligi, xavfsizlik EMAS: qiymat har doim joriy kompaniya ro'yxati bilan qayta tekshiriladi
 * (PTOWorkspaceProvider.validateHierarchy), boshqa kompaniya obyekti hech qachon qabul qilinmaydi.
 */
import { sozlamaJoriyUid, sozlamaOl, sozlamaTozala, sozlamaYoz } from '../../lib/sozlama/foydalanuvchi-sozlama';

const ESKI_KALIT = 'fz-oxirgi-obyekt';   // eski global kalit (faqat o'qiladi: yangi qurilma/yangilanishda qiymat yo'qolmasin)

export type OxirgiObyekt = { companyId: number; objectId: number; periodId: string | null };

const musbat = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

export function oxirgiObyektOl(companyId: number | null | undefined): OxirgiObyekt | null {
  if (companyId == null) return null;
  const v = sozlamaOl<{ objectId?: unknown; periodId?: unknown }>(sozlamaJoriyUid(), companyId, 'oxirgi_obyekt');
  if (v && musbat(v.objectId)) return { companyId, objectId: v.objectId, periodId: typeof v.periodId === 'string' ? v.periodId : null };
  try {
    const xom = localStorage.getItem(ESKI_KALIT);
    if (!xom) return null;
    const e = JSON.parse(xom) as Partial<OxirgiObyekt> | null;
    if (!e || e.companyId !== companyId || !musbat(e.objectId)) return null;
    return { companyId, objectId: e.objectId, periodId: typeof e.periodId === 'string' ? e.periodId : null };
  } catch { return null; }
}

export function oxirgiObyektYoz(companyId: number, objectId: number, periodId: string | null): void {
  sozlamaYoz(sozlamaJoriyUid(), companyId, 'oxirgi_obyekt', { objectId, periodId });
}

export function oxirgiObyektTozala(): void {
  try { localStorage.removeItem(ESKI_KALIT); } catch { /* xotira yopiq */ }
  // Mahalliy qiymatlar (joriy odam uchun, har kompaniya): tozalash faqat shu qurilmada.
  try {
    const uid = sozlamaJoriyUid();
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(`qurai-sozlama:${uid ?? 'anon'}:`) && k.endsWith(':oxirgi_obyekt')) {
        const kid = k.split(':')[2]; sozlamaTozala(uid, kid === 'g' ? null : Number(kid), 'oxirgi_obyekt');
      }
    }
  } catch { /* ok */ }
}