/**
 * «Yuborganlarim»: ustaning o'z hajmlari (hamma holat) + ish nomi va birligi. Nom alohida hajm o'qishidan olinadi: tugagan (qoldig'i 0) ish
 * «Bugungi ishlar» ro'yxatida yo'q, lekin usta uni nima bilan yuborganini ko'rishi kerak. Pul yo'q.
 */
import { sbOqi } from '../../api/supabase';
import { sbUstaMenikiOl, type UstaQoralama } from '../../api/t2-usta';

export type MeningYozuvim = UstaQoralama & { nom: string | null; birlik: string | null };

/** null — o'qilmadi (tarmoq yoki server); bo'sh ro'yxat — hali hech narsa yuborilmagan. */
export async function yuborganlarimOl(kompaniyaId: number, actorId: number, obyektId: number): Promise<MeningYozuvim[] | null> {
  const r = await sbUstaMenikiOl(kompaniyaId, actorId, obyektId).catch(() => null);
  if (!r?.ok || !Array.isArray(r.qatorlar)) return null;
  const idlar = [...new Set(r.qatorlar.map((x) => Number(x.qator_id)))].filter((x) => Number.isSafeInteger(x) && x > 0);
  const n = idlar.length ? await sbOqi<{ qator_id: number; nom: string | null; birlik: string | null }>({
    jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${obyektId}&qator_id=in.(${idlar.join(',')})`, ustunlar: 'qator_id,nom,birlik', tartib: 'qator_id.asc', limit: 100,
  }).catch(() => null) : null;
  const nomlar = new Map((n?.ok ? n.qatorlar ?? [] : []).map((x) => [Number(x.qator_id), x]));
  return r.qatorlar.map((x) => ({ ...x, hajm: Number(x.hajm), nom: nomlar.get(Number(x.qator_id))?.nom ?? null, birlik: nomlar.get(Number(x.qator_id))?.birlik ?? null }));
}
