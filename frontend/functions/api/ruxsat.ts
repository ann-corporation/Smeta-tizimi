/**
 * ruxsat.ts — obyekt ruxsatnomalari va kommunal texnik shartlar (TSh) reestri shlyuzi. Migratsiya 20270212004980.
 *
 * /api/bitim, /api/kutilmoqda kabi: ixtiyoriy RPC nomi qabul qilinmaydi (oq ro'yxat), actor HAR DOIM sessiyadan.
 * Kirish: middleware (SCOPED_APIS + requestPermission): GET — company.read, POST — document.write (kompaniya_id bo'yicha).
 * A'zolik, obyekt doirasi, tahrir roli (direktor/PTO/admin), tenant va holat qoidalari BAZADA (t2_obyekt_ruxsat_*_v1).
 * Fayl baytlari bu yerda EMAS: mavjud Disk (/api/hujjat-maydoni-yukla, R2) dan olingan fayl_id uzatiladi.
 *
 *   GET  /api/ruxsat?kompaniya_id=7[&obyekt_id=31][&limit=100]  -> t2_obyekt_ruxsat_royxat_v1
 *   POST { kompaniya_id, obyekt_id, id?, tur, beruvchi_nom?, raqam?, sana?, muddat?, holat?, masul_id?, fayl_id?, izoh?, operation_id } -> t2_obyekt_ruxsat_saqla_v1
 *        + ariza_sana (kalit bo'lsa) -> t2_obyekt_ruxsat_saqla_v2 (20270303164000)
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string };
type Yuk = Record<string, unknown>;

export const RPC = { royxat: 't2_obyekt_ruxsat_royxat_v1', saqla: 't2_obyekt_ruxsat_saqla_v1', saqla2: 't2_obyekt_ruxsat_saqla_v2' } as const;
export const TURLAR = ['qurilish_ruxsat', 'ekspertiza', 'gasn_xabarnoma', 'qabul_dalolatnoma', 'boshqa_ruxsat', 'elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh',
  /* 20270303164000 (hujjat katalogi, «ruxsat» guruhi kodlari): eski bazada RPC TUR_NOTOGRI qaytaradi. */
  'foydalanish_topshirish', 'yer_ajratish', 'shaharsozlik_hujjati', 'buzish_ruxsatnomasi', 'daraxt_kesish_ruxsati', 'yol_qazish_ruxsati', 'ekologiya_xulosa',
  'yong_xavfsizligi_xulosa', 'sanitariya_xulosa'] as const;
export const HOLATLAR = ['tayyorlanmoqda', 'ariza', 'amalda', 'rad', 'bekor'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SANA = /^\d{4}-\d{2}-\d{2}$/;
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const matn = (v: unknown, n: number) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, n));
const sana = (v: unknown) => (v == null || v === '' ? null : String(v));
const sanaYaroqsiz = (v: unknown) => v != null && v !== '' && !SANA.test(String(v));

/** GET so'rovidan RPC parametrlari yoki xato matni. */
export function ruxsatGet(q: URLSearchParams): { rpc: string; yuk: Yuk } | string {
  if (!sonmi(q.get('kompaniya_id'))) return 'kompaniya_id kerak';
  const ob = q.get('obyekt_id'); const lim = q.get('limit');
  if (ob != null && ob !== '' && !sonmi(ob)) return 'obyekt_id noto‘g‘ri';
  if (lim != null && lim !== '' && !sonmi(lim)) return 'limit noto‘g‘ri';
  return { rpc: RPC.royxat, yuk: { p_kompaniya_id: Number(q.get('kompaniya_id')), p_obyekt_id: ob ? Number(ob) : null, p_limit: lim ? Math.min(Number(lim), 200) : 100 } };
}

/** POST tanasidan RPC parametrlari yoki xato matni. */
export function ruxsatPost(b: Yuk): { rpc: string; yuk: Yuk } | string {
  if (!sonmi(b.kompaniya_id)) return 'kompaniya_id kerak';
  if (!sonmi(b.obyekt_id)) return 'obyekt_id kerak';
  if (b.id != null && b.id !== '' && !sonmi(b.id)) return 'id noto‘g‘ri';
  if (!TURLAR.includes(String(b.tur) as never)) return 'tur noto‘g‘ri';
  if (b.holat != null && b.holat !== '' && !HOLATLAR.includes(String(b.holat) as never)) return 'holat noto‘g‘ri';
  if (sanaYaroqsiz(b.sana) || sanaYaroqsiz(b.muddat) || sanaYaroqsiz(b.ariza_sana)) return 'sana YYYY-MM-DD bo‘lsin';
  for (const f of ['masul_id', 'fayl_id']) if (b[f] != null && b[f] !== '' && !sonmi(b[f])) return `${f} noto‘g‘ri`;
  const yangi = !sonmi(b.id);
  const opOk = UUID.test(String(b.operation_id || ''));
  if (yangi && !opOk) return 'operation_id UUID bo‘lishi kerak';
  // Ariza sanasi yuborilgan bo'lsagina kengaytirilgan RPC (klient buni server `kengaytma` bergandagina yuboradi).
  const ariza = 'ariza_sana' in b;
  return { rpc: ariza ? RPC.saqla2 : RPC.saqla, yuk: {
    p_kompaniya_id: Number(b.kompaniya_id), p_obyekt_id: Number(b.obyekt_id), p_ruxsat_id: yangi ? null : Number(b.id), p_tur: String(b.tur),
    p_beruvchi_nom: matn(b.beruvchi_nom, 160), p_raqam: matn(b.raqam, 60), p_sana: sana(b.sana), p_muddat: sana(b.muddat), p_holat: matn(b.holat, 20),
    p_masul_id: sonmi(b.masul_id) ? Number(b.masul_id) : null, p_fayl_id: sonmi(b.fayl_id) ? Number(b.fayl_id) : null, p_izoh: matn(b.izoh, 500),
    p_operation_id: opOk ? String(b.operation_id) : null, ...(ariza ? { p_ariza_sana: sana(b.ariza_sana) } : {}) } };
}

const JAVOB = { headers: { 'Cache-Control': 'no-store' } };

/** PostgREST xatosini tushunarli javobga aylantiradi (ichki matn sizdirilmaydi). */
export function xatoJavobi(text: string): { status: number; body: Yuk } {
  let code = '';
  try { code = (JSON.parse(text) as { code?: string }).code ?? ''; } catch { /* matn emas */ }
  if (code === '42501') return { status: 403, body: { ok: false, code: 'AZO_EMAS', error: 'Bu amal uchun ruxsat yo‘q' } };
  if (code === '22023') return { status: 400, body: { ok: false, error: 'Noto‘g‘ri so‘rov' } };
  if (code === 'PGRST202') return { status: 503, body: { ok: false, code: 'RUXSAT_YOQILMAGAN', error: 'Ruxsatnomalar reestri bu bazada hali yoqilmagan' } };
  return { status: 502, body: { ok: false, error: 'Server xatosi' } };
}

function originYaroqli(request: Request): boolean {
  if (request.headers.has('Authorization')) return true;
  if (request.headers.get('Sec-Fetch-Site') === 'cross-site') return false;
  const origin = request.headers.get('Origin');
  return !origin || origin === new URL(request.url).origin;
}

async function aktor(ctx: { request: Request; env: Env; data?: unknown }): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503 });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401 });
  const a = sess.foydalanuvchi_id as number;
  if (!Number.isSafeInteger(a) || a <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, { status: 401 });
  return a;
}

async function rpcChaqir(env: Env, rpc: string, yuk: Yuk): Promise<{ ok: boolean; status: number; body: Yuk }> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL as string) + '/rest/v1/rpc/' + rpc, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY as string, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(yuk),
  });
  const text = await r.text();
  if (!r.ok) { const e = xatoJavobi(text); return { ok: false, status: e.status, body: e.body }; }
  try { return { ok: true, status: 200, body: JSON.parse(text) as Yuk }; } catch { return { ok: false, status: 502, body: { ok: false, error: 'Noto‘g‘ri javob' } }; }
}

/** RPC ok:false kodlari -> HTTP holati (TOPILMADI 404, ROL_RUXSATSIZ 403, qolgani 400). */
const kodStatus = (b: Yuk) => (b.ok === false ? (b.code === 'TOPILMADI' ? 404 : b.code === 'ROL_RUXSATSIZ' ? 403 : 400) : 200);

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await aktor(ctx); if (a instanceof Response) return a;
  const s = ruxsatGet(new URL(ctx.request.url).searchParams);
  if (typeof s === 'string') return Response.json({ ok: false, error: s }, { status: 400 });
  const r = await rpcChaqir(ctx.env, s.rpc, { p_actor_id: a, ...s.yuk });
  return Response.json(r.body, { status: r.ok ? kodStatus(r.body) : r.status, ...JAVOB });
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  if (!originYaroqli(ctx.request)) return Response.json({ ok: false, error: 'Origin noto‘g‘ri' }, { status: 403 });
  const a = await aktor(ctx); if (a instanceof Response) return a;
  let b: Yuk;
  try { const p = await ctx.request.json(); if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('x'); b = p as Yuk; }
  catch { return Response.json({ ok: false, error: 'Tana noto‘g‘ri' }, { status: 400 }); }
  const s = ruxsatPost(b);
  if (typeof s === 'string') return Response.json({ ok: false, error: s }, { status: 400 });
  const r = await rpcChaqir(ctx.env, s.rpc, { p_actor_id: a, ...s.yuk });
  return Response.json(r.body, { status: r.ok ? kodStatus(r.body) : r.status, ...JAVOB });
};
