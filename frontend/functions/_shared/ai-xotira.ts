/**
 * Uzoq muddatli AI xotirasi (20270212013600_t2_ai_xotira_v1) bilan server aloqasi.
 * Migratsiya hali qo'llanmagan bo'lsa PostgREST funksiyani topmaydi (404 / PGRST202) — `{ holat: 'yoq' }` qaytadi va
 * chaqiruvchi BUGUNGI yo'ldan yuradi (eski xotira bloki, eski ekran). Boshqa xato — `{ holat: 'xato' }`, hech narsa yiqilmaydi.
 */
import { supabaseBaseUrl } from './supabase-url';
import type { AgentRpcEnv } from './agent-rpc';
import { XOTIRA_TURLARI, xotiraJavobi, type XotiraBand, type XotiraTur } from '../../src/lib/ai-xotira/xotira';
import { xotiraFiltr } from '../../src/lib/ai-xotira/filtr';

export type XotiraRpc<T> = { holat: 'ok'; data: T } | { holat: 'yoq' } | { holat: 'rad'; code: string; status: number } | { holat: 'xato' };

export async function xotiraRpc(env: AgentRpcEnv, nom: string, yuk: Record<string, unknown>, signal?: AbortSignal): Promise<XotiraRpc<Record<string, unknown>>> {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return { holat: 'xato' };
  let r: Response;
  try {
    r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
      ...(signal ? { signal } : {}), method: 'POST',
      headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
    });
  } catch { return { holat: 'xato' }; }
  const text = await r.text().catch(() => '');
  let d: unknown = null; try { d = JSON.parse(text); } catch { /* matn emas */ }
  const code = d && typeof d === 'object' ? String((d as { code?: unknown }).code ?? '') : '';
  if (!r.ok) {
    if (r.status === 404 || code === 'PGRST202' || code === '42883') return { holat: 'yoq' };
    if (code === '42501') return { holat: 'rad', code: 'COMPANY_ACCESS_DENIED', status: 403 };
    return { holat: 'xato' };
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { holat: 'xato' };
  const o = d as Record<string, unknown>;
  if (o.ok === false) return { holat: 'rad', code: String(o.code ?? 'RAD'), status: o.code === 'COMPANY_ACCESS_DENIED' || o.code === 'WRITE_ROLE_REQUIRED' ? 403 : 400 };
  return { holat: 'ok', data: o };
}

const JAVOB_SARLAVHA = { 'Cache-Control': 'no-store' };
const yuborish = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: JAVOB_SARLAVHA });
const musbat = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);
const opId = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9_-]{8,80}$/.test(v) ? v : null);

/**
 * «Nimani eslab qoldim» ekrani amallari (/api/smeta-ai ichida: sessiya va kompaniya a'zoligi u yerda tekshirilgan).
 * ai_xotira — ro'yxat; ai_xotira_yoz — yangi/tuzatish (filtr serverda ham); ai_xotira_ochir — o'chirish.
 * Funksiya bazada yo'q bo'lsa: { ok:false, code:'FUNKSIYA_YOQ' } (200) — mijoz eski ekranni ko'rsatadi.
 */
export async function aiXotiraAmal(env: AgentRpcEnv, actor: number, kompaniyaId: number, so: Record<string, unknown>): Promise<Response> {
  const natija = (r: XotiraRpc<Record<string, unknown>>) => r.holat === 'ok' ? yuborish(r.data)
    : r.holat === 'yoq' ? yuborish({ ok: false, code: 'FUNKSIYA_YOQ' })
      : r.holat === 'rad' ? yuborish({ ok: false, code: r.code }, r.status) : yuborish({ ok: false, code: 'SERVER_XATO' }, 502);
  if (so.amal === 'ai_xotira') {
    return natija(await xotiraRpc(env, 't2_ai_xotira_royxat_v1', { p_actor_id: actor, p_kompaniya_id: kompaniyaId, p_obyekt_id: musbat(so.obyekt_id), p_rejim: 'ekran' }));
  }
  const op = opId(so.operation_id);
  if (!op) return yuborish({ ok: false, code: 'OPERATION_ID_REQUIRED' }, 400);
  if (so.amal === 'ai_xotira_ochir') {
    const id = musbat(so.id);
    if (!id) return yuborish({ ok: false, code: 'PARAMS' }, 400);
    return natija(await xotiraRpc(env, 't2_ai_xotira_ochir_v1', { p_actor_id: actor, p_kompaniya_id: kompaniyaId, p_id: id, p_operation_id: op }));
  }
  if (so.amal !== 'ai_xotira_yoz') return yuborish({ ok: false, code: 'AMAL_NOMALUM' }, 400);
  const f = xotiraFiltr(typeof so.mazmun === 'string' ? so.mazmun : '');
  if (!f.ok) return yuborish({ ok: false, code: 'havola' in f ? 'BIR_MARTA_KIRITISH' : f.rad.tur === 'maxfiy' ? 'XOTIRA_MAXFIY' : f.rad.tur === 'jonli' ? 'XOTIRA_JONLI' : 'XOTIRA_INVALID',
    sabab: f.rad.sabab, ...('havola' in f ? { havola: f.havola } : {}) }, 400);
  const doira = so.doira === 'kompaniya' || so.doira === 'obyekt' ? so.doira : 'foydalanuvchi';
  const tur = XOTIRA_TURLARI.includes(so.tur as XotiraTur) ? so.tur : 'afzallik';
  const h = so.havola && typeof so.havola === 'object' ? so.havola as Record<string, unknown> : null;
  const havola = h && typeof h.yol === 'string' && /^\/[A-Za-z0-9/_-]{1,120}$/.test(h.yol) && typeof h.nom === 'string' ? { yol: h.yol, nom: h.nom.slice(0, 80) } : null;
  return natija(await xotiraRpc(env, 't2_ai_xotira_yoz_v1', {
    p_actor_id: actor, p_kompaniya_id: kompaniyaId, p_operation_id: op, p_id: musbat(so.id), p_doira: doira,
    p_obyekt_id: doira === 'obyekt' ? musbat(so.obyekt_id) : null, p_tur: tur, p_mazmun: f.mazmun, p_havola: havola, p_manba: so.manba === 'suhbat' ? 'suhbat' : 'qolda',
  }));
}

/** Modelga boradigan xotira (faqat shu kompaniya, shu foydalanuvchi, shu obyekt). null — funksiya yo'q yoki xato: eski yo'l. */
export async function aiXotiraKontekst(env: AgentRpcEnv, actor: number, kompaniyaId: number, obyektId: number | null, signal?: AbortSignal): Promise<XotiraBand[] | null> {
  const r = await xotiraRpc(env, 't2_ai_xotira_royxat_v1', { p_actor_id: actor, p_kompaniya_id: kompaniyaId, p_obyekt_id: obyektId, p_rejim: 'kontekst' }, signal);
  if (r.holat !== 'ok') return null;
  try { return xotiraJavobi(r.data).yozuvlar; } catch { return null; }
}
