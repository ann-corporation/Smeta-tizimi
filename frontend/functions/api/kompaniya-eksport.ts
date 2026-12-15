/**
 * /api/kompaniya-eksport — «Hammasini yuklab olish» (kompaniya sozlamalari): ZIP, domen boshiga bitta .xlsx, OQIM bilan.
 *  POST {kompaniya_id, operation_id}  -> {ok, id}   (rol: boss/admin/superadmin; soatiga 1 ta / kompaniya; audit — t2_kompaniya_eksport_boshla_v1)
 *  GET  ?id=<eksport id>              -> ZIP oqimi (faqat shu aktor, 15 daqiqa ichida, bir marta)
 * Token narxi YO'Q (bepul). Actor FAQAT sessiyadan. Ma'lumot service_role bilan o'qiladi, lekin faqat shu kompaniyaniki (kompaniya_id bazadan, so'rovdan emas).
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { rpcData, type AgentRpcEnv } from '../_shared/agent-rpc';
import { eksportOqimi } from '../_shared/kompaniya-eksport';

type Env = AgentRpcEnv & { SESSIYA_KALIT: string };
const JAVOB = { headers: { 'Cache-Control': 'no-store' } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const xato = (m: string, status = 400, code?: string, qo: Record<string, unknown> = {}) => Response.json({ ok: false, error: m, ...(code ? { code } : {}), ...qo }, { status, ...JAVOB });

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return xato('Server sozlanmagan', 503);
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return xato('Kirish talab qilinadi', 401);
  const id = Number(sess.foydalanuvchi_id);
  return Number.isSafeInteger(id) && id > 0 ? id : xato('Sessiyada foydalanuvchi yoʼq', 401);
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const origin = ctx.request.headers.get('Origin');
  if (ctx.request.headers.get('Sec-Fetch-Site') === 'cross-site' || (origin && origin !== new URL(ctx.request.url).origin)) return xato('Origin notoʼgʼri', 403, 'ORIGIN_INVALID');
  const a = await actor(ctx); if (a instanceof Response) return a;
  let so: Record<string, unknown> = {};
  try { so = await ctx.request.json(); } catch { return xato('Notoʼgʼri soʼrov'); }
  if (!sonmi(so.kompaniya_id)) return xato('Kompaniyani tanlang');
  if (!UUID.test(String(so.operation_id ?? ''))) return xato('operation_id (uuid) kerak');
  const r = await rpcData(ctx.env, 't2_kompaniya_eksport_boshla_v1', { p_actor_id: a, p_kompaniya_id: Number(so.kompaniya_id), p_operation_id: String(so.operation_id) });
  if (!r.ok) {
    const code = String(r.data.code ?? '');
    return xato(String(r.data.error ?? 'Boshlanmadi'), code === 'LIMIT_SOAT' ? 429 : code === 'RUXSAT_YOQ' ? 403 : r.status, code, r.data.keyingi ? { keyingi: r.data.keyingi } : {});
  }
  return Response.json({ ok: true, id: r.data.id }, JAVOB);
};

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  const id = new URL(ctx.request.url).searchParams.get('id');
  if (!sonmi(id)) return xato('id kerak');
  const t = await rpcData(ctx.env, 't2_kompaniya_eksport_tekshir_v1', { p_actor_id: a, p_id: Number(id) });
  if (!t.ok || !sonmi(t.data.kompaniya_id)) return xato(t.data.code === 'ESKIRGAN' ? 'Yuklab olish muddati tugadi — qaytadan boshlang' : 'Topilmadi', t.data.code === 'ESKIRGAN' ? 410 : 404, String(t.data.code ?? ''));
  const kid = Number(t.data.kompaniya_id);
  const nom = String(t.data.kompaniya ?? 'kompaniya').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'kompaniya';
  const oqim = eksportOqimi(ctx.env, kid, async (n, e) => {
    if (e) console.error('[kompaniya-eksport]', kid, e instanceof Error ? e.message : 'xato');
    await rpcData(ctx.env, 't2_kompaniya_eksport_tugat_v1', { p_actor_id: a, p_id: Number(id), p_holat: n ? 'tugadi' : 'xato', p_qatorlar: n ? { fayllar: n.fayllar, sorovlar: n.sorovlar, qisqartirilgan: n.qisqartirilgan } : null }).catch(() => undefined);
  });
  return new Response(oqim, { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="qurai-${nom}-${new Date().toISOString().slice(0, 10)}.zip"`, 'Cache-Control': 'no-store' } });
};
