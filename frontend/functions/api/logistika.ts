/**
 * /api/logistika — logistika markazining kompaniya amallari: joylar daftari, logist doskasi, bekat tuzish, yetkazish muddati.
 * POST { amal, kompaniya_id, operation_id?, data }. Kirish: middleware (SCOPED_APIS + requestPermission: procurement.read/write); actor sessiyadan;
 * a'zolik va ruxsatni RPC ham o'zi tekshiradi. Funksiya bazada yo'q bo'lsa — SERVER_YANGILANMAGAN (ekran sababini aytadi).
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { quraRpc, xatoHolati } from '../_shared/yuk-tashish';
import { LOGISTIKA_AMALLAR } from '../_shared/logistika';

type Env = { SESSIYA_KALIT: string; SUPABASE_URL: string; SUPABASE_KEY: string };
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { 'Cache-Control': 'no-store' } });

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  const actorId = Number(sess?.foydalanuvchi_id);
  if (!Number.isSafeInteger(actorId) || actorId <= 0) return json({ ok: false, code: 'AUTH_REQUIRED' }, 401);
  const so = await ctx.request.json().catch(() => null) as Record<string, unknown> | null;
  if (!so || typeof so !== 'object') return json({ ok: false, code: 'BODY_INVALID' }, 400);
  const q = quraRpc(so.amal, actorId, so, LOGISTIKA_AMALLAR);
  if (!q.ok) return json({ ok: false, code: q.code }, 400);
  try {
    const r = await fetch(supabaseBaseUrl(ctx.env.SUPABASE_URL) + '/rest/v1/rpc/' + q.rpc, {
      method: 'POST', headers: { apikey: ctx.env.SUPABASE_KEY, Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(q.body),
    });
    if (r.status === 404) return json({ ok: false, code: 'SERVER_YANGILANMAGAN' }, 503);
    if (!r.ok) { const e = await r.json().catch(() => null) as { code?: string } | null; const st = xatoHolati(e?.code); return json({ ok: false, code: st === 403 ? 'PERMISSION_DENIED' : 'SERVER_XATO' }, st); }
    const j = await r.json() as unknown;
    return j && typeof j === 'object' ? json({ ok: true, natija: j }) : json({ ok: false, code: 'SERVER_XATO' }, 500);
  } catch { return json({ ok: false, code: 'SERVER_XATO' }, 500); }
};
