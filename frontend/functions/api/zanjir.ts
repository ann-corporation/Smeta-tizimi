/**
 * /api/zanjir — WP-09 ta'minot zanjiri (F-2 qatori ↔ kirim ↔ faktura ↔ shartnoma ↔ to'lov). Migratsiya 20270212013000 ustida yupqa darvoza.
 * Hammasi POST JSON; `kompaniya_id` majburiy; aktor — sessiyadan (tanadagi actor_id rad etiladi).
 *   qator      — {akt_qator_id}              -> t2_zanjir_qator_v1       (f2.read; ombor/moliya bo'limlari bazada ruxsatga qarab)
 *   navbat     — {obyekt_id?, limit?}        -> t2_zanjir_navbat_v1      (warehouse.read) — raqamsiz kirim navbati va summasi
 *   fakturalar — {obyekt_id?, limit?}        -> t2_zanjir_fakturalar_v1  (warehouse.read) — bitta faktura = bitta yozuv, belgisizlari alohida
 *   yoz        — {operation_id, tur, yuk}    -> t2_zanjir_yoz_v1         (warehouse.write yoki procurement.write) — bog' / bog_bekor / raqam / teg
 * Funksiya bazada yo'q (migratsiya qo'llanmagan) — 501 ZANJIR_RPC_YOQ: UI tortmani «hali yoqilmagan» deb ko'rsatadi.
 * Servis kaliti FAQAT tarmoq darvozasi. `Cache-Control: no-store`.
 */
import { tekshir, type Sess } from '../_shared/auth';
import { cachedAuthority } from '../_shared/permission-policy';
import { roleAuthority, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { supabaseBaseUrl } from '../_shared/supabase-url';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string };
type Context = Parameters<PagesFunction<Env>>[0];
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (code: string, status: number, extra: Record<string, unknown> = {}) => json({ ok: false, code, ...extra }, status);
const butun = (v: unknown): number | null => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const YOZ_TURLAR = new Set(['bog', 'bog_bekor', 'raqam', 'teg']);

/** Amal uchun kerakli capability'lar (biri yetarli). */
export const ZANJIR_RUXSAT: Record<'qator' | 'navbat' | 'fakturalar' | 'yoz', readonly string[]> = {
  qator: ['f2.read'],
  navbat: ['warehouse.read'],
  fakturalar: ['warehouse.read'],
  yoz: ['warehouse.write', 'procurement.write'],
};

async function aktor(ctx: Context): Promise<Sess | Response> {
  const cached = cachedAuthority(ctx);
  if (cached) return cached;
  if (!ctx.env.SESSIYA_KALIT) return fail('CONFIG_UNAVAILABLE', 503);
  let signed: Sess | null;
  try { signed = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT); } catch { return fail('AUTHORITY_UNAVAILABLE', 503); }
  if (!signed) return fail('AUTH_REQUIRED', 401);
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return fail('AUTHORITY_UNAVAILABLE', 503);
  const current = await roleAuthority(signed, ctx.env);
  if (!current && sessiyaYaroqsizmi(signed)) return yaroqsizSessiyaJavob();
  return current ?? fail('AUTHORITY_UNAVAILABLE', 503);
}

/** A'zolik + capability (aniq rad etilgani ustun). Ruxsat xaritasi yo'q — YOPIQ (503). */
function ruxsat(s: Sess, kid: number, kerak: readonly string[]): Response | null {
  if (!s.foydalanuvchi_id || !s.permissionsByCompany) return fail('AUTHORITY_UNAVAILABLE', 503);
  if (!s.kompaniyalar?.some((c) => c.kompaniya_id === kid)) return fail('PERMISSION_DENIED', 403);
  const bor = s.permissionsByCompany[kid] ?? [];
  const rad = s.explicitDenialsByCompany?.[kid] ?? [];
  if (!kerak.some((p) => bor.includes(p) && !rad.includes(p))) return fail('PERMISSION_DENIED', 403, { kerak });
  return null;
}

async function rpc(env: Env, nom: string, yuk: Record<string, unknown>): Promise<{ status: number; data: Record<string, unknown> | null }> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
  }).catch(() => null);
  if (!r) return { status: 503, data: null };
  return { status: r.status, data: await r.json().catch(() => null) as Record<string, unknown> | null };
}

/** RPC javobi -> mijoz javobi. 42501/403 — ruxsat; funksiya yo'q — 501; ok:false — RPC kodi (TOPILMADI/OBYEKT_YOQ 404, qolgani 409). */
export function rpcJavob(r: { status: number; data: Record<string, unknown> | null }): Response {
  const kod = String((r.data as { code?: string } | null)?.code ?? '');
  if (r.status === 403 || kod === '42501') return fail('PERMISSION_DENIED', 403);
  if (r.status === 404 || kod === 'PGRST202' || kod === '42883' || kod === '42P01') return fail('ZANJIR_RPC_YOQ', 501, { xabar: 'Ta’minot zanjiri bazada hali yoqilmagan' });
  if (!r.data || r.status >= 500) return fail('SERVER_XATO', 502);
  if (r.status >= 400) return fail(kod || 'RPC_XATO', 400);
  if (r.data.ok === false) return fail(String(r.data.code ?? 'RPC_XATO'), r.data.code === 'TOPILMADI' || r.data.code === 'OBYEKT_YOQ' ? 404 : 409);
  return json(r.data);
}

const limitOl = (v: unknown, sukut: number, max: number) => (v == null ? sukut : Math.min(Math.max(Math.trunc(Number(v)) || sukut, 1), max));

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const origin = ctx.request.headers.get('Origin');
  if (ctx.request.headers.get('Sec-Fetch-Site') === 'cross-site' || (origin && origin !== new URL(ctx.request.url).origin)) return fail('ORIGIN_INVALID', 403);
  const s = await aktor(ctx); if (s instanceof Response) return s;
  let b: Record<string, unknown>;
  try { const j = await ctx.request.json(); if (!j || typeof j !== 'object' || Array.isArray(j)) return fail('BODY_INVALID', 400); b = j as Record<string, unknown>; } catch { return fail('BODY_INVALID', 400); }
  const kid = butun(b.kompaniya_id);
  if (!kid) return fail('COMPANY_REQUIRED', 400);
  for (const k of Object.keys(b)) if (/^(actor_?id|p_actor_id|aktor|kim)$/i.test(k)) return fail('ARGUMENT_TAQIQLANGAN', 400, { xabar: `«${k}» yuborilmaydi: aktor sessiyadan olinadi` });
  const amal = b.amal;
  if (amal !== 'qator' && amal !== 'navbat' && amal !== 'fakturalar' && amal !== 'yoz') return fail('AMAL_NOMALUM', 400);
  const rad = ruxsat(s, kid, ZANJIR_RUXSAT[amal]); if (rad) return rad;
  const aid = s.foydalanuvchi_id as number;

  if (amal === 'qator') {
    const aq = butun(b.akt_qator_id); if (!aq) return fail('QATOR_KERAK', 400);
    return rpcJavob(await rpc(ctx.env, 't2_zanjir_qator_v1', { p_actor_id: aid, p_kompaniya_id: kid, p_akt_qator_id: aq }));
  }
  if (amal === 'navbat' || amal === 'fakturalar') {
    const ob = b.obyekt_id == null ? null : butun(b.obyekt_id);
    if (b.obyekt_id != null && !ob) return fail('OBYEKT_NOTOGRI', 400);
    const nom = amal === 'navbat' ? 't2_zanjir_navbat_v1' : 't2_zanjir_fakturalar_v1';
    const lim = amal === 'navbat' ? limitOl(b.limit, 100, 500) : limitOl(b.limit, 200, 1000);
    return rpcJavob(await rpc(ctx.env, nom, { p_actor_id: aid, p_kompaniya_id: kid, p_obyekt_id: ob, p_limit: lim }));
  }
  const op = typeof b.operation_id === 'string' && UUID_RE.test(b.operation_id) ? b.operation_id : null;
  if (!op) return fail('OPERATION_ID_KERAK', 400);
  if (typeof b.tur !== 'string' || !YOZ_TURLAR.has(b.tur)) return fail('TUR_NOTOGRI', 400);
  if (!b.yuk || typeof b.yuk !== 'object' || Array.isArray(b.yuk)) return fail('YUK_NOTOGRI', 400);
  if (JSON.stringify(b.yuk).length > 4000) return fail('YUK_KATTA', 400);
  return rpcJavob(await rpc(ctx.env, 't2_zanjir_yoz_v1', { p_actor_id: aid, p_kompaniya_id: kid, p_operation_id: op, p_amal: b.tur, p_yuk: b.yuk }));
};
