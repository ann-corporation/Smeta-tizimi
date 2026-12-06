import { cachedAuthority } from '../_shared/permission-policy';
import { financialRequest } from './object-financials';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';

type Env = { SESSIYA_KALIT: string; SUPABASE_URL?: string; SUPABASE_KEY?: string };
/** Ostatka summa paketi (qqs_bilan/ustamali/ustamasiz): so'rov shakli object-financials bilan bir xil (cheklov ham). */
export const onRequest: PagesFunction<Env> = async ctx => {
  const headers = { 'Cache-Control': 'no-store' };
  const fail = (code: string, status: number) => Response.json({ ok: false, code }, { status, headers });
  if (ctx.request.method !== 'GET') return fail('METHOD_INVALID', 405);
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess?.foydalanuvchi_id) return fail('AUTH_REQUIRED', 401);
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return fail('SERVER_NOT_CONFIGURED', 503);
  const payload = financialRequest(new URL(ctx.request.url).searchParams, sess.foydalanuvchi_id);
  if (payload === 'TOO_MANY_OBJECTS') return fail('TOO_MANY_OBJECTS', 400);
  if (!payload) return fail('INVALID_INPUT', 400);
  try {
    const response = await fetch(`${supabaseBaseUrl(ctx.env.SUPABASE_URL)}/rest/v1/rpc/t2_object_ostatka_paket_v1`, {
      method: 'POST', headers: { apikey: ctx.env.SUPABASE_KEY, Authorization: `Bearer ${ctx.env.SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) return fail(data.code === '42501' ? 'FORBIDDEN' : 'OSTATKA_UNAVAILABLE', data.code === '42501' ? 403 : 502);
    if (data.ok !== true || data.kompaniya_id !== payload.p_kompaniya_id || !Array.isArray(data.objects)) return fail('OSTATKA_UNAVAILABLE', 502);
    return Response.json(data, { headers });
  } catch { return fail('NETWORK_ERROR', 502); }
};
