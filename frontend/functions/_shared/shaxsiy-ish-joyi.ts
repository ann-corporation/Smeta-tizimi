/**
 * Shaxsiy ish joyi (egasi 2026-12-08: «kompaniyasiz odam ham to'liq ishlay olsin»). Har foydalanuvchida avtomatik
 * `t2_kompaniya` (turi='shaxsiy', o'zi boss, o'z hamyoni va disk kvotasi). Bazadagi RPC IDEMPOTENT: `t2_kompaniya_shaxsiy_ta_minla_v1`.
 *
 * Kirish (login/ro'yxat) oqimlarida chaqiriladi: xato bo'lsa KIRISHNI TO'SMAYDI (jim o'tadi — keyingi kirish yoki
 * `/api/shaxsiy-ish-joyi` `taminla` amali qayta urinadi). Sessiya kompaniyalar ro'yxatiga yangi joy qo'shiladi.
 */
import { supabaseBaseUrl } from './supabase-url';

export type SessAzolik = { kompaniya_id: number; rol: string };
type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string };
type Natija = { ok?: boolean; kompaniya_id?: number; rol?: string; yangi?: boolean; bonus_berildi?: boolean; code?: string };

/** RPC chaqiruvi: `null` — tarmoq/sozlama xatosi (chaqiruvchi jim o'tadi yoki 502 qaytaradi). Actor FAQAT chaqiruvchidan (sessiya). */
export async function shaxsiyRpc<T = Record<string, unknown>>(env: Env, nom: string, yuk: Record<string, unknown>, ms = 5000): Promise<T | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return null;
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(yuk), signal: AbortSignal.timeout(ms),
    });
    if (!r.ok) return null;
    const d = await r.json().catch(() => null);
    return d && typeof d === 'object' ? d as T : null;
  } catch { return null; }
}

/** Foydalanuvchining shaxsiy ish joyini ta'minlaydi; sessiya a'zoliklariga qo'shilgan ro'yxatni qaytaradi. Hech qachon xato otmaydi. */
export async function shaxsiyTaminla(env: Env, foydalanuvchiId: number | undefined | null, azoliklar: SessAzolik[] | undefined): Promise<SessAzolik[]> {
  const bor = Array.isArray(azoliklar) ? azoliklar : [];
  if (!Number.isSafeInteger(foydalanuvchiId) || (foydalanuvchiId as number) <= 0) return bor;
  const r = await shaxsiyRpc<Natija>(env, 't2_kompaniya_shaxsiy_ta_minla_v1', { p_actor_id: foydalanuvchiId, p_bonus: true });
  const kid = r?.ok === true ? Number(r.kompaniya_id) : NaN;
  if (!Number.isSafeInteger(kid) || kid <= 0 || bor.some((a) => a.kompaniya_id === kid)) return bor;
  return [...bor, { kompaniya_id: kid, rol: 'boss' }];
}
