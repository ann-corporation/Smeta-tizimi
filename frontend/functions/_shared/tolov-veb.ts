/**
 * tolov-veb.ts — token to'lovining veb tomoni (sessiya aktori): buyurtma yaratish + provayder checkout URL, holat (ETag), sozlama.
 * Aktor FAQAT sessiyadan; a'zolik RPC ichida (t2_actor_kompaniya_azo_tekshir). Summa/token hech qachon mijozdan olinmaydi: faqat paket kodi.
 */
import { tekshir } from './auth';
import { md5Hex } from './md5';
import { sinovRejimi, sinovYopiq } from './rejim';
import { saytUrl } from './telegram';
import { clickCheckoutUrl, clickYoqilgan, OCHIRILGAN, paymeCheckoutUrl, paymeYoqilgan, supabaseRpc, tolovSinov, type TolovEnv, type TolovRpc } from './tolov-provayder';

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NOSTORE = { 'Cache-Control': 'no-store' };
const json = (b: unknown, status = 200, h: Record<string, string> = NOSTORE) => Response.json(b, { status, headers: h });

async function aktor(req: Request, env: TolovEnv): Promise<number | Response> {
  const sess = await tekshir(req.headers.get('Cookie'), env.SESSIYA_KALIT ?? '');
  const id = sess ? Number((sess as { foydalanuvchi_id?: unknown }).foydalanuvchi_id) : NaN;
  if (!Number.isSafeInteger(id) || id <= 0) return json({ ok: false, code: 'AUTH_REQUIRED', error: 'Kirish talab qilinadi.' }, 401);
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return json({ ok: false, code: 'CONFIG' }, 500);
  return id;
}
const rpcXatoJavob = (e: unknown) => (/RPC_4\d\d/.test(String((e as Error)?.message)) ? json({ ok: false, code: 'RUXSAT_YOQ', error: 'Bu amal uchun ruxsat yoʻq.' }, 403) : json({ ok: false, code: 'TIZIM', error: 'Vaqtincha xato. Qayta urinib koʻring.' }, 502));

const BUYURTMA_XATO: Record<string, [number, string]> = {
  PAKET_YOQ: [404, 'Paket topilmadi.'], PAKET_NARX_PLACEHOLDER: [409, 'Paket narxi hali tasdiqlanmagan — administrator bilan bogʻlaning.'],
  USUL_NOTOGRI: [400, 'Toʻlov usuli notoʻgʻri.'], KUTILAYOTGAN_KOP: [429, 'Kutilayotgan soʻrovlar juda koʻp — avvalgilari koʻrib chiqilsin.'], OPERATION_ID_REQUIRED: [400, 'Operatsiya identifikatori kerak.'],
};

/** POST /api/tolov/buyurtma {kompaniya_id, paket_kod, usul: 'payme'|'click', operation_id, til?} -> {ok, sorov_id, url}. */
export async function buyurtmaYarat(req: Request, env: TolovEnv, rpc: TolovRpc = supabaseRpc(env)): Promise<Response> {
  const a = await aktor(req, env); if (a instanceof Response) return a;
  if (sinovRejimi()) return sinovYopiq();   // sessiya tekshiruvidan KEYIN: sessiyasiz so'rov avvalgidek 401
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) return json({ ok: false, code: 'SOROV_NOTOGRI' }, 415);
  let b: Record<string, unknown>;
  try { b = await req.json() as Record<string, unknown>; } catch { return json({ ok: false, code: 'SOROV_NOTOGRI' }, 400); }
  const kid = Number(b.kompaniya_id);
  if (!Number.isSafeInteger(kid) || kid <= 0 || !/^[a-z0-9_]{2,30}$/.test(String(b.paket_kod ?? '')) || !uuidRe.test(String(b.operation_id ?? '')) || (b.usul !== 'payme' && b.usul !== 'click')) {
    return json({ ok: false, code: 'SOROV_NOTOGRI', error: 'Paket, usul va operatsiya talab qilinadi.' }, 400);
  }
  if (b.usul === 'payme' ? !paymeYoqilgan(env) : !clickYoqilgan(env)) return OCHIRILGAN();
  let r: Record<string, unknown>;
  try { r = await rpc('t2_token_tolov_onlayn_yarat_v1', { p_actor_id: a, p_kompaniya_id: kid, p_paket_kod: String(b.paket_kod), p_usul: b.usul, p_operation_id: b.operation_id }); }
  catch (e) { return rpcXatoJavob(e); }
  if (r.ok !== true) { const [st, msg] = BUYURTMA_XATO[String(r.code)] ?? [400, 'Buyurtma yaratilmadi.']; return json({ ok: false, code: r.code, error: msg }, st); }
  const sorovId = Number(r.sorov_id); const tiyin = Number(r.summa_tiyin);
  if (r.holat !== 'kutilmoqda') return json({ ok: false, code: 'ALLAQACHON_HAL_QILINGAN', sorov_id: sorovId, holat: r.holat }, 409);
  const qaytish = `${saytUrl(env)}/admin/tokenlar?tolov=${sorovId}`;
  const til = b.til === 'ru' || b.til === 'en' ? b.til : 'uz';
  const url = b.usul === 'payme' ? paymeCheckoutUrl(env, { sorovId, tiyin, qaytishUrl: qaytish, til }) : clickCheckoutUrl(env, { sorovId, tiyin, qaytishUrl: qaytish });
  return json({ ok: true, sorov_id: sorovId, url, summa_tiyin: tiyin });
}

/** GET /api/tolov/holat?sorov=ID — qaytish sahifasi (ETag/304: o'zgarmasa yengil). */
export async function buyurtmaHolat(req: Request, env: TolovEnv, rpc: TolovRpc = supabaseRpc(env)): Promise<Response> {
  const a = await aktor(req, env); if (a instanceof Response) return a;
  const sid = Number(new URL(req.url).searchParams.get('sorov'));
  if (!Number.isSafeInteger(sid) || sid <= 0) return json({ ok: false, code: 'SOROV_NOTOGRI' }, 400);
  let r: Record<string, unknown>;
  try { r = await rpc('t2_token_tolov_holat_v1', { p_actor_id: a, p_sorov_id: sid }); } catch (e) { return rpcXatoJavob(e); }
  if (r.ok !== true) return json({ ok: false, code: r.code ?? 'TOPILMADI' }, 404);
  const tana = JSON.stringify({ ok: true, sorov_id: r.sorov_id, holat: r.holat, usul: r.usul, token: r.token, summa_som: r.summa_som, tranzaksiya_holat: r.tranzaksiya_holat ?? null, balans: r.balans });
  const etag = '"' + md5Hex(tana) + '"';
  const h = { 'Cache-Control': 'private, no-cache', ETag: etag, 'Content-Type': 'application/json' };
  if (req.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers: h });
  return new Response(tana, { status: 200, headers: h });
}

/** GET /api/tolov/sozlama — qaysi provayder yoqilgan (UI yashiradi) + paket placeholder belgilari. Sirlar HECH QACHON qaytmaydi. */
export async function tolovSozlama(req: Request, env: TolovEnv, rpc: TolovRpc = supabaseRpc(env)): Promise<Response> {
  const a = await aktor(req, env); if (a instanceof Response) return a;
  const payme = !sinovRejimi() && paymeYoqilgan(env); const click = !sinovRejimi() && clickYoqilgan(env);
  let paketlar: unknown[] = [];
  if (payme || click) { try { const r = await rpc('t2_token_tolov_paket_holat_v1', {}); paketlar = Array.isArray(r) ? r : []; } catch { /* narx belgisi bo'lmasa UI paketni baribir ko'rsatadi, buyurtma serverda tekshiriladi */ } }
  return json({ ok: true, payme, click, sinov: tolovSinov(env), paketlar });
}
