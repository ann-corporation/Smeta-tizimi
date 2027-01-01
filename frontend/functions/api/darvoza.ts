/**
 * /api/darvoza — qurilish darvozasi jurnali (qorovul) va oddiy ishchining «Mening ishim» ekrani.
 * POST { amal, kompaniya_id, obyekt_id?, operation_id?, data }. Kirish: middleware (SCOPED_APIS + requestPermission → darvozaRuxsat); actor faqat sessiyadan.
 * Bazada funksiya hali yo'q bo'lsa — SERVER_YANGILANMAGAN: ekran sababini aytadi, telefondagi yozuvlar navbatda qoladi.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { darvozaRpc } from '../_shared/darvoza';

type Env = { SESSIYA_KALIT: string; SUPABASE_URL: string; SUPABASE_KEY: string };
/** `server_vaqt`: ekran telefon soati adashganini shundan biladi. */
const json = (b: Record<string, unknown>, status = 200) => Response.json({ ...b, server_vaqt: Date.now() }, { status, headers: { 'Cache-Control': 'no-store' } });

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  const actorId = Number(sess?.foydalanuvchi_id);
  if (!Number.isSafeInteger(actorId) || actorId <= 0) return json({ ok: false, code: 'AUTH_REQUIRED' }, 401);
  const so = await ctx.request.json().catch(() => null) as Record<string, unknown> | null;
  if (!so || typeof so !== 'object' || Array.isArray(so)) return json({ ok: false, code: 'BODY_INVALID' }, 400);
  const q = darvozaRpc(so, actorId);
  if (!q.ok) return json({ ok: false, code: q.code }, 400);
  try {
    const chaqir = (rpc: string) => fetch(supabaseBaseUrl(ctx.env.SUPABASE_URL) + '/rest/v1/rpc/' + rpc, {
      method: 'POST', headers: { apikey: ctx.env.SUPABASE_KEY, Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(q.body),
    });
    let r = await chaqir(q.rpc);
    if (r.status === 404 && q.zaxira) r = await chaqir(q.zaxira);
    if (r.status === 404) return json({ ok: false, code: 'SERVER_YANGILANMAGAN' }, 503);
    if (!r.ok) {
      const e = await r.json().catch(() => null) as { code?: string } | null;
      return e?.code === '42501' ? json({ ok: false, code: 'PERMISSION_DENIED' }, 403) : json({ ok: false, code: 'SERVER_XATO' }, 500);
    }
    const j = await r.json() as unknown;
    return j && typeof j === 'object' && !Array.isArray(j) ? json({ ok: true, natija: j }) : json({ ok: false, code: 'SERVER_XATO' }, 500);
  } catch { return json({ ok: false, code: 'SERVER_XATO' }, 500); }
};
