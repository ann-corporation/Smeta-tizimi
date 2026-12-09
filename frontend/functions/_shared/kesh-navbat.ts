/**
 * kesh-navbat.ts - so'rov uzilganda (timeout / 5xx) og'ir nakopitelniy yozuvini fon hisob navbatiga yozadi.
 * Alohida qisqa chaqiruv (t2_kesh_navbatga_v1) = alohida tranzaksiya: uzilgan so'rovning bekor bo'lishiga bog'liq emas.
 * Ruxsat chaqiruvchi darvozasida tekshirilgan; RPC ichida a'zolik yana tekshiriladi. Xato yutiladi (best-effort).
 */
type Env = { SUPABASE_URL: string; SUPABASE_KEY: string };
export async function keshNavbatga(env: Env, args: { obyektId: number; actorId: number; davr?: unknown; limit?: unknown; faqatFaol?: unknown; offset?: unknown }, supabaseBaseUrl: (u: string) => string): Promise<boolean> {
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/t2_kesh_navbatga_v1', {
      method: 'POST',
      headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_obyekt_id: args.obyektId, p_actor_id: args.actorId, p_og_ir: true,
        p_args: { davr: args.davr ?? null, limit: args.limit ?? null, faqat_faol: args.faqatFaol ?? null, offset: args.offset ?? null } }),
      signal: AbortSignal.timeout(5000),
    });
    return r.ok;
  } catch { return false; }
}
/** Mijozga: hisob fonda davom etadi (HTTP 200, ok:true) - 502 emas. */
export const HISOBLANMOQDA = { ok: true, hisoblanmoqda: true, qayta_urinish_soniya: 30 } as const;
