/**
 * kirish-google.ts — GOOGLE (Gmail) BILAN KIRISH (egasi, 2026-10-02).
 *
 * GET  → { ok, clientId } — sahifa Google tugmasini chizishi uchun (Client ID maxfiy emas; env: GOOGLE_CLIENT_ID).
 * POST { credential } → Google ID tokeni (JWT, RS256) SHU YERDA tekshiriladi:
 *   imzo (Google JWKS), aud = GOOGLE_CLIENT_ID, iss = accounts.google.com, exp, email_verified.
 * So'ng `t2_google_kirish_v1` (mavjud hisob yoki yangi: faqat shaxsiy hisob, a'zoliksiz — 20261111460000) va odatdagi
 * `t2_kirish_royxatga_ol` → /api/kirish bilan bir xil imzolangan sessiya cookie.
 */
import { shaxsiyTaminla } from '../_shared/shaxsiy-ish-joyi';
import { imzola, SESSIYA_MUDDAT_MS, type Rol } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { manbaniYoz } from '../_shared/manba-yoz';
import { rozilikniYozAgarBor } from '../_shared/rozilik';
import { googleKalitlar, googleOriginlar, googleTokenTekshir, STANDART_CLIENT_ID } from '../_shared/google-id';

export { googleTokenTekshir, googleOriginlar };
export type { GoogleProfil } from '../_shared/google-id';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string; GOOGLE_CLIENT_ID?: string };

export const onRequestGet: PagesFunction<Env & { GOOGLE_ORIGINS?: string }> = async (ctx) =>
  Response.json({ ok: true, clientId: ctx.env.GOOGLE_CLIENT_ID || STANDART_CLIENT_ID, originlar: googleOriginlar(ctx.env) });

const kirishXizmatiUzildi = () => Response.json({
  ok: false,
  code: 'AUTH_BACKEND_UNAVAILABLE',
  xato: 'Kirish xizmati vaqtincha javob bermayapti. Birozdan so‘ng qayta urinib ko‘ring.',
}, { status: 503, headers: { 'Cache-Control': 'no-store' } });

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const { SUPABASE_URL, SUPABASE_KEY } = ctx.env;
  const GOOGLE_CLIENT_ID = ctx.env.GOOGLE_CLIENT_ID || STANDART_CLIENT_ID;
  if (!GOOGLE_CLIENT_ID || !SUPABASE_URL || !SUPABASE_KEY) return Response.json({ ok: false, xato: 'Google bilan kirish hali sozlanmagan' }, { status: 503 });
  let so: { credential?: string; manba?: unknown } = {};
  try { so = await ctx.request.json(); } catch { return Response.json({ ok: false, xato: 'Noto‘g‘ri so‘rov' }, { status: 400 }); }
  const token = String(so.credential || '');
  if (!token || token.length > 4096) return Response.json({ ok: false, xato: 'Google javobi yo‘q' }, { status: 400 });

  let t: Awaited<ReturnType<typeof googleTokenTekshir>>;
  try { t = await googleTokenTekshir(token, GOOGLE_CLIENT_ID, await googleKalitlar()); }
  catch { return Response.json({ ok: false, xato: 'Google bilan bog‘lanib bo‘lmadi. Qayta urinib ko‘ring.' }, { status: 502 }); }
  if (!t.ok) return Response.json({ ok: false, xato: 'Google tasdig‘i yaroqsiz (' + t.sabab + ')' }, { status: 401 });

  const ip = ctx.request.headers.get('CF-Connecting-IP') || '';
  let ipBelgi: string | null = null;
  if (ip) {
    const x = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|t2ozi'));
    ipBelgi = [...new Uint8Array(x)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const rpc = (nom: string, yuk: unknown) => fetch(supabaseBaseUrl(SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
    signal: AbortSignal.timeout(12_000),
  }).then((r) => r.ok ? r.json() : null).catch(() => null);

  const g = await rpc('t2_google_kirish_v1', { p_email: t.p.email, p_ism: t.p.ism, p_sub: t.p.sub, p_ip_belgi: ipBelgi, p_operation_id: crypto.randomUUID() }) as {
    ok?: boolean; code?: string; xabar?: string; login?: string; rol?: string; yangi?: boolean; ulandi?: boolean; demo_obyekt_id?: number | null;
  } | null;
  if (!g || typeof g.ok !== 'boolean') return kirishXizmatiUzildi();
  if (!g.ok) {
    const xabar = g.xabar || (g.code === 'GOOGLE_BOSHQA_HISOB' ? 'Bu email boshqa Google hisobiga bog‘langan.' : g.code === 'FOYDALANUVCHI_FAOL_EMAS' ? 'Hisob faol emas.' : 'Google bilan kirib bo‘lmadi.');
    return Response.json({ ok: false, code: g.code, xato: xabar }, { status: 400 });
  }
  if (!g.login || !g.rol) return kirishXizmatiUzildi();

  const a = await rpc('t2_kirish_royxatga_ol', { p_login: g.login, p_rol: g.rol, p_gas_verified_parol: null }) as {
    ok?: boolean; foydalanuvchi_id?: number; azoliklar?: { kompaniya_id: number; rol: string }[];
  } | null;
  if (!a) return kirishXizmatiUzildi();
  if (!a.ok || a.foydalanuvchi_id == null) return Response.json({ ok: false, code: 'ACTOR_RESOLVE_FAILED', xato: 'Kirish tasdiqlandi, lekin foydalanuvchi yozuvi olinmadi. Qayta urinib ko‘ring.' }, { status: 502 });

  if (g.yangi) await manbaniYoz(ctx.env, ctx.request, so, { foydalanuvchi_id: a.foydalanuvchi_id });   // first-touch manba (best-effort)
  if (g.yangi) await rozilikniYozAgarBor(ctx.env, ctx.request, so, { foydalanuvchi_id: a.foydalanuvchi_id });   // huquqiy rozilik daftari (best-effort)
  let sess: string;
  const azoliklar = await shaxsiyTaminla(ctx.env, a.foydalanuvchi_id, a.azoliklar);   // shaxsiy ish joyi (idempotent, xato kirishni to'smaydi)
  try { sess = await imzola({ rol: g.rol as Rol, email: g.login, foydalanuvchi_id: a.foydalanuvchi_id, kompaniyalar: azoliklar }, ctx.env.SESSIYA_KALIT); }
  catch { return Response.json({ ok: false, code: 'CONFIG', xato: 'Server sozlanmagan (SESSIYA_KALIT).' }, { status: 503 }); }
  return new Response(JSON.stringify({ ok: true, rol: g.rol, yangi: !!g.yangi, ulandi: !!g.ulandi, demo: g.demo_obyekt_id != null }), {
    headers: { 'Content-Type': 'application/json', 'Set-Cookie': `sess=${sess}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSIYA_MUDDAT_MS / 1000)}` },
  });
};
