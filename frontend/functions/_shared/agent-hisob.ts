/**
 * AI chaqiruvlarining YAGONA hisobli o'rami: (1) limit va hamyon tekshiruvi — limit yo'q/tugagan/token yo'q bo'lsa model CHAQIRILMAYDI;
 * (2) chaqiruv; (3) haqiqiy sarf jurnalga va kompaniya hamyonidan (ustama bilan) yechiladi. Agentga tegishli HAR QANDAY model chaqiruvi
 * (jumladan smeta-AI) shu orqali o'tishi shart — shunda xarajat, foyda va limit nazorat ostida bo'ladi.
 */
import { aiCall as aiXom, aiPublicError, type AiEnv, type AiRequest, type AiResponse } from './ai';
import { rpcData, type AgentRpcEnv, type RpcNatija } from './agent-rpc';
import { telemetriyaYoz, xatoKodi, yuzaAniqla } from './ai-telemetriya';
import { AI_OCHIQ_XABAR, aiOchiqKodmi } from './ai-ochirgich';

const JAVOB = { headers: { 'Cache-Control': 'no-store' } };

export class ByudjetXatosi extends Error { constructor(readonly kod: string, readonly xabar: string) { super(kod); } }
const BYUDJET_XABAR: Record<string, string> = {
  BYUDJET_YOQ: 'AI uchun oylik limit belgilanmagan — avval Boshqaruv → AI markazi → Xarajat bo‘limida limit qo‘ying',
  BYUDJET_TUGADI: 'AI oylik limiti tugadi — limitni oshiring yoki keyingi oyni kuting',
  TOKEN_YETMAYDI: 'Tokenlar yetarli emas — hisobni to‘ldiring',
  KOMPANIYA_AI_OCHIQ: AI_OCHIQ_XABAR.KOMPANIYA_AI_OCHIQ,
  PLATFORMA_AI_OCHIQ: AI_OCHIQ_XABAR.PLATFORMA_AI_OCHIQ,
  TOKEN_LIMIT_TUGADI: 'Kompaniyaning AI oylik token limiti tugadi — admin limitni oshirishi mumkin',
};

export type HisobOpts = {
  /** Oldindan (parallel) boshlangan `sarf_tekshir` — model chaqiruvidan OLDIN kutiladi; rad bo'lsa model CHAQIRILMAYDI. */
  preflightRpc?: Promise<RpcNatija>;
  /** waitUntil: javobdan keyingi hisob (sarf_yoz + telemetriya) javobni to'smasin. Yo'q bo'lsa — avvalgidek kutiladi. */
  defer?: (work: Promise<unknown>) => void;
};
/** `sarf_tekshir` RPC — chaqiruvchi uni erta boshlab, `aiHisobli(..., { preflightRpc })` ga bera oladi. */
export const sarfTekshirBoshla = (env: AgentRpcEnv, actor: number, kid: number | null, signal?: AbortSignal): Promise<RpcNatija> =>
  rpcData(env, 't2_agent_sarf_tekshir_v1', { p_actor_id: actor, p_kompaniya_id: kid }, signal);

/** BARCHA model chaqiruvlari shu orqali: (1) limit tekshiruvi — limit yo'q/tugagan bo'lsa model CHAQIRILMAYDI; (2) chaqiruv; (3) haqiqiy sarf jurnalga. */
export async function aiHisobli(env: AiEnv & AgentRpcEnv, actor: number, kid: number | null, profil: string | null, amal: string, req: AiRequest, preflight?: AbortSignal, opts: HisobOpts = {}): Promise<AiResponse> {
  const { defer } = opts;
  /** Hisob yozuvlari: defer bo'lsa javobdan keyin; xato baribir logga yoziladi. */
  const hisob = async (work: Promise<unknown>) => {
    if (!defer) { await work; return; }
    const safe = work.catch((e) => { console.error('aiHisobli: hisob yozuvi bajarilmadi', amal, e instanceof Error ? e.message : String(e)); });
    try { defer(safe); } catch { await safe; }
  };
  const t = await (opts.preflightRpc ?? sarfTekshirBoshla(env, actor, kid, preflight));
  preflight?.throwIfAborted();
  if (!t.ok) { const c = String(t.data.code ?? ''); await hisob(telemetriyaYoz(env, { actor, kompaniyaId: kid, yuza: yuzaAniqla(amal, profil), ok: false, xatoKod: c || 'HISOB_XATOSI', niyat: amal })); throw new ByudjetXatosi(c, BYUDJET_XABAR[c] ?? 'AI hozir mavjud emas'); }
  const t0 = Date.now();
  const yuza = yuzaAniqla(amal, profil);
  let r: AiResponse;
  try { r = await aiXom(env, req); } catch (e) {
    await hisob(Promise.all([
      rpcData(env, 't2_agent_sarf_yoz_v1', { p_actor_id: actor, p_kompaniya_id: kid, p_profil: profil, p_amal: amal, p_model: req.model ?? null, p_kirish: 0, p_chiqish: 0, p_narx_usd: 0, p_muvaffaqiyat: false }).catch(() => null),
      telemetriyaYoz(env, { actor, kompaniyaId: kid, yuza, model: req.model ?? null, kechikishMs: Date.now() - t0, ok: false, xatoKod: xatoKodi(e), niyat: amal, manba: 'model' }),
    ]));
    throw e;
  }
  const kechikishMs = Date.now() - t0;
  await hisob(Promise.all([
    rpcData(env, 't2_agent_sarf_yoz_v1', { p_actor_id: actor, p_kompaniya_id: kid, p_profil: profil, p_amal: amal, p_model: r.model, p_kirish: r.usage?.inputTokens ?? 0, p_chiqish: r.usage?.outputTokens ?? 0, p_narx_usd: r.usage?.cost ?? null, p_muvaffaqiyat: true }),
    telemetriyaYoz(env, { actor, kompaniyaId: kid, yuza, model: r.model, kechikishMs, ok: true, niyat: amal, kirish: r.usage?.inputTokens, chiqish: r.usage?.outputTokens, manba: 'model' }),
  ]));
  return r;
}
/** Model xatosi/limit xatosini foydalanuvchiga tushunarli ma'lumotga aylantiradi (status + tana). */
export function aiXatoMalumoti(e: unknown): { status: number; body: Record<string, unknown> } {
  if (e instanceof ByudjetXatosi) return { status: 402, body: { ok: false, code: e.kod, error: e.xabar, ...(aiOchiqKodmi(e.kod) ? { ai_ochirilgan: true } : {}) } };
  const p = aiPublicError(e);
  /* Hisob muammosi Cloudflare jurnaliga alohida belgi bilan tushadi (monitor/egasi ko'radi); foydalanuvchiga qayta urinish taklif qilinmaydi. */
  if (p.hisob) console.error(JSON.stringify({ tur: 'ai_provayder_hisob', status: (e as { status?: number }).status ?? null }));
  return { status: p.code === 'not_configured' ? 503 : 502, body: { ok: false, code: p.code, error: p.message, ...(p.hisob ? { provayder_hisob: true } : {}) } };
}
export function aiXatoJavobi(e: unknown): Response {
  const m = aiXatoMalumoti(e);
  return Response.json(m.body, { status: m.status, ...JAVOB });
}

/** Admin tanlagan (katalogdagi) model; yo'q bo'lsa server standarti (tier). */
export const modelOf = (m: RpcNatija): string | undefined => (typeof m.data.model === 'string' && m.data.model ? m.data.model : undefined);
