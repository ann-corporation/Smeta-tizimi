/**
 * api/t2-defekt.ts — Defekt akti uchun smeta ishlarini o'qish (faqat o'qish).
 * `/api/sb` t2_qator ni sukut bo'yicha FAQAT faol versiyada beradi (AGENTS.md §2c); narx/summa ustunlari so'ralmaydi — hujjatda narx yo'q.
 * Server tomonda faqat ish (bl) va bo'lim (rz) qatorlari filtrlanadi: resurs qatorlari (rs/mat/ob) obyektda ~80% — bazadan o'qilmaydi.
 */
import { sbOqi } from './supabase';
import { smetaIshlari, type SmetaIsh, type SmetaQatorMeta } from '../lib/hujjat-aylanish/defekt';

export async function defektSmetaIshlariOl(obyektId: number): Promise<{ ok: true; ishlar: SmetaIsh[] } | { ok: false; error: string }> {
  const r = await sbOqi<SmetaQatorMeta>({ jadval: 't2_qator', filtr: `obyekt_id=eq.${obyektId}&tur=in.(bl,rz)`, ustunlar: 'id,ota_id,tartib,tur,kod,nom,birlik,hajm', tartib: 'id.asc', limit: 200000 });
  if (!r.ok) return { ok: false, error: r.error || 'Smeta ishlarini o‘qib bo‘lmadi.' };
  return { ok: true, ishlar: smetaIshlari(r.qatorlar || []) };
}
