/**
 * narx-ochiq.ts — ochiq /narx sahifasi uchun token paketlari (KIRMASDAN, faqat o'qish).
 * Manba: `t2_token_paket` (Tokenlar sahifasidagi bilan bir xil jadval; faqat service kalit o'qiydi). Faqat oq ro'yxat maydonlari qaytadi.
 * Qoida: paketlardan BIRORTASI placeholder (egasi narxni tasdiqlamagan) bo'lsa — hech qanday raqam QAYTMAYDI: `placeholder: true, paketlar: []`.
 * Xato/noma'lum holat ham placeholder deb ko'rsatiladi (noto'g'ri narx e'lon qilinmasin).
 */
import { supabaseBaseUrl } from './supabase-url';

export type NarxOchiqEnv = { SUPABASE_URL?: string; SUPABASE_KEY?: string };
export type OchiqPaket = { kod: string; nom: string; token: number; narx_som: number };
export type NarxOchiqJavob = { ok: true; placeholder: boolean; paketlar: OchiqPaket[] };

const YOL = 't2_token_paket?faol=eq.true&select=kod,nom,token,narx_som,placeholder,tartib&order=tartib.asc';
const KESH_OK = 'public, max-age=60, s-maxage=300';
const NOSTORE = 'no-store';

/** Jadval qatorlaridan ochiq javob. Narx faqat HAMMA faol paket `placeholder === false` bo'lgandagina chiqadi. */
export function narxJavobi(rows: unknown): NarxOchiqJavob {
  const royxat = Array.isArray(rows) ? rows.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object') : [];
  const tayyor = royxat.length > 0 && royxat.every((r) => r.placeholder === false);
  if (!tayyor) return { ok: true, placeholder: true, paketlar: [] };
  const paketlar: OchiqPaket[] = [];
  for (const r of royxat) {
    const token = Number(r.token), narx = Number(r.narx_som);
    if (typeof r.kod !== 'string' || !(token > 0) || !(narx > 0) || !Number.isFinite(token) || !Number.isFinite(narx)) return { ok: true, placeholder: true, paketlar: [] };
    paketlar.push({ kod: r.kod, nom: typeof r.nom === 'string' ? r.nom : r.kod, token, narx_som: narx });
  }
  return { ok: true, placeholder: false, paketlar };
}

export async function narxOchiq(env: NarxOchiqEnv, fetchFn: typeof fetch = fetch): Promise<Response> {
  const nostore = { 'Cache-Control': NOSTORE };
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return Response.json({ ok: false, code: 'CONFIG' }, { status: 503, headers: nostore });
  try {
    const r = await fetchFn(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/' + YOL, {
      headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, Accept: 'application/json' }, signal: AbortSignal.timeout(4_000),
    });
    if (!r.ok) return Response.json({ ok: false, code: 'SERVER_XATO' }, { status: 502, headers: nostore });
    return Response.json(narxJavobi(await r.json().catch(() => null)), { headers: { 'Cache-Control': KESH_OK } });
  } catch { return Response.json({ ok: false, code: 'SERVER_XATO' }, { status: 502, headers: nostore }); }
}
