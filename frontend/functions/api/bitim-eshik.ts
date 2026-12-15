/**
 * bitim-eshik.ts — ikkinchi tomon eshigi shlyuzi (F7, docs/architecture/ekotizim/E10_BITIM_ESHIK.md). OMMAVIY (cookie sessiyasiz): kirish huquqi =
 * imzolangan taklif tokeni (kirishda) va keyin mehmon sessiya siri (body.sessiya). SCOPED_APIS da EMAS — o'z himoyasi:
 *   • faqat POST + JSON, tana ≤ 16 KB; ixtiyoriy RPC nomi qabul qilinmaydi (qat'iy 4 amal);
 *   • token/sessiya bazaga faqat sha256 xesh bo'lib boradi; token formati tekshiriladi;
 *   • limit bazada (_t2_kirish_limit_v1: token, IP-belgi, mehmon); javob no-store;
 *   • mehmon FAQAT o'z bitimini ko'radi, summa yo'q (baza RPC si). Pul/token yechilmaydi — hamma amal bepul.
 * POST { amal: 'kir', token, ism } -> { ok, sessiya }   (sir faqat shu javobda; brauzer localStorage ga saqlaydi)
 *      { amal: 'ol', sessiya } | { amal: 'karta', sessiya, qadam, turi, sarlavha, matn?, malumot?, ota_karta_id?, operation_id }
 *      { amal: 'karta_amal', sessiya, karta_id, amal_turi: 'imzola'|'korildi' }
 */
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { ipBelgi } from '../_shared/kirish-emailsiz';
import { TOKEN_RE, sessiyaSiri, sessiyaXesh, tokenXesh } from '../_shared/bitim-eshik';
import { ukEshikSorovi } from '../_shared/uk-topshirish';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string };
type Yuk = Record<string, unknown>;
const JAVOB = { headers: { 'Cache-Control': 'no-store' } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const musbat = (v: unknown) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
const matn = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null);

const HOLAT: Record<string, number> = { TAKLIF_YOQ: 404, SESSIYA_YOQ: 401, LIMIT: 429, MEHMON_LIMIT: 429, RUXSAT_YOQ: 403, SIZ_EMAS: 403, TOPILMADI: 404 };

export async function eshikRpc(env: Env, nom: string, yuk: Yuk): Promise<{ status: number; data: Yuk | null }> {
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL as string) + '/rest/v1/rpc/' + nom, {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY as string, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
    });
    const data = await r.json().catch(() => null) as Yuk | null;
    return { status: r.ok ? 200 : 502, data: r.ok ? data : null };
  } catch { return { status: 502, data: null }; }
}

function javob(d: Yuk | null, status: number): Response {
  if (!d) return Response.json({ ok: false, error: 'Server xatosi' }, { status: 502, ...JAVOB });
  if (d.ok === false) {
    const code = String(d.code ?? 'XATO');
    return Response.json({ ok: false, code }, { status: HOLAT[code] ?? 400, ...JAVOB });
  }
  return Response.json(d, { status, ...JAVOB });
}

/** Sof: so'rovdan RPC nomi + yuk (yoki xato matni). Sessiya xeshi chaqiruvchida qo'shiladi. */
export function eshikSorovi(b: Yuk, sessiyaX: string | null): { rpc: string; yuk: Yuk } | string {
  if (!sessiyaX) return 'sessiya kerak';
  switch (b.amal) {
    case 'ol': return { rpc: 't2_bitim_eshik_ol_v1', yuk: { p_sessiya_xesh: sessiyaX } };
    case 'karta': {
      const op = String(b.operation_id ?? '');
      if (!UUID.test(op)) return 'operation_id kerak';
      const sarlavha = matn(b.sarlavha, 200)?.trim();
      if (!sarlavha) return 'sarlavha kerak';
      const malumot = b.malumot && typeof b.malumot === 'object' && !Array.isArray(b.malumot) ? b.malumot : null;
      if (malumot && JSON.stringify(malumot).length > 6000) return 'malumot katta';
      return { rpc: 't2_bitim_eshik_karta_qosh_v1', yuk: {
        p_sessiya_xesh: sessiyaX, p_qadam: String(b.qadam ?? ''), p_turi: String(b.turi ?? ''), p_sarlavha: sarlavha, p_matn: matn(b.matn, 4000),
        p_malumot: malumot, p_ota_karta_id: musbat(b.ota_karta_id), p_operation_id: op } };
    }
    case 'karta_amal': {
      const id = musbat(b.karta_id);
      if (!id) return 'karta_id kerak';
      return { rpc: 't2_bitim_eshik_karta_amal_v1', yuk: { p_sessiya_xesh: sessiyaX, p_karta_id: id, p_amal: String(b.amal_turi ?? '') } };
    }
    default: return ukEshikSorovi(b, sessiyaX) ?? 'amal noma\'lum';
  }
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503, ...JAVOB });
  if (Number(ctx.request.headers.get('Content-Length') || 0) > 16384) return Response.json({ ok: false, error: 'Tana katta' }, { status: 413, ...JAVOB });
  if (!/application\/json/i.test(ctx.request.headers.get('Content-Type') || '')) return Response.json({ ok: false, error: 'JSON kerak' }, { status: 400, ...JAVOB });
  let b: Yuk;
  try { const p = await ctx.request.json(); if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('x'); b = p as Yuk; }
  catch { return Response.json({ ok: false, error: 'Noto‘g‘ri tana' }, { status: 400, ...JAVOB }); }

  if (b.amal === 'kir') {
    const token = String(b.token ?? '');
    if (!TOKEN_RE.test(token)) return Response.json({ ok: false, code: 'TAKLIF_YOQ' }, { status: 404, ...JAVOB });
    const sir = sessiyaSiri();
    const r = await eshikRpc(ctx.env, 't2_bitim_eshik_kir_v1', {
      p_token_xesh: await tokenXesh(token), p_sessiya_xesh: await sessiyaXesh(sir), p_ism: matn(b.ism, 80),
      p_telegram_user_id: null, p_telegram_chat_id: null, p_ip_belgi: await ipBelgi(ctx.request),
    });
    if (!r.data || r.data.ok === false) return javob(r.data, r.status);
    return Response.json({ ok: true, sessiya: sir, bitim_id: r.data.bitim_id, tomon_rol: r.data.tomon_rol }, JAVOB);
  }

  const sir = typeof b.sessiya === 'string' && TOKEN_RE.test(b.sessiya) ? b.sessiya : null;
  const s = eshikSorovi(b, sir ? await sessiyaXesh(sir) : null);
  if (typeof s === 'string') return Response.json({ ok: false, error: s }, { status: 400, ...JAVOB });
  const r = await eshikRpc(ctx.env, s.rpc, s.yuk);
  return javob(r.data, r.status);
};
