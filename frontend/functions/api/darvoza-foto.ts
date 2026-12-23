/**
 * /api/darvoza-foto — darvoza yozuvi rasmi (mashina raqami, xavf): private R2 (R2_CANONICAL).
 * Nega alohida: umumiy hujjat yuklash document.write talab qiladi, qorovul va ishchida u YO'Q va bo'lmasligi kerak.
 * POST multipart: fayl (jpeg|png|webp, <= 2 MiB), operation_id. Kalit: dv/u<actor>/<operation_id>.<kengaytma> — faqat o'z prefiksida; yozuvga ulashni RPC tekshiradi.
 * GET ?kompaniya_id=&id= — rasm faqat t2_dv_foto_v1 ruxsat bergan odamga; R2 kaliti mijozga berilmaydi.
 */
import { tekshir } from '../_shared/auth';
import { r2Oqi, r2Yoz } from '../_shared/r2-saqlash';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { operationIdYaroqli } from '../_shared/yuk-tashish';
import { darvozaFotoPrefiks } from '../_shared/darvoza';

type Env = { SESSIYA_KALIT: string; SUPABASE_URL: string; SUPABASE_KEY: string; R2_CANONICAL?: R2Bucket };
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { 'Cache-Control': 'no-store' } });
const MAX = 2 * 1024 * 1024;
const TURLAR: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
/** Fayl boshidagi imzo bo'yicha haqiqiy tur: brauzer aytgan turga ishonilmaydi. */
const asliTur = (b: Uint8Array): string | null => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg'
  : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? 'image/png'
    : String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP' ? 'image/webp' : null;

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const sess = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  const actorId = Number(sess?.foydalanuvchi_id);
  if (!Number.isSafeInteger(actorId) || actorId <= 0) return json({ ok: false, code: 'AUTH_REQUIRED' }, 401);
  if (!ctx.env.R2_CANONICAL) return json({ ok: false, code: 'R2_YOQ' }, 503);
  let f: FormData;
  try { f = await ctx.request.formData(); } catch { return json({ ok: false, code: 'BODY_INVALID' }, 400); }
  const fayl = f.get('fayl') as unknown as { size: number; arrayBuffer: () => Promise<ArrayBuffer> } | string | null;
  const op = f.get('operation_id');
  if (!fayl || typeof fayl === 'string' || typeof fayl.arrayBuffer !== 'function' || !operationIdYaroqli(op)) return json({ ok: false, code: 'FAYL_KERAK' }, 400);
  if (fayl.size <= 0 || fayl.size > MAX) return json({ ok: false, code: 'HAJM_NOTOGRI' }, 400);
  const baytlar = await fayl.arrayBuffer();
  const tur = asliTur(new Uint8Array(baytlar));
  if (!tur) return json({ ok: false, code: 'TUR_NOTOGRI' }, 400);
  const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', baytlar))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const kalit = `${darvozaFotoPrefiks(actorId)}${op.toLowerCase()}.${TURLAR[tur]}`;
  try { await r2Yoz(ctx.env.R2_CANONICAL, kalit, baytlar, { httpMetadata: { contentType: tur } }); } catch { return json({ ok: false, code: 'SERVER_XATO' }, 500); }
  return json({ ok: true, r2_kalit: kalit, sha256 });
};

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const sess = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return json({ ok: false, code: 'AUTH_REQUIRED' }, 401);
  if (!ctx.env.R2_CANONICAL) return json({ ok: false, code: 'R2_YOQ' }, 503);
  const q = new URL(ctx.request.url).searchParams; const id = Number(q.get('id')); const kid = Number(q.get('kompaniya_id'));
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(kid) || kid <= 0) return json({ ok: false, code: 'FAYL_KERAK' }, 400);
  let j: { ok?: boolean; r2_kalit?: string } | null;
  try {
    const r = await fetch(supabaseBaseUrl(ctx.env.SUPABASE_URL) + '/rest/v1/rpc/t2_dv_foto_v1', {
      method: 'POST', headers: { apikey: ctx.env.SUPABASE_KEY, Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_kompaniya_id: kid, p_actor_id: Number(sess.foydalanuvchi_id), p_data: { id } }),
    });
    if (r.status === 404) return json({ ok: false, code: 'SERVER_YANGILANMAGAN' }, 503);
    if (!r.ok) return json({ ok: false, code: 'PERMISSION_DENIED' }, 403);
    j = await r.json();
  } catch { return json({ ok: false, code: 'SERVER_XATO' }, 500); }
  if (!j?.ok || typeof j.r2_kalit !== 'string' || !j.r2_kalit.startsWith('dv/u')) return json({ ok: false, code: 'TOPILMADI' }, 404);
  const obyekt = await r2Oqi(ctx.env.R2_CANONICAL, j.r2_kalit);
  if (!obyekt) return json({ ok: false, code: 'FAYL_TOPILMADI' }, 404);
  const tur = obyekt.httpMetadata?.contentType;
  return new Response(obyekt.body, { headers: { 'Content-Type': TURLAR[tur] ? tur : 'application/octet-stream', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
};
