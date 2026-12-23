/**
 * /api/xarita — xarita provayderi sozlamasi va Google marshruti. Faqat tizimga kirgan foydalanuvchi; kompaniya ma'lumotiga tegmaydi.
 *  GET  → { ok, provayder:'google'|'osm', kalit?: brauzer kaliti, hisob?: {bugun, chegara} (faqat superadmin) }
 *  POST { nuqtalar:[{lat,lng}…], pullikYolsiz?, katta_yolsiz?, paromsiz?, yonalish? } → { ok, marshrutlar } | { ok:false, code }
 * Env (Cloudflare Pages): XARITA_PROVAYDER=google, GOOGLE_MAPS_BRAUZER_KALIT, GOOGLE_MAPS_SERVER_KALIT, XARITA_KUNLIK_CHEGARA.
 * Google faqat ikkala kalit ham bor bo'lsa yoqiladi; server kaliti javobga hech qachon chiqmaydi.
 */
import { tekshir } from '../_shared/auth';
import { chegaraOl, googleYol, hisobBand, hisobOqi, sorovOqi, type HisobOmbor } from '../_shared/google-marshrut';

type Env = { SESSIYA_KALIT: string; XARITA_PROVAYDER?: string; GOOGLE_MAPS_BRAUZER_KALIT?: string; GOOGLE_MAPS_SERVER_KALIT?: string; XARITA_KUNLIK_CHEGARA?: string; PAKET_KESH_R2?: HisobOmbor };
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { 'Cache-Control': 'no-store' } });
const urinish = new Map<string, { soni: number; boshlandi: number }>();
function limitOshdi(id: string, hozir = Date.now()): boolean {
  const u = urinish.get(id);
  if (!u || hozir - u.boshlandi >= 60_000) { urinish.set(id, { soni: 1, boshlandi: hozir }); return false; }
  u.soni += 1;
  return u.soni > 20;
}
export function sozlangan(env: Partial<Env>): { brauzer: string; server: string } | null {
  const brauzer = env.GOOGLE_MAPS_BRAUZER_KALIT?.trim(), server = env.GOOGLE_MAPS_SERVER_KALIT?.trim();
  return env.XARITA_PROVAYDER?.trim().toLowerCase() === 'google' && brauzer && server ? { brauzer, server } : null;
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const sess = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
  if (!sess) return json({ ok: false, code: 'AUTH_REQUIRED' }, 401);
  const k = sozlangan(ctx.env);
  const hisob = sess.rol === 'superadmin' ? { hisob: { bugun: await hisobOqi(ctx.env.PAKET_KESH_R2), chegara: chegaraOl(ctx.env.XARITA_KUNLIK_CHEGARA) } } : {};
  return json({ ok: true, provayder: k ? 'google' : 'osm', ...(k ? { kalit: k.brauzer } : {}), ...hisob });
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const sess = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
  if (!sess) return json({ ok: false, code: 'AUTH_REQUIRED' }, 401);
  const k = sozlangan(ctx.env);
  if (!k) return json({ ok: false, code: 'SOZLANMAGAN' });
  if (limitOshdi(String(sess.foydalanuvchi_id))) return json({ ok: false, code: 'CHEGARA' }, 429);
  let b: unknown = null;
  try { b = await ctx.request.json(); } catch { /* quyida rad etiladi */ }
  const s = sorovOqi(b);
  if (!s) return json({ ok: false, code: 'NUQTA_NOTOGRI' }, 400);
  if (!(await hisobBand(ctx.env.PAKET_KESH_R2, chegaraOl(ctx.env.XARITA_KUNLIK_CHEGARA)))) return json({ ok: false, code: 'CHEGARA' }, 429);
  return json(await googleYol(s, k.server));
};
