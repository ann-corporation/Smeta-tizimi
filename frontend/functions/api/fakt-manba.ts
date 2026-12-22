/**
 * fakt-manba.ts - FAKT MANBASI va PRORAB TASDIG'I shlyuzi (WP-15; migratsiya 20270212012900_t2_fakt_manba_v1).
 * Faqat sanab o'tilgan RPC lar; actor HAR DOIM sessiyadan; a'zolik/ruxsat tekshiruvi BAZADA. Pul YO'Q (faqat qatorlar soni va hajm).
 * Migratsiya hali qo'llanmagan bo'lsa server `{ ok:false, code:'FUNKSIYA_YOQ' }` qaytaradi: frontend bo'limni sababi bilan yashiradi.
 *
 *   GET  /api/fakt-manba?bolim=ulush&kompaniya_id=&obyekt_id=
 *   GET  /api/fakt-manba?bolim=royxat&kompaniya_id=&obyekt_id=[&qator_idlar=1,2,3&limit=60]
 *   POST /api/fakt-manba { amal: 'yoz' | 'tasdiq', kompaniya_id, obyekt_id, ... }
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string };
type Yuk = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SANA = /^\d{4}-\d{2}-\d{2}$/;
const MANBALAR = new Set(['olchov', 'kelishilgan', 'jurnal', 'import']);
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const matn = (v: unknown, n: number) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, n));
const sana = (v: unknown) => (typeof v === 'string' && SANA.test(v) ? v : null);
const idlar = (v: unknown, max: number): number[] | null => {
  const a = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : null;
  if (!a || a.length === 0 || a.length > max || !a.every(sonmi)) return null;
  return [...new Set(a.map(Number))];
};

export const OQISH: Record<string, string> = { ulush: 't2_fakt_manba_ulush_v1', royxat: 't2_fakt_manba_royxat_v1' };
export const YOZISH: Record<string, string> = { yoz: 't2_fakt_manba_yoz_v1', tasdiq: 't2_fakt_manba_tasdiq_v1' };

export function oqishYuki(q: URLSearchParams): { nom: string; yuk: Yuk } | string {
  const nom = OQISH[q.get('bolim') ?? ''];
  if (!nom) return 'Bo\u2018lim ochiq emas';
  if (!sonmi(q.get('kompaniya_id')) || !sonmi(q.get('obyekt_id'))) return 'kompaniya_id va obyekt_id kerak';
  const yuk: Yuk = { p_kompaniya_id: Number(q.get('kompaniya_id')), p_obyekt_id: Number(q.get('obyekt_id')) };
  if (q.get('bolim') === 'royxat') {
    const raw = q.get('qator_idlar');
    const l = raw ? idlar(raw, 2000) : null;
    if (raw && !l) return 'qator_idlar noto\u2018g\u2018ri';
    yuk.p_qator_idlar = l;
    yuk.p_limit = sonmi(q.get('limit')) ? Math.min(Number(q.get('limit')), 500) : 60;
  }
  return { nom, yuk };
}

export function yozishYuki(amal: string, so: Yuk): { nom: string; yuk: Yuk } | string {
  const nom = YOZISH[amal];
  if (!nom) return 'Amal ochiq emas';
  if (!sonmi(so.kompaniya_id) || !sonmi(so.obyekt_id)) return 'kompaniya_id va obyekt_id kerak';
  if (typeof so.operation_id !== 'string' || !UUID.test(so.operation_id)) return 'operation_id kerak';
  const base = { p_kompaniya_id: Number(so.kompaniya_id), p_obyekt_id: Number(so.obyekt_id), p_operation_id: so.operation_id };
  switch (amal) {
    case 'yoz': {
      if (!sonmi(so.akt_id)) return 'akt_id kerak';
      const l = idlar(so.qator_idlar, 500); if (!l) return 'qator_idlar kerak';
      const manba = String(so.manba ?? '');
      if (!MANBALAR.has(manba)) return 'manba noto\u2018g\u2018ri';
      const kim = matn(so.kelishdi_kim, 200);
      if (manba === 'kelishilgan' && (!kim || kim.length < 2)) return 'kelishdi_kim kerak';
      return { nom, yuk: { ...base, p_akt_id: Number(so.akt_id), p_qator_idlar: l, p_manba: manba, p_kelishdi_kim: manba === 'kelishilgan' ? kim : null, p_ish_sana: sana(so.ish_sana) } };
    }
    case 'tasdiq': {
      const l = idlar(so.qator_idlar, 2000); if (!l) return 'qator_idlar kerak';
      return { nom, yuk: { ...base, p_qator_idlar: l, p_sabab: matn(so.sabab, 500) } };
    }
    default: return 'Amal ochiq emas';
  }
}

const JAVOB = { headers: { 'Cache-Control': 'no-store' } };

/** Server xatosi matnidan foydalanuvchiga mos javob. Funksiya bazada yo'q (migratsiya qo'llanmagan) - FUNKSIYA_YOQ. */
export function xatoJavobi(text: string, httpStatus = 0): { status: number; body: Yuk } {
  let code = ''; let message = '';
  try { const j = JSON.parse(text) as { code?: string; message?: string }; code = j.code ?? ''; message = j.message ?? ''; } catch { /* matn emas */ }
  if (code === 'PGRST202' || code === '42883' || code === '42P01' || /Could not find the function|does not exist/i.test(message) || (httpStatus === 404 && !code)) {
    return { status: 501, body: { ok: false, code: 'FUNKSIYA_YOQ', error: 'Fakt manbasi funksiyasi serverda hali yoqilmagan' } };
  }
  if (code === '42501') return { status: 403, body: { ok: false, code: 'AZO_EMAS', error: 'Bu amal uchun ruxsatingiz yo\u2018q' } };
  if (code === '22023') return { status: 400, body: { ok: false, error: 'Noto\u2018g\u2018ri so\u2018rov' } };
  return { status: 502, body: { ok: false, error: 'Server xatosi' } };
}

async function rpc(env: Env, nom: string, yuk: Yuk): Promise<Response> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL!) + '/rest/v1/rpc/' + nom, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY!, Authorization: 'Bearer ' + env.SUPABASE_KEY!, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
  });
  const text = await r.text();
  if (!r.ok) { const e = xatoJavobi(text, r.status); return Response.json(e.body, { status: e.status, ...JAVOB }); }
  try { return Response.json(JSON.parse(text), JAVOB); } catch { return Response.json({ ok: false, error: 'Noto\u2018g\u2018ri javob' }, { status: 502, ...JAVOB }); }
}

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503 });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401 });
  if (!Number.isSafeInteger(sess.foydalanuvchi_id) || (sess.foydalanuvchi_id as number) <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo\u2018q' }, { status: 401 });
  return sess.foydalanuvchi_id as number;
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  const y = oqishYuki(new URL(ctx.request.url).searchParams);
  if (typeof y === 'string') return Response.json({ ok: false, error: y }, { status: 400 });
  return rpc(ctx.env, y.nom, { p_actor_id: a, ...y.yuk });
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  let so: Yuk = {};
  try { so = await ctx.request.json(); } catch { return Response.json({ ok: false, error: 'Noto\u2018g\u2018ri so\u2018rov' }, { status: 400 }); }
  const y = yozishYuki(String(so.amal || ''), so);
  if (typeof y === 'string') return Response.json({ ok: false, error: y }, { status: 400 });
  return rpc(ctx.env, y.nom, { p_actor_id: a, ...y.yuk });
};
