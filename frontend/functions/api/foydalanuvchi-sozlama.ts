/**
 * foydalanuvchi-sozlama.ts — ODAMNING SOZLAMALARI qurilmadan qurilmaga (egasi 20.12: «bir marta kiritish»).
 *
 *   GET                                  — odamning barcha sozlamasi (t2_sozlama_ol_v1). Klient buni sessiyada BIR marta o'qiydi (polling yo'q).
 *   POST { kalit, kompaniya_id?, qiymat, operation_id? }
 *                                        — bitta sozlamani saqlash (t2_sozlama_yoz_v1). `qiymat: null` — o'chirish.
 * Kalit yopiq ro'yxatdan (bazada ham tekshiriladi). Actor HAR DOIM sessiyadan; shaxs darajasi — kompaniya ruxsati kerak emas
 * (SCOPED_APIS: sessiya + vakolat middleware'da; permission-policy da aniq ruxsat yo'q — shaxsiy-ish-joyi bilan bir xil).
 * Kompaniya berilsa — faol a'zolik bazada tekshiriladi. Yozish tabiatan idempotent (bir xil qiymat qatorga tegmaydi).
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { shaxsiyRpcAniq } from '../_shared/shaxsiy-ish-joyi';
import { rpcXatoJavob } from './shaxsiy-ish-joyi';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string };
const JAVOB = { headers: { 'Cache-Control': 'no-store' } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const SOZLAMA_KALITLARI = ['oxirgi_obyekt', 'narx_hudud', 'royxat_korinish'] as const;

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503, ...JAVOB });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401, ...JAVOB });
  const id = sess.foydalanuvchi_id;
  if (!Number.isSafeInteger(id) || (id as number) <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, { status: 401, ...JAVOB });
  return id as number;
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  const x = await shaxsiyRpcAniq<Record<string, unknown>>(ctx.env, 't2_sozlama_ol_v1', { p_actor_id: a });
  if (!('d' in x)) return rpcXatoJavob(x);
  return Response.json(x.d, { status: x.d.ok === true ? 200 : 400, ...JAVOB });
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  let so: Record<string, unknown> = {};
  try { so = await ctx.request.json(); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri so‘rov' }, { status: 400, ...JAVOB }); }
  const kalit = String(so.kalit ?? '');
  if (!(SOZLAMA_KALITLARI as readonly string[]).includes(kalit)) return Response.json({ ok: false, code: 'KALIT_NOTOGRI', error: 'Sozlama kaliti noto‘g‘ri' }, { status: 400, ...JAVOB });
  const q = so.qiymat;
  if (q !== null && (typeof q !== 'object' || Array.isArray(q))) return Response.json({ ok: false, code: 'QIYMAT_NOTOGRI', error: 'Qiymat obyekt yoki null bo‘lishi kerak' }, { status: 400, ...JAVOB });
  if (JSON.stringify(q).length > 4000) return Response.json({ ok: false, code: 'QIYMAT_KATTA', error: 'Qiymat juda katta' }, { status: 400, ...JAVOB });
  const kid = so.kompaniya_id == null || so.kompaniya_id === '' ? null : Number(so.kompaniya_id);
  if (kid != null && (!Number.isSafeInteger(kid) || kid <= 0)) return Response.json({ ok: false, code: 'REQUEST_INVALID', error: 'kompaniya_id noto‘g‘ri' }, { status: 400, ...JAVOB });
  const opId = typeof so.operation_id === 'string' && UUID.test(so.operation_id) ? so.operation_id : crypto.randomUUID();
  const x = await shaxsiyRpcAniq<Record<string, unknown>>(ctx.env, 't2_sozlama_yoz_v1', { p_actor_id: a, p_kompaniya_id: kid, p_kalit: kalit, p_qiymat: q, p_operation_id: opId });
  if (!('d' in x)) return rpcXatoJavob(x);
  return Response.json(x.d, { status: x.d.ok === true ? 200 : 400, ...JAVOB });
};
