/**
 * bitim.ts — Bitim reestri shlyuzi (3-bosqich «Obyekt va bitim», docs/architecture/ekotizim/E9_BITIM_REESTR.md). FAQAT O'QISH.
 *
 * /api/kutilmoqda kabi: ixtiyoriy RPC nomi qabul qilinmaydi, actor HAR DOIM sessiyadan. Kirish: middleware (SCOPED_APIS + requestPermission)
 * — `kompaniya_id` (aktorning ish joyi) bo'yicha `company.read`; `obyekt_id` bo'lsa middleware uning egasi kompaniyasini ham tekshiradi.
 * Bitim kompaniyalararo bo'lgani uchun «tomonmi» qoidasi BAZADA (t2_bitim_*_v1 birinchi qatorlari): tomon bo'lmagan kompaniyaga
 * bitim mavjudligi ham bildirilmaydi (TOPILMADI). Shlyuz ruxsat bermaydi — faqat tekshirilgan parametrlarni uzatadi.
 *
 *   GET /api/bitim?kompaniya_id=7[&obyekt_id=31]        -> t2_bitim_royxat_v1 (faqat o'z bitimlari, summasiz)
 *   GET /api/bitim?kompaniya_id=7&bitim_id=12           -> t2_bitim_ol_v1
 *   GET /api/bitim?kompaniya_id=7&obyekt_id=31&pasport=1 -> t2_obyekt_pasport_v1
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string };
type Yuk = Record<string, unknown>;

export const RPC = { royxat: 't2_bitim_royxat_v1', ol: 't2_bitim_ol_v1', pasport: 't2_obyekt_pasport_v1', umumiy: 't2_bitim_obyektlarim_v1' } as const;
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;

/** So'rovdan RPC nomi va tekshirilgan parametrlar yoki xato matni. */
export function bitimSorovi(q: URLSearchParams): { rpc: string; yuk: Yuk } | string {
  if (!sonmi(q.get('kompaniya_id'))) return 'kompaniya_id kerak';
  const k = Number(q.get('kompaniya_id'));
  const ob = q.get('obyekt_id'); const bid = q.get('bitim_id');
  if (ob != null && ob !== '' && !sonmi(ob)) return 'obyekt_id noto‘g‘ri';
  if (bid != null && bid !== '' && !sonmi(bid)) return 'bitim_id noto‘g‘ri';
  // umumiy=1: obyekt umumiy maydon — foydalanuvchi a'zolik yoki bitim orqali bog'langan hamma obyektlar va munosabati (t2_bitim_obyektlarim_v1, pulsiz)
  if (q.get('umumiy') === '1') return { rpc: RPC.umumiy, yuk: { p_sinov: false } };
  if (bid) return { rpc: RPC.ol, yuk: { p_kompaniya_id: k, p_bitim_id: Number(bid) } };
  if (q.get('pasport') === '1') {
    if (!ob) return 'obyekt_id kerak';
    return { rpc: RPC.pasport, yuk: { p_kompaniya_id: k, p_obyekt_id: Number(ob) } };
  }
  return { rpc: RPC.royxat, yuk: { p_kompaniya_id: k, p_obyekt_id: ob ? Number(ob) : null } };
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
  const s = bitimSorovi(new URL(ctx.request.url).searchParams);
  if (typeof s === 'string') return Response.json({ ok: false, error: s }, { status: 400 });
  const r = await fetch(supabaseBaseUrl(ctx.env.SUPABASE_URL) + '/rest/v1/rpc/' + s.rpc, {
    method: 'POST', headers: { apikey: ctx.env.SUPABASE_KEY, Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_actor_id: actor, ...s.yuk }),
  });
  const text = await r.text();
  if (!r.ok) { const e = xatoJavobi(text); return Response.json(e.body, { status: e.status, ...JAVOB }); }
  try { return Response.json(JSON.parse(text), JAVOB); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri javob' }, { status: 502, ...JAVOB }); }
};
