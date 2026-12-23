/**
 * /api/yuk-dalil — yetkazish/yuklash isboti (foto) va qabul qiluvchi imzosi: kichik rasm R2 (private, R2_CANONICAL) ga.
 * POST multipart: fayl (image/jpeg|png|webp, <= 2 MiB), operation_id (uuid). Kalit: yb/u<actor>/<operation_id>.<kengaytma> — faqat shu foydalanuvchi prefiksida.
 * Javob { ok, r2_kalit, sha256 } → keyin /api/yuk-tashish amal `dalil` (bron egaligini RPC tekshiradi). Kompaniya a'zoligi shart EMAS (yakka haydovchi).
 */
import { tekshir } from '../_shared/auth';
import { r2Oqi, r2Yoz } from '../_shared/r2-saqlash';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { dalilPrefiks, operationIdYaroqli } from '../_shared/yuk-tashish';

type Env = { SESSIYA_KALIT: string; SUPABASE_URL: string; SUPABASE_KEY: string; R2_CANONICAL?: R2Bucket };
const NO_STORE = { 'Cache-Control': 'no-store' };
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: NO_STORE });
const MAX = 2 * 1024 * 1024;
const TURLAR: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const sess = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
  if (!sess) return json({ ok: false, code: 'AUTH_REQUIRED' }, 401);
  if (!ctx.env.R2_CANONICAL) return json({ ok: false, code: 'R2_YOQ' }, 503);
  let f: FormData;
  try { f = await ctx.request.formData(); } catch { return json({ ok: false, code: 'BODY_INVALID' }, 400); }
  const fayl = f.get('fayl') as unknown as { type: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> } | string | null;
  const op = f.get('operation_id');
  if (!fayl || typeof fayl === 'string' || typeof fayl.arrayBuffer !== 'function' || !operationIdYaroqli(op)) return json({ ok: false, code: 'FAYL_KERAK' }, 400);
  const kengaytma = TURLAR[fayl.type];
  if (!kengaytma) return json({ ok: false, code: 'TUR_NOTOGRI' }, 400);
  if (fayl.size <= 0 || fayl.size > MAX) return json({ ok: false, code: 'HAJM_NOTOGRI' }, 400);
  const baytlar = await fayl.arrayBuffer();
  const xesh = [...new Uint8Array(await crypto.subtle.digest('SHA-256', baytlar))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const kalit = `${dalilPrefiks(Number(sess.foydalanuvchi_id))}${op}.${kengaytma}`;
  await r2Yoz(ctx.env.R2_CANONICAL, kalit, baytlar, { httpMetadata: { contentType: fayl.type } });
  return json({ ok: true, r2_kalit: kalit, sha256: xesh });
};

/** GET ?dalil=<id> — foto faqat reys qatnashchisiga (ruxsatni t2_yb_p4_dalil_ol_v1 tekshiradi); R2 kaliti mijozga berilmaydi. */
export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const sess = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
  if (!sess) return json({ ok: false, code: 'AUTH_REQUIRED' }, 401);
  if (!ctx.env.R2_CANONICAL) return json({ ok: false, code: 'R2_YOQ' }, 503);
  const id = Number(new URL(ctx.request.url).searchParams.get('dalil'));
  if (!Number.isSafeInteger(id) || id <= 0) return json({ ok: false, code: 'DALIL_KERAK' }, 400);
  let j: { ok?: boolean; r2_kalit?: string } | null;
  try {
    const r = await fetch(supabaseBaseUrl(ctx.env.SUPABASE_URL) + '/rest/v1/rpc/t2_yb_p4_dalil_ol_v1', {
      method: 'POST', headers: { apikey: ctx.env.SUPABASE_KEY, Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_actor_id: Number(sess.foydalanuvchi_id), p_dalil_id: id }),
    });
    if (r.status === 404) return json({ ok: false, code: 'SERVER_YANGILANMAGAN' }, 503);
    if (!r.ok) return json({ ok: false, code: 'SERVER_XATO' }, r.status === 403 ? 403 : 500);
    j = await r.json();
  } catch { return json({ ok: false, code: 'SERVER_XATO' }, 500); }
  if (!j?.ok || typeof j.r2_kalit !== 'string') return json({ ok: false, code: 'DALIL_TOPILMADI' }, 404);
  const obyekt = await r2Oqi(ctx.env.R2_CANONICAL, j.r2_kalit);
  if (!obyekt) return json({ ok: false, code: 'FAYL_TOPILMADI' }, 404);
  const tur = obyekt.httpMetadata?.contentType;
  return new Response(obyekt.body, { headers: { 'Content-Type': TURLAR[tur] ? tur : 'application/octet-stream', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
};