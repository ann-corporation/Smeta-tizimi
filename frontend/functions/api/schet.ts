/**
 * /api/schet — token sotib olish uchun «Hisob raqam to'lovi uchun schet» (B2B; mijoz tomoni).
 *  GET  ?kompaniya_id=N                     -> kompaniyaning schetlari + bizning rekvizit tayyormi (rekvizitning o'zi mijozga schet snapshotida keladi)
 *  POST {kompaniya_id, paket_kod, operation_id} -> schet yaratadi (summa/token paketdan; rekvizit snapshot). Rekvizit yo'q bo'lsa — halol xabar (REKVIZIT_YOQ).
 * Superadmin qarori (to'landi/bekor) va bizning rekvizitlar — /api/boshqaruv (schetlar, rekvizit, schet_holat, rekvizit_saqla).
 * Actor FAQAT sessiyadan; a'zolik/rekvizit/limit — bazada (t2_token_schet_*_v1).
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { rpcData, type AgentRpcEnv } from '../_shared/agent-rpc';
import { sinovRejimi, sinovYopiq } from '../_shared/rejim';

type Env = AgentRpcEnv & { SESSIYA_KALIT: string };
const JAVOB = { headers: { 'Cache-Control': 'no-store' } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const xato = (m: string, status = 400, code?: string) => Response.json({ ok: false, error: m, ...(code ? { code } : {}) }, { status, ...JAVOB });

const KOD_MATNI: Record<string, string> = {
  REKVIZIT_YOQ: 'Platforma rekvizitlari hali kiritilmagan — schet berib boʻlmaydi. Administrator bilan bogʻlaning.',
  MIJOZ_REKVIZIT_YOQ: 'Kompaniya profilida nomi va STIR (INN) kiritilmagan — avval kompaniya sozlamalarini toʻldiring.',
  PAKET_NARX_PLACEHOLDER: 'Paket narxi hali tasdiqlanmagan — schet vaqtincha yopiq.',
  KUTILAYOTGAN_KOP: 'Kutilayotgan schetlar juda koʻp — avvalgilari toʻlansin yoki bekor qilinsin.',
  PAKET_YOQ: 'Paket topilmadi',
  COMPANY_ACCESS_DENIED: 'Bu kompaniyaga ruxsat yoʼq',
};

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return xato('Server sozlanmagan', 503);
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return xato('Kirish talab qilinadi', 401);
  const id = Number(sess.foydalanuvchi_id);
  return Number.isSafeInteger(id) && id > 0 ? id : xato('Sessiyada foydalanuvchi yoʼq', 401);
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  const k = new URL(ctx.request.url).searchParams.get('kompaniya_id');
  if (!sonmi(k)) return xato('Kompaniyani tanlang');
  const r = await rpcData(ctx.env, 't2_token_schet_royxat_v1', { p_actor_id: a, p_kompaniya_id: Number(k) });
  return Response.json(r.data, { status: r.status, ...JAVOB });
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const origin = ctx.request.headers.get('Origin');
  if (ctx.request.headers.get('Sec-Fetch-Site') === 'cross-site' || (origin && origin !== new URL(ctx.request.url).origin)) return xato('Origin notoʼgʼri', 403, 'ORIGIN_INVALID');
  const a = await actor(ctx); if (a instanceof Response) return a;
  if (sinovRejimi()) return sinovYopiq();   // sinov rejimi: mijozga schet berilmaydi (rejim: "ishchi" da qaytadi); sessiya/origin tekshiruvidan keyin
  let so: Record<string, unknown> = {};
  try { so = await ctx.request.json(); } catch { return xato('Notoʼgʼri soʼrov'); }
  if (!sonmi(so.kompaniya_id)) return xato('Kompaniyani tanlang');
  if (!/^[a-z0-9_]{2,40}$/.test(String(so.paket_kod ?? ''))) return xato('Paketni tanlang');
  if (!UUID.test(String(so.operation_id ?? ''))) return xato('operation_id (uuid) kerak');
  const r = await rpcData(ctx.env, 't2_token_schet_yarat_v1', { p_actor_id: a, p_kompaniya_id: Number(so.kompaniya_id), p_paket_kod: String(so.paket_kod), p_operation_id: String(so.operation_id) });
  if (!r.ok) {
    const code = String(r.data.code ?? '');
    return Response.json({ ok: false, code, error: KOD_MATNI[code] ?? String(r.data.error ?? 'Schet yaratilmadi') }, { status: r.status, ...JAVOB });
  }
  return Response.json({ ok: true, id: r.data.id, raqam: r.data.raqam ?? null, takror: r.data.takror === true }, JAVOB);
};
