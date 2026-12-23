/**
 * /api/suhbat-bog — suhbatni loyiha / shartnoma / obyektga bog'lash (docs/IYERARXIYA.md, 20270219150000).
 * Aktor faqat sessiyadan. Suhbat a'zoligi Worker'dan tekshiriladi (guruhda — egasi/admin), kompaniya ruxsati va nishon — RPC ichida.
 * POST { amal: 'royxat', kompaniya_id, suhbatlar[] } | { amal: 'yoz', kompaniya_id, suhbat, loyiha_id|shartnoma_id|obyekt_id|null, manba }
 */
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { ichkiSorov, json, originYaroqli, suhbatAktor, type SuhbatEnv } from './suhbat';

type J = Record<string, unknown>;
const SUHBAT_ID = /^(dm-[1-9]\d{0,18}-[1-9]\d{0,18}|g-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const suhbatIdmi = (v: unknown): v is string => typeof v === 'string' && SUHBAT_ID.test(v);
const xato = (code: string, status: number) => json({ ok: false, code }, status);
const musbat = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);

async function chaqir(env: SuhbatEnv, nom: string, yuk: J): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
    });
  } catch { return xato('ULANMADI', 502); }
  const j = (await r.json().catch(() => null)) as J | null;
  if (r.status === 404 && j?.code === 'PGRST202') return xato('FUNKSIYA_YOQ', 503);
  if (!r.ok || !j) return j?.code === '42501' ? xato('RUXSAT_YOQ', 403) : xato('ICHKI_XATO', 502);
  return json(j, j.ok === true ? 200 : 400);
}

async function worker(env: SuhbatEnv, req: Request): Promise<{ status: number; body: J }> {
  try {
    const r = await env.SUHBAT!.fetch(req);
    return { status: r.status, body: ((await r.json().catch(() => null)) as J | null) ?? {} };
  } catch { return { status: 502, body: {} }; }
}

/** dm idsi a'zolarni o'zida saqlaydi; guruh idsi tasodifiy UUID — bilgan odamgina so'raydi. Begona 1:1 so'ralmaydi. */
const meniki = (sid: string, u: number) => !sid.startsWith('dm-') || sid.slice(3).split('-').map(Number).includes(u);

export const onRequestPost = async ({ request, env }: { request: Request; env: SuhbatEnv }): Promise<Response> => {
  if (!originYaroqli(request)) return xato('ORIGIN', 403);
  const aktor = await suhbatAktor(request, env);
  if (aktor instanceof Response) return aktor;
  const b = (await request.json().catch(() => null)) as J | null;
  const kid = musbat(b?.kompaniya_id);
  if (!b || kid === null) return xato('TALAB_NOTOGRI', 400);
  if (!aktor.k.includes(kid)) return xato('RUXSAT_YOQ', 403);

  if (b.amal === 'royxat') {
    const idlar = Array.isArray(b.suhbatlar) && b.suhbatlar.length <= 500 && b.suhbatlar.every(suhbatIdmi) ? (b.suhbatlar as string[]) : null;
    if (!idlar) return xato('TALAB_NOTOGRI', 400);
    return chaqir(env, 't2_suhbat_bog_royxat_v1', { p_actor_id: aktor.u, p_kompaniya_id: kid, p_suhbatlar: idlar.filter((s) => meniki(s, aktor.u)) });
  }
  if (b.amal !== 'yoz') return xato('TALAB_NOTOGRI', 400);

  const sid = suhbatIdmi(b.suhbat) ? b.suhbat : null;
  const nishon = [b.loyiha_id, b.shartnoma_id, b.obyekt_id].map((v) => (v == null ? null : musbat(v) ?? -1));
  if (!sid || nishon.includes(-1) || (b.manba !== 'qolda' && b.manba !== 'yaratishda')) return xato('TALAB_NOTOGRI', 400);
  if (!env.SUHBAT) return xato('SUHBAT_OCHIQ_EMAS', 503);
  const w = await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}`));
  if (w.body.ok !== true) return xato('RUXSAT_YOQ', w.status >= 500 ? 502 : 403);
  const info = (w.body.info ?? {}) as J;
  const men = (Array.isArray(info.azolar) ? (info.azolar as J[]) : []).find((a) => a.u === aktor.u);
  if (!men) return xato('RUXSAT_YOQ', 403);
  if (sid.startsWith('g-') && men.rol !== 'egasi' && men.rol !== 'admin') return xato('RUXSAT_YOQ', 403);
  if (info.kompaniya_id != null && info.kompaniya_id !== kid) return xato('BOSHQA_KOMPANIYA', 403);
  return chaqir(env, 't2_suhbat_bog_yoz_v1', {
    p_actor_id: aktor.u, p_kompaniya_id: kid, p_suhbat_id: sid, p_loyiha_id: nishon[0], p_shartnoma_id: nishon[1], p_obyekt_id: nishon[2], p_manba: b.manba,
  });
};
