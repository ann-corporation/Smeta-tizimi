/**
 * shaxsiy-ish-joyi.ts — SHAXSIY ISH JOYI va «MEN KIMMAN» shlyuzi (egasi 2026-12-08).
 *
 *   GET                                            — «Men kimman»: yo'nalishlar katalogi + o'zimning yo'nalishlarim + shaxsiy joy id
 *   POST { amal: 'taminla', operation_id? }        — shaxsiy ish joyini ta'minlash (idempotent; sessiyasi eski/kirishda xato bo'lgan foydalanuvchi uchun)
 *   POST { amal: 'yonalish_saqla', yonalishlar: [{ yonalish, hudud?, tajriba_yil?, ochiq? }], operation_id? }
 *                                                  — o'z yo'nalishlarini saqlash (to'liq ro'yxat; mavjud t2_shaxs_yonalish_saqla_v1). Ruxsat BERMAYDI.
 * Actor HAR DOIM sessiyadan. Kompaniya kontekstisiz ishlaydi (shaxs darajasi), shuning uchun permission-policy da aniq ruxsatsiz
 * (SCOPED_APIS: sessiya va vakolat middleware'da tekshiriladi). Tekshiruv bazada: RPC lar faol foydalanuvchini, yo'nalish katalogini va
 * 10 tadan oshmasligini o'zi tekshiradi.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { shaxsiyRpcAniq } from '../_shared/shaxsiy-ish-joyi';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string };
const JAVOB = { headers: { 'Cache-Control': 'no-store' } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const opId = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : crypto.randomUUID());
const KALIT = /^[a-z][a-z0-9_]{1,40}$/;

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503, ...JAVOB });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401, ...JAVOB });
  const id = sess.foydalanuvchi_id;
  if (!Number.isSafeInteger(id) || (id as number) <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, { status: 401, ...JAVOB });
  return id as number;
}

/** Klient yo'nalish ro'yxatini tozalaydi (RPC baribir katalog bo'yicha tekshiradi). Xato bo'lsa — matn. */
export function yonalishlarniTozala(v: unknown): { yonalish: string; hudud: string | null; tajriba_yil: number | null; ochiq: boolean }[] | string {
  if (!Array.isArray(v)) return 'Yo‘nalishlar ro‘yxati kerak';
  if (v.length > 10) return 'Ko‘pi bilan 10 ta yo‘nalish';
  const kor = new Set<string>();
  const out: { yonalish: string; hudud: string | null; tajriba_yil: number | null; ochiq: boolean }[] = [];
  for (const x of v) {
    const e = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const y = String(e.yonalish ?? '');
    if (!KALIT.test(y)) return 'Yo‘nalish noto‘g‘ri';
    if (kor.has(y)) continue;
    kor.add(y);
    const t = Number(e.tajriba_yil);
    out.push({
      yonalish: y,
      hudud: typeof e.hudud === 'string' && e.hudud.trim() ? e.hudud.trim().slice(0, 120) : null,
      tajriba_yil: Number.isInteger(t) && t >= 0 && t <= 99 ? t : null,
      ochiq: e.ochiq === true,
    });
  }
  return out;
}

/** RPC xatosini aniq javobga aylantiradi: timeout -> 504 TIMEOUT, boshqasi -> 502 UPSTREAM (sababi bilan); «Server xatosi» sababsiz emas. */
export function rpcXatoJavob(x: { sabab: string; status?: number }): Response {
  if (x.sabab === 'sozlanmagan') return Response.json({ ok: false, code: 'CONFIG', error: 'Server sozlanmagan' }, { status: 503, ...JAVOB });
  if (x.sabab === 'timeout') return Response.json({ ok: false, code: 'TIMEOUT', error: 'Baza band: javob vaqtida kelmadi. Birozdan so‘ng qayta urinib ko‘ring.' }, { status: 504, ...JAVOB });
  return Response.json({ ok: false, code: 'UPSTREAM', upstream_status: x.status ?? null, error: 'Server xatosi' }, { status: 502, ...JAVOB });
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  // ?stol=1 — kirishdan keyingi stol: shaxsiy joy, (ixtiyoriy) tashkilotlar, kelgan takliflar, modullar (t2_ish_joyi_shaxsiy_stol_v1)
  if (new URL(ctx.request.url).searchParams.get('stol') === '1') {
    const s = await shaxsiyRpcAniq<Record<string, unknown>>(ctx.env, 't2_ish_joyi_shaxsiy_stol_v1', { p_actor_id: a });
    if (!('d' in s)) return rpcXatoJavob(s);
    return Response.json(s.d, { status: s.d.ok === true ? 200 : 400, ...JAVOB });
  }
  const x = await shaxsiyRpcAniq<Record<string, unknown>>(ctx.env, 't2_shaxs_yonalish_royxat_v1', { p_actor_id: a });
  if (!('d' in x)) return rpcXatoJavob(x);
  const r = x.d;
  return Response.json(r, { status: r.ok === true ? 200 : 400, ...JAVOB });
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  let so: Record<string, unknown> = {};
  try { so = await ctx.request.json(); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri so‘rov' }, { status: 400, ...JAVOB }); }
  const amal = String(so.amal || '');
  if (amal === 'taminla') {
    const x = await shaxsiyRpcAniq<Record<string, unknown>>(ctx.env, 't2_kompaniya_shaxsiy_ta_minla_v1', { p_actor_id: a, p_operation_id: opId(so.operation_id), p_bonus: true });
    if (!('d' in x)) return rpcXatoJavob(x);
    const r = x.d;
    if (r.ok === true) vakolatKeshTozala(a);   // yangi a'zolik: vakolat keshi shu foydalanuvchi uchun darhol yangilansin
    return Response.json(r, { status: r.ok === true ? 200 : 400, ...JAVOB });
  }
  if (amal === 'modul') {
    // Odam O'Z shaxsiy joyidagi modulni yoqadi/o'chiradi; ruxsat va egalik bazada (t2_ish_joyi_shaxsiy_modul_v1).
    const modul = String(so.modul ?? ''); const holat = String(so.holat ?? '');
    if (!/^module\.[a-z0-9_.]{1,60}$/.test(modul)) return Response.json({ ok: false, error: 'Modul noto‘g‘ri' }, { status: 400, ...JAVOB });
    if (holat !== 'on' && holat !== 'off') return Response.json({ ok: false, error: 'Holat: on yoki off' }, { status: 400, ...JAVOB });
    const x = await shaxsiyRpcAniq<Record<string, unknown>>(ctx.env, 't2_ish_joyi_shaxsiy_modul_v1', { p_actor_id: a, p_modul: modul, p_holat: holat, p_operation_id: opId(so.operation_id) });
    if (!('d' in x)) return rpcXatoJavob(x);
    return Response.json(x.d, { status: x.d.ok === true ? 200 : 400, ...JAVOB });
  }
  if (amal === 'yonalish_saqla') {
    const y = yonalishlarniTozala(so.yonalishlar);
    if (typeof y === 'string') return Response.json({ ok: false, error: y }, { status: 400, ...JAVOB });
    const x = await shaxsiyRpcAniq<Record<string, unknown>>(ctx.env, 't2_shaxs_yonalish_saqla_v1', { p_actor_id: a, p_yonalishlar: y, p_operation_id: opId(so.operation_id) });
    if (!('d' in x)) return rpcXatoJavob(x);
    const r = x.d;
    return Response.json(r, { status: r.ok === true ? 200 : 400, ...JAVOB });
  }
  return Response.json({ ok: false, error: 'Amal noma’lum' }, { status: 400, ...JAVOB });
};
