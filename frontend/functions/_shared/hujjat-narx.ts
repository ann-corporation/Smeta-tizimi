/**
 * hujjat-narx.ts - hujjat narxini OLDINDAN ko'rsatish (token yechmaydi): ro'yxat va korinish uchun.
 * Narx formulasi yagona: `narxHisob` (src/api/t2-token.ts, sayt bilan bir xil); narx jadvali - `t2_token_holat_v1`.
 * «Oldin to'langan» - `serverSarfla` ishlatadigan o'sha deterministik operation_id bo'yicha (qayta yuklash bepul qoidasi).
 * Xato/noma'lum - null (0 emas): ilova «narx noma'lum» deb ko'rsatadi.
 */
import { supabaseBaseUrl } from './supabase-url';
import { sarfAmali, sarfOperationId, type SarfEnv } from './hujjat-sarf';
import { xlsxYacheykaSoni } from '../../src/lib/xlsx-yacheyka';
import { narxHisob, type TokenNarx, type TokenSozlama } from '../../src/api/t2-token';

type Jadval = { narxlar: TokenNarx[]; sozlama: TokenSozlama } | null;
const sarlavha = (env: SarfEnv) => ({ apikey: env.SUPABASE_KEY || '', Authorization: 'Bearer ' + (env.SUPABASE_KEY || ''), 'Content-Type': 'application/json', Accept: 'application/json' });

/** Narx jadvali (bir so'rov uchun bir marta o'qiladi). */
export async function narxJadvali(env: SarfEnv, kompaniyaId: number, actorId: number): Promise<Jadval> {
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL || '') + '/rest/v1/rpc/t2_token_holat_v1', {
      method: 'POST', headers: sarlavha(env), body: JSON.stringify({ p_kompaniya_id: kompaniyaId, p_actor_id: actorId }), signal: AbortSignal.timeout(4_000),
    });
    const j = await r.json().catch(() => null) as { narxlar?: TokenNarx[]; sozlama?: TokenSozlama } | null;
    return r.ok && j && Array.isArray(j.narxlar) && j.sozlama ? { narxlar: j.narxlar, sozlama: j.sozlama } : null;
  } catch { return null; }
}

/** Hujjat turi uchun token narxi: yacheyka soni ma'lum bo'lsa aniq, bo'lmasa boshlang'ich (0 yacheyka - asos/minimum). */
export function hujjatNarxToken(j: Jadval, turi: string, yacheyka: number | null): number | null {
  if (!j) return null;
  const n = j.narxlar.find((x) => x.amal === sarfAmali(turi));
  return narxHisob(n, yacheyka ?? 0, j.sozlama)?.token ?? null;
}

/** Shu mazmun shu kompaniyada oldin to'langan va qaytarilmaganmi (yuklash bepul bo'ladimi). Bilib bo'lmasa - null. */
export async function oldinTolangan(env: SarfEnv, p: { kompaniyaId: number; turi: string; obyektId: number | null; davr: string | null; xesh: string }): Promise<boolean | null> {
  try {
    const oplar = await Promise.all([0, 1, 2].map((urinish) => sarfOperationId({ ...p, urinish })));
    const url = supabaseBaseUrl(env.SUPABASE_URL || '') + '/rest/v1/t2_token_harakat?kompaniya_id=eq.' + p.kompaniyaId
      + '&or=' + encodeURIComponent(`(operation_id.in.(${oplar.join(',')}),bogliq_operation_id.in.(${oplar.join(',')}))`) + '&select=tur,operation_id,bogliq_operation_id';
    const r = await fetch(url, { headers: sarlavha(env), signal: AbortSignal.timeout(4_000) });
    if (!r.ok) return null;
    const rows = await r.json().catch(() => null) as Array<{ tur: string; operation_id: string; bogliq_operation_id: string | null }> | null;
    if (!Array.isArray(rows)) return null;
    const qaytarilgan = new Set(rows.filter((x) => x.tur === 'qaytarish' && x.bogliq_operation_id).map((x) => x.bogliq_operation_id));
    return rows.some((x) => x.tur === 'sarf' && !qaytarilgan.has(x.operation_id));
  } catch { return null; }
}

/** Tayyor hujjat (bayt) uchun aniq narx va «bepul» belgisi. */
export async function tayyorNarxi(env: SarfEnv, j: Jadval, t: { kompaniyaId: number; turi: string; obyektId: number | null; davr: string | null; xesh: string; bytes: Uint8Array }) {
  return yacheykaNarxi(env, j, t, xlsxYacheykaSoni(t.bytes));
}

/** `tayyorNarxi` ning o'zi, yacheyka soni oldindan ma'lum bo'lganda (keshlangan ko'rinish - bayt yo'q). */
export async function yacheykaNarxi(env: SarfEnv, j: Jadval, t: { kompaniyaId: number; turi: string; obyektId: number | null; davr: string | null; xesh: string }, yacheyka: number) {
  const bepul = await oldinTolangan(env, t);
  return { yacheyka, narx_token: bepul === true ? 0 : hujjatNarxToken(j, t.turi, yacheyka), narx_aniq: true, bepul };
}
