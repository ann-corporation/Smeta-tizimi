/**
 * /api/kamchilik — «Kamchilik ayting» (foydalanuvchi tomoni).
 *  POST {kompaniya_id, matn, rozilik:true, iz:{...}, skrin_hujjat_id?, obyekt_id?, operation_id}: kamchilikni qayd etadi (AI triage FON navbatda — bu yerda model chaqirilmaydi).
 *  GET: foydalanuvchining O'Z kamchiliklari (actor har doim sessiyadan; boshqa odamniki ko'rinmaydi).
 * Izni server qayta tozalaydi (mijozga ishonilmaydi); a'zolik, obyekt chizig'i, rate limit, audit — bazada (t2_kamchilik_yubor_v1).
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { rpcData, type AgentRpcEnv } from '../_shared/agent-rpc';
import { izniTozala } from '../_shared/kamchilik';

type Env = AgentRpcEnv & { SESSIYA_KALIT: string };
const JAVOB = { headers: { 'Cache-Control': 'no-store' } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const xato = (m: string, status = 400, code?: string) => Response.json({ ok: false, error: m, ...(code ? { code } : {}) }, { status, ...JAVOB });

const KOD_MATNI: Record<string, string> = {
  ROZILIK_KERAK: 'Yuborish uchun yig\'iladigan ma\'lumotga rozilik bering',
  MATN_QISQA: 'Kamchilikni kamida bir necha so\'z bilan yozing',
  LIMIT_SOAT: 'Juda tez-tez yubordingiz — bir ozdan keyin urinib ko\'ring',
  LIMIT_KUN: 'Bugungi yuborish limiti tugadi — ertaga davom eting',
  SKRIN_BEGONA: 'Skrinshot topilmadi',
  COMPANY_ACCESS_DENIED: 'Bu kompaniyaga ruxsat yo\'q',
};

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return xato('Server sozlanmagan', 503);
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return xato('Kirish talab qilinadi', 401);
  const id = Number(sess.foydalanuvchi_id);
  return Number.isSafeInteger(id) && id > 0 ? id : xato('Sessiyada foydalanuvchi yo\'q', 401);
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  const r = await rpcData(ctx.env, 't2_kamchilik_mening_v1', { p_actor_id: a });
  return Response.json(r.data, { status: r.status, ...JAVOB });
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  let so: Record<string, unknown> = {};
  try { so = await ctx.request.json(); } catch { return xato('Noto\'g\'ri so\'rov'); }
  if (!sonmi(so.kompaniya_id)) return xato('Kompaniyani tanlang');
  if (!UUID.test(String(so.operation_id ?? ''))) return xato('operation_id (uuid) kerak');
  if (so.rozilik !== true) return xato(KOD_MATNI.ROZILIK_KERAK, 400, 'ROZILIK_KERAK');
  const matn = String(so.matn ?? '').trim();
  if (matn.length < 3 || matn.length > 4000) return xato(KOD_MATNI.MATN_QISQA, 400, 'MATN_QISQA');
  const iz = izniTozala(so.iz);
  const r = await rpcData(ctx.env, 't2_kamchilik_yubor_v1', {
    p_actor_id: a, p_kompaniya_id: Number(so.kompaniya_id), p_matn: matn, p_sahifa: iz.sahifa, p_obyekt_id: sonmi(so.obyekt_id) ? Number(so.obyekt_id) : null,
    p_versiya: iz.versiya, p_qurilma: iz.qurilma, p_harakatlar: iz.harakatlar, p_xatolar: iz.xatolar, p_api_xatolar: iz.api_xatolar,
    p_skrin_hujjat_id: sonmi(so.skrin_hujjat_id) ? Number(so.skrin_hujjat_id) : null, p_rozilik: true, p_operation_id: String(so.operation_id),
  });
  if (!r.ok) {
    const code = String(r.data.code ?? '');
    return Response.json({ ok: false, code, error: KOD_MATNI[code] ?? String(r.data.error ?? 'Yuborilmadi') }, { status: code.startsWith('LIMIT') ? 429 : r.status, ...JAVOB });
  }
  return Response.json({ ok: true, id: r.data.id, takror: r.data.takror === true }, JAVOB);
};
