/**
 * kesh.ts - KESHLI HISOB O'QISH ESHIGI (POST /api/kesh).
 *
 *   POST /api/kesh  { rpc: 't2_kesh_*_v1', ...argumentlar }  ->  { ok: true, natija, ms }   (`/api/sb {soro}` bilan bir xil shakl)
 *
 * Nega alohida: t2_kesh_* o'ramlari keshni YOZADI (VOLATILE) va PostgREST ularni faqat POST/RPC bilan chaqiradi; `/api/sb` esa
 * ATAYLAB faqat GET (STABLE) - uning kafolati va qo'riqchi testi o'zgarmaydi. Bu yerda ham yozish eshigi YO'Q: oq ro'yxat - 6 ta
 * o'qish o'rami (`_shared/kesh-rpc.ts`), hisob mantig'i asl funksiyalarda, o'ram faqat natijani versiya bo'yicha saqlaydi.
 *
 * Darvoza `sb` bilan bir xil: sessiya -> roleAuthority -> ilova darvozasi -> capability (asl nom bo'yicha oqishRuxsati: obyekt daraxtiga moliya o'qishi ham yetadi) ->
 * kompaniya/obyekt a'zoligi. `p_actor_id` DOIM sessiyadan (tanadagi p_actor_id e'tiborsiz). A'zolik + f2/financial ruxsati RPC
 * ichida ham birinchi qatorda tekshiriladi. Bot/DB guard: `_middleware` (bot-himoya, `kesh` DB_GUARD_YO da).
 */
import { cachedAuthority, muqobilRadmi, oqishRuxsati } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { narxNiqob } from '../_shared/oyna-narx';
import { xavfsizUpstream } from '../_shared/xato';
import { azoKompaniyalar } from '../_shared/tenant-oqish';
import { roleAuthority, ruxsatBormi, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { otaKompaniyasi } from '../_shared/ota-kompaniya';
import { ilovaDarvozasi } from '../_shared/ilova-darvoza';
import { keshArgs, keshAsl, keshFunksiyaYoqmi, keshRpcmi } from '../_shared/kesh-rpc';
import { HISOBLANMOQDA, keshNavbatga } from '../_shared/kesh-navbat';
import { soroIlovasi } from '../../src/lib/ilova/ilovalar';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string };
const NO_STORE = { 'Cache-Control': 'no-store' };
const xato = (status: number, code: string, error: string) => Response.json({ ok: false, code, error }, { status, headers: NO_STORE });

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const t0 = Date.now();
  try {
    const env = ctx.env;
    let sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), env.SESSIYA_KALIT);
    if (!sess) return xato(401, 'AUTH_REQUIRED', 'Kirish talab qilinadi');
    if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return xato(503, 'SOZLANMAGAN', 'Supabase sozlanmagan');
    const tekshirilgan = sess;
    sess = cachedAuthority(ctx) ?? await roleAuthority(sess, env);
    if (!sess && sessiyaYaroqsizmi(tekshirilgan)) return yaroqsizSessiyaJavob();
    if (!sess) return xato(503, 'AUTHORITY_UNAVAILABLE', "Joriy ruxsatlarni tekshirib bo'lmadi. Qayta urinib ko'ring.");
    if (!Number.isInteger(sess.foydalanuvchi_id) || (sess.foydalanuvchi_id as number) <= 0) return xato(401, 'AUTH_REQUIRED', "Sessiyada foydalanuvchi yo'q");
    if (!Array.isArray(sess.kompaniyalar)) return xato(401, 'SESSION_STALE', 'Sessiyani yangilang - chiqib, qaytadan kiring.');

    let b: Record<string, unknown>;
    try { const j: unknown = await ctx.request.json(); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('shakl'); b = j as Record<string, unknown>; }
    catch { return xato(400, 'BAD_REQUEST', "So'rov tanasi JSON obyekt bo'lishi kerak"); }

    const nom = b.rpc;
    if (!keshRpcmi(nom)) return xato(400, 'RPC_OCHIQ_EMAS', "So'rov ochiq emas");
    const asl = keshAsl(nom);
    const a = keshArgs(nom, b);
    if (!a.ok) return xato(400, 'BAD_REQUEST', a.error);

    const ilovaRad = await ilovaDarvozasi(env, sess, soroIlovasi(asl), a.kompaniyaId);
    if (ilovaRad) return ilovaRad;

    // Capability: faqat shu ruxsat bor kompaniyalar (superadmin - hammasi), `sb` bilan bir xil.
    let azo = sess.kompaniyalar;
    if (sess.permissionsByCompany && sess.rol !== 'superadmin') {
      const permission = oqishRuxsati({ soro: asl });
      azo = azo.filter((k) => ruxsatBormi(sess!.permissionsByCompany![k.kompaniya_id], permission) && !muqobilRadmi(permission, sess!.explicitDenialsByCompany?.[k.kompaniya_id]));
    }
    if (a.kompaniyaId != null && !azo.some((k) => k.kompaniya_id === a.kompaniyaId)) return xato(403, 'TENANT_FORBIDDEN', "Bu kompaniyaga ruxsat yo'q");
    if (a.obyektId != null) {
      let kid: number | null;
      try { kid = await otaKompaniyasi(env, 't2_obyekt', a.obyektId); }
      catch { return xato(502, 'TENANT_CHECK_FAILED', "Obyekt tegishliligini tekshirib bo'lmadi"); }
      if (kid == null || !azoKompaniyalar(sess).includes(kid) || !azo.some((k) => k.kompaniya_id === kid)) return xato(403, 'TENANT_FORBIDDEN', "Bu obyektga ruxsat yo'q");
    }

    const up = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...a.args, p_actor_id: sess.foydalanuvchi_id }),
    });
    if (!up.ok && nom === 't2_kesh_nakopitelniy_v1' && up.status >= 500) {
      // Og'ir hisob uzildi: fon navbatiga (alohida chaqiruv) va 502 o'rniga hisoblanmoqda.
      await keshNavbatga(env, { obyektId: a.obyektId!, actorId: sess.foydalanuvchi_id as number, davr: a.args.p_davr, limit: a.args.p_limit, faqatFaol: a.args.p_faqat_faol, offset: a.args.p_offset }, supabaseBaseUrl);
      return Response.json({ ok: true, natija: HISOBLANMOQDA, ms: Date.now() - t0 }, { headers: NO_STORE });
    }
    const xom = up.ok ? '' : await up.text().catch(() => '');
    if (!up.ok && keshFunksiyaYoqmi(nom, up.status, xom)) return xato(501, 'FUNKSIYA_YOQ', 'Bu hisob serverda hali yoqilmagan');
    if (!up.ok) return xavfsizUpstream(up.status, xom, up.status === 403 || up.status === 401 ? 403 : up.status === 400 ? 400 : 502);
    const natija: unknown = await up.json();
    return Response.json({ ok: true, natija: narxNiqob(natija, sess.narxYopiqObyektlar), ms: Date.now() - t0 }, { headers: NO_STORE });
  } catch (err: unknown) {
    return xavfsizUpstream(502, err);
  }
};
