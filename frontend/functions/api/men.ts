/**
 * men.ts - YAGONA «men» PAKETI (egasi 2026-12-09: har yuklanishda 5 ta takroriy so'rov o'rniga bitta).
 *   GET /api/men[?kompaniya_id=N] -> {
 *     ok, v, sessiya (= /api/sessiya), men (= /api/company?me=1), tizim_ruxsat ({ruxsat, superadmin}),
 *     kompaniya_id, modullar (= modul_holat_v1.modullar), tanlov (= /api/modullarim), balanslar ({[kompaniya_id]: son}) }
 * Bo'lak muvaffaqiyatsiz bo'lsa u `null` (klient eski endpointga qaytadi); eski endpointlar o'zgarmagan.
 * Ruxsat: har bo'lak eski eshik bilan bir xil (a'zolik + company.read; actor DOIM sessiyadan). ETag + `private, no-cache`.
 * Og'ir hisob yo'q: faqat mavjud yengil RPC lar parallel; t2_men_v1 isolate'da birlashtirilgan (meBirUchish).
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { roleAuthority, sessiyaSekinmi, sessiyaYaroqsizmi,yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { sessiyaJavob } from '../_shared/sessiya-javob';
import { callRpc, meBirUchish, stirBelgilari } from '../_shared/men-oqish';
import { menToraytir } from '../_shared/azolik-doira';

type Env = { SESSIYA_KALIT: string; SUPABASE_URL: string; SUPABASE_KEY: string };
const HDR = { 'Cache-Control': 'private, no-cache', Vary: 'Cookie' };

async function etag(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return '"' + [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('') + '"';
}
/** Bo'lak muddati: osilgan RPC butun javobni (524) ushlab turmasin — null qaytadi, klient eski endpointga qaytadi. */
const BOLAK_MUDDAT_MS = 7000;
const bo = async <T,>(f: () => Promise<T | null>, nom = 'bolak'): Promise<T | null> => {
  let taymer: ReturnType<typeof setTimeout> | undefined;
  const t0 = Date.now();
  try {
    const p = f(); p.catch(() => {});
    return await Promise.race([p, new Promise<null>((res) => { taymer = setTimeout(() => { console.warn('[men-bolak-timeout] bolak=' + nom + ' ms=' + (Date.now() - t0)); res(null); }, BOLAK_MUDDAT_MS); })]);
  } catch { return null; } finally { if (taymer) clearTimeout(taymer); }
};

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const env = ctx.env;
  let sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), env.SESSIYA_KALIT);
  if (!sess) return Response.json({ ok: false }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  const tekshirilgan = sess;
  /* t2_men_v1 bir so'rovda BIR marta: vakolat o'qigan xom javob (middleware kontekstida yoki shu yerda) `men` bo'lagiga ham ketadi. */
  let xom = (ctx.data as { menJavob?: unknown } | undefined)?.menJavob;
  sess = cachedAuthority(ctx) ?? await roleAuthority(sess, env, { sekinQaytasiz: true, men: (j) => { xom = j; } });
  if (!sess && sessiyaYaroqsizmi(tekshirilgan)) return yaroqsizSessiyaJavob();
  if (!sess) return Response.json({ ok: false, code: 'AUTHORITY_UNAVAILABLE', ...(sessiyaSekinmi(tekshirilgan) ? { sekin: true } : {}) }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  let meVada: ReturnType<typeof meBirUchish> | null = null;
  /* Vakolat keshdan bo'lsa (≤60 s) xom javob yo'q — u holda bitta yangi o'qish. */
  const meOl = () => (meVada ??= xom !== undefined ? Promise.resolve({ r: { ok: true } as Response, j: xom as any, text: '' }) : meBirUchish(env, actor));
  const actor = Number(sess.foydalanuvchi_id);
  if (!Number.isSafeInteger(actor) || actor <= 0) return Response.json({ ok: false, code: 'AUTH_REQUIRED' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });

  const q = Number(new URL(ctx.request.url).searchParams.get('kompaniya_id'));
  const azo = (id: number) => Array.isArray(sess!.kompaniyalar) && sess!.kompaniyalar.some((a) => a.kompaniya_id === id);
  const kid = Number.isSafeInteger(q) && q > 0 && azo(q) ? q : null;
  const oqiydi = (id: number) => sess!.rol === 'superadmin' || !sess!.permissionsByCompany || !!sess!.permissionsByCompany[id]?.includes('company.read');

  const [men, tizim, modullar, tanlov, balans] = await Promise.all([
    bo(async () => {
      const { r, j } = await meOl();
      return r.ok && j?.ok === true ? await stirBelgilari(env, menToraytir(j, sess!)) : null;
    }),
    bo(async () => {
      if (sess!.toraytirilgan) return { ruxsat: false, superadmin: false };
      const { r, j } = await callRpc(env, 't2_tizim_xaritasi_ruxsat_tekshir_v1', { p_actor_id: actor });
      return r.ok && j && j.ok !== false ? { ruxsat: j.ruxsat === true, superadmin: j.superadmin === true } : null;
    }),
    bo(async () => {
      if (!kid || !oqiydi(kid)) return null;
      const { r, j } = await callRpc(env, 't2_modul_holat_v1', { p_kompaniya_id: kid, p_actor_id: actor });
      return r.ok && j?.ok === true && Array.isArray(j.modullar) ? j.modullar : null;
    }),
    bo(async () => {
      if (!kid) return null;
      const { r, j } = await callRpc(env, 't2_modul_tanlov_oqi_v1', { p_actor_id: actor, p_kompaniya_id: kid });
      return r.ok && j?.ok === true ? { tanlangan: j.tanlangan ?? [], tartib: j.tartib ?? [], versiya: j.versiya ?? 0 } : null;
    }),
    /* Ikki balans: shaxsiy ish joyi + tanlangan kompaniya (a'zo bo'lgan ish joylari bo'yicha; yengil sum, narx/harakat jadvallarisiz). */
    bo(async () => {
      const ids = new Set<number>();
      if (kid) ids.add(kid);
      const { r, j } = await meOl();
      const kl: any[] = r.ok && Array.isArray(j?.context_kompaniyalar) ? j.context_kompaniyalar : [];
      const sh = kl.find((k) => k?.turi === 'shaxsiy' && k.faol !== false && k.membership_role != null && azo(Number(k.kompaniya_id)));
      if (sh) ids.add(Number(sh.kompaniya_id));
      const out: Record<string, number> = {};
      await Promise.all([...ids].map(async (id) => {
        const b = await callRpc(env, 't2_token_balans', { p_kompaniya_id: id });
        const n = Number(b.j);
        if (b.r.ok && b.j != null && Number.isFinite(n)) out[String(id)] = n;
      }));
      return out;
    }),
  ]);

  const body = JSON.stringify({ ok: true, v: 1, sessiya: sessiyaJavob(sess, env.SESSIYA_KALIT), men, tizim_ruxsat: tizim, kompaniya_id: kid, modullar, tanlov, balanslar: balans });
  const tag = await etag(body);
  if (ctx.request.headers.get('If-None-Match') === tag) return new Response(null, { status: 304, headers: { ...HDR, ETag: tag } });
  return new Response(body, { headers: { ...HDR, ETag: tag, 'Content-Type': 'application/json' } });
};