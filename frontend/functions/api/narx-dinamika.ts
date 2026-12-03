/**
 * /api/narx-dinamika — «Narx dinamikasi» (F5 UI) ning server nuqtasi. MUZLATILGAN F4 o'qish/yangilash API'si ustida yupqa darvoza.
 * Hammasi POST JSON; `kompaniya_id` majburiy; aktor — sessiyadan (tanadagi actor_id rad etiladi). JONLI HISOB YO'Q: o'qish faqat keshdan.
 *   oqish   — {obyekt_id, sana?, kat?, resurs_limit?} -> t2_narx_dinamika_v1       (kesh='toza'|'eskirgan'|'yoq' + paket)
 *   yangila — {obyekt_id, sana?, majbur?}              -> t2_narx_dinamika_yangila_v1 (qo'lda «Qayta hisoblash»; 60 s throttle bazada)
 *   rahbar  — {sana?, limit?}                          -> t2_narx_dinamika_rahbar_v1  (kompaniya yig'indisi, faqat toza keshlar; financial.read ham kerak)
 * Ruxsat: `narx.dinamika.read` (= smeta.read + f2.read + narx.read; qarang `_shared/narx-dinamika-ruxsat.ts`), aniq rad etilgani ustun.
 * Tenant: obyekt shu kompaniyaniki ekanini darvoza tekshiradi (begona/yo'q — bir xil 404); RPC lar a'zolikni bazada takror tekshiradi.
 * Servis kaliti FAQAT tarmoq darvozasi. `Cache-Control: no-store` — moliyaviy ma'lumot keshlanmaydi.
 */
import { tekshir, type Sess } from '../_shared/auth';
import { cachedAuthority } from '../_shared/permission-policy';
import { roleAuthority, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { narxDinamikaRuxsatiBormi, NARX_DINAMIKA_OQISH } from '../_shared/narx-dinamika-ruxsat';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string };
type Context = Parameters<PagesFunction<Env>>[0];
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (code: string, status: number, extra: Record<string, unknown> = {}) => json({ ok: false, code, ...extra }, status);
const butun = (v: unknown): number | null => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
const SANA_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Sana: yo'q -> null (server «bugun»), YYYY-MM-DD -> o'sha, boshqa -> undefined (xato). */
const sanaOl = (v: unknown): string | null | undefined => {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || !SANA_RE.test(v) || Number.isNaN(Date.parse(v + 'T00:00:00Z'))) return undefined;
  return v;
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

/** A'zolik + `narx.dinamika.read` (aniq rad etilgani ustun). Ruxsat xaritasi yo'q — YOPIQ (503). */
function ruxsat(s: Sess, kid: number, rahbar: boolean): Response | null {
  if (!s.foydalanuvchi_id || !s.permissionsByCompany) return fail('AUTHORITY_UNAVAILABLE', 503);
  if (!s.kompaniyalar?.some((c) => c.kompaniya_id === kid)) return fail('PERMISSION_DENIED', 403);
  if (!narxDinamikaRuxsatiBormi(s.permissionsByCompany[kid], s.explicitDenialsByCompany?.[kid], rahbar)) return fail('PERMISSION_DENIED', 403, { kerak: NARX_DINAMIKA_OQISH });
  return null;
}

async function rpc<T = Record<string, unknown>>(env: Env, nom: string, yuk: Record<string, unknown>): Promise<{ status: number; data: T | null }> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
  }).catch(() => null);
  if (!r) return { status: 503, data: null };
  return { status: r.status, data: await r.json().catch(() => null) as T | null };
}

/** Obyekt shu kompaniyaniki ekanini tekshiradi (tenant chegarasi). Begona/yo'q obyekt — bir xil 404. */
async function obyektBormi(env: Env, kid: number, obyektId: number): Promise<boolean> {
  const r = await fetch(`${supabaseBaseUrl(env.SUPABASE_URL)}/rest/v1/t2_obyekt?id=eq.${obyektId}&kompaniya_id=eq.${kid}&select=id&limit=1`,
    { headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY } }).catch(() => null);
  if (!r || !r.ok) return false;
  const q = await r.json().catch(() => null) as unknown[] | null;
  return Array.isArray(q) && q.length > 0;
}

/** RPC javobi -> mijoz javobi. 42501/403 — ruxsat; funksiya yo'q (migratsiya qo'llanmagan) — 501; ok:false — RPC ning o'z kodi (409). */
function rpcJavob(r: { status: number; data: Record<string, unknown> | null }): Response {
  const kod = String((r.data as { code?: string } | null)?.code ?? '');
  if (r.status === 403 || kod === '42501') return fail('PERMISSION_DENIED', 403);
  if (r.status === 404 || kod === 'PGRST202' || kod === '42883') return fail('NARX_DINAMIKA_RPC_YOQ', 501, { xabar: 'Narx dinamikasi funksiyasi bazada hali yoqilmagan' });
  if (!r.data || r.status >= 500) return fail('SERVER_XATO', 502);
  if (r.status >= 400) return fail(kod || 'RPC_XATO', 400);
  if (r.data.ok === false) return fail(String(r.data.code ?? 'RPC_XATO'), r.data.code === 'OBYEKT_NOT_FOUND' ? 404 : 409);
  return json(r.data);
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const origin = ctx.request.headers.get('Origin');
  if (ctx.request.headers.get('Sec-Fetch-Site') === 'cross-site' || (origin && origin !== new URL(ctx.request.url).origin)) return fail('ORIGIN_INVALID', 403);
  const s = await aktor(ctx); if (s instanceof Response) return s;
  let b: Record<string, unknown>;
  try { const j = await ctx.request.json(); if (!j || typeof j !== 'object' || Array.isArray(j)) return fail('BODY_INVALID', 400); b = j as Record<string, unknown>; } catch { return fail('BODY_INVALID', 400); }
  const kid = butun(b.kompaniya_id);
  if (!kid) return fail('COMPANY_REQUIRED', 400);
  for (const k of Object.keys(b)) if (/^(actor_?id|p_actor_id|aktor|kim)$/i.test(k)) return fail('ARGUMENT_TAQIQLANGAN', 400, { xabar: `«${k}» yuborilmaydi: aktor sessiyadan olinadi` });
  const aid = s.foydalanuvchi_id as number;
  const amal = b.amal;
  const sana = sanaOl(b.sana);
  if (sana === undefined) return fail('SANA_NOTOGRI', 400);

  if (amal === 'rahbar') {
    const rad = ruxsat(s, kid, true); if (rad) return rad;
    const limit = b.limit == null ? 50 : Math.min(Math.max(Math.trunc(Number(b.limit)) || 50, 1), 200);
    return rpcJavob(await rpc(ctx.env, 't2_narx_dinamika_rahbar_v1', { p_kompaniya_id: kid, p_actor_id: aid, p_sana: sana, p_limit: limit }));
  }
  if (amal === 'oqish' || amal === 'yangila') {
    const rad = ruxsat(s, kid, false); if (rad) return rad;
    const obyekt = butun(b.obyekt_id); if (!obyekt) return fail('OBYEKT_KERAK', 400);
    if (!(await obyektBormi(ctx.env, kid, obyekt))) return fail('TOPILMADI', 404);
    if (amal === 'yangila') {
      return rpcJavob(await rpc(ctx.env, 't2_narx_dinamika_yangila_v1',
        { p_kompaniya_id: kid, p_actor_id: aid, p_obyekt_id: obyekt, p_sana: sana, p_majbur: b.majbur === true, p_baza_sana: null }));
    }
    const kat = typeof b.kat === 'string' && b.kat.trim() ? b.kat.trim().slice(0, 40) : null;
    const lim = b.resurs_limit == null ? 50 : Math.min(Math.max(Math.trunc(Number(b.resurs_limit)) || 50, 1), 300);
    return rpcJavob(await rpc(ctx.env, 't2_narx_dinamika_v1',
      { p_kompaniya_id: kid, p_actor_id: aid, p_obyekt_id: obyekt, p_sana: sana, p_kat: kat, p_resurs_limit: lim }));
  }
  return fail('AMAL_NOMALUM', 400);
};
