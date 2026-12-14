/**
 * POST /api/kamchilik-triage — «Kamchilik ayting» FON navbati (GitHub Actions: .github/workflows/botlar-kunlik.yml, soatiga bir marta; inline emas).
 *  1) «tuzatildi» bo'lgan hisobotlar egasiga suhbatda xabar (Kamchilik boti, mavjud SUHBAT Worker; idempotent klient_id).
 *  2) Yangi hisobotlar AI triage: tur, og'irlik, modul, qayta hosil qilish qadamlari, javob qoralamasi; takror shu modul ochiq hisobotlari bilan
 *     o'xshashlikdan (AI boshqa kompaniya matnini KO'RMAYDI). Har chaqiruvda <= 3 ta (Nano baza + subrequest byudjeti).
 * Kirish FAQAT X-Cron-Kalit (BILDIRISHNOMA_CRON_KALIT; botlar bilan bir xil sir). Model chaqiruvi aiHisobli orqali (limit/byudjet OLDIN); KUZATUV_ACTOR_ID = platforma superadmini.
 * Javobda faqat sonlar.
 */
import { aiHisobli } from '../_shared/agent-hisob';
import { parseJsonText } from '../_shared/ai';
import type { AiEnv } from '../_shared/ai';
import { rpcData, type AgentRpcEnv } from '../_shared/agent-rpc';
import { tashqiMatnOra } from '../_shared/agent-prompt';
import { KAMCHILIK_BOT, botDmId, botKlientId } from '../_shared/bot-katalog';
import { TRIAGE_SXEMA, TRIAGE_TIZIM, takrorTop, triageAjrat, triageMatni, tuzatildiXabari } from '../_shared/kamchilik';
import { cronKalitTekshir } from './bildirishnoma-yetkaz';
import { ichkiSorov, type SuhbatEnv } from './suhbat';

type Env = AiEnv & AgentRpcEnv & Partial<Pick<SuhbatEnv, 'SUHBAT'>> & { BILDIRISHNOMA_CRON_KALIT?: string; KUZATUV_ACTOR_ID?: string; AGENT_ISH_YOQILGAN?: string };
const javob = (d: unknown, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });
export const PARTIYA = 3;

/** Bot nomidan odamga 1:1 suhbatga xabar. Worker ok:true qaytarsa true. */
export async function suhbatgaYubor(env: Pick<Env, 'SUHBAT'>, odamId: number, xabarId: number, matn: string): Promise<boolean> {
  if (!env.SUHBAT) return false;
  const aktor = { u: KAMCHILIK_BOT.id, k: [] as number[] };
  try {
    const dm = await env.SUHBAT.fetch(ichkiSorov(aktor, '/v1/dm', { method: 'POST', body: { hamroh: odamId } }));
    const d = (await dm.json().catch(() => null)) as { ok?: boolean } | null;
    if (!d || d.ok !== true) return false;
    const r = await env.SUHBAT.fetch(ichkiSorov(aktor, `/v1/suhbat/${botDmId(KAMCHILIK_BOT.id, odamId)}/xabar`, { method: 'POST', body: { klient_id: botKlientId(1_000_000 + xabarId), matn } }));
    return ((await r.json().catch(() => null)) as { ok?: boolean } | null)?.ok === true;
  } catch { return false; }
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const env = ctx.env;
  const k = cronKalitTekshir(ctx.request, env.BILDIRISHNOMA_CRON_KALIT);
  if (k === 'sozlanmagan') return javob({ ok: false, code: 'SOZLANMAGAN' }, 503);
  if (k === 'rad') return javob({ ok: false, code: 'RAD' }, 403);
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return javob({ ok: false, code: 'SERVER_SOZLANMAGAN' }, 503);
  const sana = { xabar: 0, triage: 0, takror: 0, xato: 0 };

  const xb = await rpcData(env, 't2_kamchilik_xabar_ol_v1', { p_limit: 5 });
  for (const x of (xb.ok && Array.isArray(xb.data.natija) ? xb.data.natija : []) as Array<{ id: number; actor_id: number; matn: string; mukofot_miqdor: number | null }>) {
    const ok = await suhbatgaYubor(env, x.actor_id, x.id, tuzatildiXabari(x.matn, x.mukofot_miqdor));
    await rpcData(env, 't2_kamchilik_xabar_belgila_v1', { p_id: x.id, p_ok: ok });
    if (ok) sana.xabar += 1; else sana.xato += 1;
  }

  const actor = Number(env.KUZATUV_ACTOR_ID);
  if (env.AGENT_ISH_YOQILGAN === '0' || !Number.isSafeInteger(actor) || actor <= 0) return javob({ ok: true, ...sana, ai: 'ochirilgan' });
  const ol = await rpcData(env, 't2_kamchilik_triage_ol_v1', { p_limit: PARTIYA });
  for (const q of (ol.ok && Array.isArray(ol.data.natija) ? ol.data.natija : []) as Array<{ id: number; matn: string; sahifa: string | null; rol: string | null; versiya: string | null; harakatlar: unknown; xatolar: unknown; api_xatolar: unknown }>) {
    let t = null as ReturnType<typeof triageAjrat>; let kod = 'AI_XATO';
    try {
      const r = await aiHisobli(env, actor, null, null, 'kamchilik_triage', {
        system: TRIAGE_TIZIM, text: tashqiMatnOra('kamchilik', triageMatni(q)), tier: 'fast', maxOutputTokens: 700, temperature: 0.2, jsonSchema: TRIAGE_SXEMA,
      });
      kod = 'JAVOB_YAROQSIZ';
      try { t = triageAjrat(parseJsonText(r.text)); } catch { t = null; }
    } catch (e) { kod = (e as { kod?: string })?.kod ?? 'AI_XATO'; }
    if (!t) { await rpcData(env, 't2_kamchilik_triage_yoz_v1', { p_id: q.id, p_ok: false, p_tur: null, p_ogirlik: null, p_modul: null, p_qadamlar: null, p_javob: null, p_takror_id: null, p_xato_kod: kod }); sana.xato += 1; continue; }
    const nom = await rpcData(env, 't2_kamchilik_nomzod_v1', { p_id: q.id, p_modul: t.modul });
    const takror = takrorTop(q.matn, (nom.ok && Array.isArray(nom.data.natija) ? nom.data.natija : []) as Array<{ id: number; matn: string }>);
    const y = await rpcData(env, 't2_kamchilik_triage_yoz_v1', { p_id: q.id, p_ok: true, p_tur: t.tur, p_ogirlik: t.ogirlik, p_modul: t.modul, p_qadamlar: t.qadamlar, p_javob: t.javob, p_takror_id: takror, p_xato_kod: null });
    if (y.ok) { sana.triage += 1; if (takror) sana.takror += 1; } else sana.xato += 1;
  }
  return javob({ ok: true, ...sana });
};

export const onRequestGet: PagesFunction<Env> = async () => javob({ ok: false, error: 'Faqat POST' }, 405);
