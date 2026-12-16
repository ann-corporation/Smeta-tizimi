/** t2_men_v1 o'qish (company?me=1 va /api/men umumiy): single-flight + stir_holat belgilari. */
import { supabaseBaseUrl } from './supabase-url';
import { sbMuddat, sbUrinish } from './sb-fetch';

export type MenEnv = { SUPABASE_URL: string; SUPABASE_KEY: string };

/** Faqat idempotent O'QISH RPC lari uchun (timeout 5 s + 1 qayta urinish). Yozuv RPC si bu yerdan chaqirilmaydi. */
export async function callRpc(env: MenEnv, name: string, body: unknown) {
  return sbUrinish(name, async (signal) => {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    const text = await r.text();
    let j: any = null;
    try { j = JSON.parse(text); } catch { /* keep raw */ }
    return { r, j, text };
  });
}

const meUchishda = new Map<number, ReturnType<typeof callRpc>>();
/** Umumiy va'da qattiq chegaralangan: osilsa rad etiladi va Map yozuvi o'chadi — keyingi so'rov yangidan urinadi. */
export const ME_UMUMIY_MUDDAT_MS = 12_000;
export function meBirUchish(env: MenEnv, id: number) {
  const bor = meUchishda.get(id);
  if (bor) return bor; // {r,j,text}: tana allaqachon o'qilgan, r faqat status/ok uchun ishlatiladi
  const p: ReturnType<typeof callRpc> = sbMuddat('t2_men_v1', callRpc(env, 't2_men_v1', { p_actor_id: id }), ME_UMUMIY_MUDDAT_MS).finally(() => { if (meUchishda.get(id) === p) meUchishda.delete(id); });
  meUchishda.set(id, p);
  return p;
}

/** «tasdiqlangan ✓» belgisi: a'zoliklar ro'yxatiga kompaniyaning stir_holat i qo'shiladi (t2_men_v1 o'zgarmaydi; ustun yo'q bo'lsa — javob o'zgarmaydi). */
export async function stirBelgilari(env: MenEnv, j: any): Promise<any> {
  try {
    const az: any[] = Array.isArray(j?.azoliklar) ? j.azoliklar : [];
    const ids = [...new Set(az.map((x) => Number(x?.kompaniya_id)).filter((x) => Number.isSafeInteger(x) && x > 0))];
    if (!ids.length) return j;
    const rows = await sbUrinish('t2_kompaniya.stir_holat', async (signal) => {
      const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/t2_kompaniya?id=in.(' + ids.join(',') + ')&select=id,stir_holat',
        { headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY }, signal });
      return r.ok ? ((await r.json().catch(() => [])) as any[]) : null;
    });
    if (!rows) return j;
    const m = new Map(rows.map((x) => [Number(x.id), String(x.stir_holat)]));
    return { ...j, azoliklar: az.map((x) => ({ ...x, stir_holat: m.get(Number(x.kompaniya_id)) ?? null })) };
  } catch { return j; }
}

