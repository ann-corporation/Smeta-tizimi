/**
 * kutilmoqda.ts — «SIZDAN KUTILMOQDA» shlyuzi (S1, EKOTIZIM_ARXITEKTURA_V3 §6.2 poydevor (a)). FAQAT O'QISH, bitta RPC: t2_kutilmoqda_v1.
 *
 * /api/hujjat-aylanish kabi: ixtiyoriy RPC nomi qabul qilinmaydi, actor HAR DOIM sessiyadan, a'zolik/ruxsat/obyekt doirasi BAZADA
 * (RPC birinchi qatori). Shlyuz ruxsat bermaydi — faqat tekshirilgan parametrlarni uzatadi.
 * Kirish: middleware (SCOPED_APIS + requestPermission) — kompaniyaning faol a'zosi (`company.read`); qaysi rol qaysi tugmani
 * ko'rishi RPC javobidagi `amallar` da (tasdiqlash/rad — hujjat aylanishi «qaror» rollari: superadmin, admin, boss, rahbar,
 * director, pto, buyurtmachi, inspektor).
 * «O'qildi» belgisi bu yerda YOZILMAYDI: mavjud /api/hujjat-aylanish (amal=bildirishnoma_oqildi) ishlatiladi.
 *
 *   GET /api/kutilmoqda?kompaniya_id=7[&limit=50][&offset=0][&obyekt_id=31]
 *   GET /api/kutilmoqda?kompaniya_id=7&korinish=texnik[&tur=f2][&limit=50][&offset=0]   -> t2_texnik_qaror_navbat_v1 (f2.approve yoki quality.decide bazada)
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string };
type Yuk = Record<string, unknown>;

export const RPC_NOMI = 't2_kutilmoqda_v1';
/** Texnik qarorlar navbati (bosh muhandis): shu navbat + ichki nazorat, AOSR qoralama, predpisaniya nazorati, chizma taklifi, smeta o'zgarishi. */
export const RPC_TEXNIK = 't2_texnik_qaror_navbat_v1';
const TEXNIK_TURLAR = new Set(['f2', 'hujjat', 'aosr', 'chizma', 'savol', 'predpisaniya', 'zamena']);
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;

/** Tekshirilgan RPC parametrlari yoki xato matni. */
export function kutilmoqdaYuki(q: URLSearchParams): Yuk | string {
  if (!sonmi(q.get('kompaniya_id'))) return 'kompaniya_id kerak';
  const lim = q.get('limit'); const off = q.get('offset'); const ob = q.get('obyekt_id');
  if (lim != null && !sonmi(lim)) return 'limit noto‘g‘ri';
  if (off != null && off !== '' && (!Number.isSafeInteger(Number(off)) || Number(off) < 0)) return 'offset noto‘g‘ri';
  if (ob != null && ob !== '' && !sonmi(ob)) return 'obyekt_id noto‘g‘ri';
  return {
    p_kompaniya_id: Number(q.get('kompaniya_id')),
    p_limit: lim ? Math.min(Number(lim), 100) : 50,
    p_offset: off ? Math.min(Number(off), 500) : 0,
    p_obyekt_id: ob ? Number(ob) : null,
  };
}

/** `korinish=texnik` parametrlari: tur filtri va sahifa. */
export function texnikYuki(q: URLSearchParams): Yuk | string {
  const y = kutilmoqdaYuki(q);
  if (typeof y === 'string') return y;
  const tur = q.get('tur');
  if (tur && !TEXNIK_TURLAR.has(tur)) return 'tur noto‘g‘ri';
  const off = Number(q.get('offset') ?? 0);
  return { p_kompaniya_id: y.p_kompaniya_id, p_tur: tur || null, p_limit: y.p_limit, p_offset: Math.min(off, 2000) };
}

const JAVOB = { headers: { 'Cache-Control': 'no-store' } };

/** PostgREST xatosini tushunarli javobga aylantiradi (ichki matn sizdirilmaydi). */
export function xatoJavobi(text: string): { status: number; body: Yuk } {
  let code = '';
  try { code = (JSON.parse(text) as { code?: string }).code ?? ''; } catch { /* matn emas */ }
  if (code === '42501') return { status: 403, body: { ok: false, code: 'AZO_EMAS', error: 'Siz bu kompaniyaning faol a’zosi emassiz' } };
  if (code === '22023') return { status: 400, body: { ok: false, error: 'Noto‘g‘ri so‘rov' } };
  return { status: 502, body: { ok: false, error: 'Server xatosi' } };
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503 });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401 });
  const actor = sess.foydalanuvchi_id as number;
  if (!Number.isSafeInteger(actor) || actor <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, { status: 401 });
  const q = new URL(ctx.request.url).searchParams;
  const texnik = q.get('korinish') === 'texnik';
  const yuk = texnik ? texnikYuki(q) : kutilmoqdaYuki(q);
  if (typeof yuk === 'string') return Response.json({ ok: false, error: yuk }, { status: 400 });
  const r = await fetch(supabaseBaseUrl(ctx.env.SUPABASE_URL) + '/rest/v1/rpc/' + (texnik ? RPC_TEXNIK : RPC_NOMI), {
    method: 'POST', headers: { apikey: ctx.env.SUPABASE_KEY, Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_actor_id: actor, ...yuk }),
  });
  const text = await r.text();
  if (!r.ok) {
    if (texnik && /PGRST202/.test(text)) return Response.json({ ok: false, code: 'SERVER_YANGILANMAGAN', error: 'Bu navbat serverda hali yoqilmagan' }, { status: 503, ...JAVOB });
    if (texnik && /PERMISSION_DENIED/.test(text)) return Response.json({ ok: false, code: 'RUXSAT_YOQ', error: 'Texnik qaror chiqarish huquqi yo‘q' }, { status: 403, ...JAVOB });
    const e = xatoJavobi(text); return Response.json(e.body, { status: e.status, ...JAVOB }); }
  try { return Response.json(JSON.parse(text), JAVOB); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri javob' }, { status: 502, ...JAVOB }); }
};
