/**
 * AI O'CHIRGICH (migratsiya 20270212010800): bitta tugma bilan pullik AI chaqiruvlarini to'xtatish — platforma (superadmin) va kompaniya (admin).
 *
 * QOPQOQ bitta joyda: bazadagi `t2_agent_sarf_tekshir_v1` (limit/hamyon tekshiruvi) — barcha model yo'llari (aiHisobli, Workers AI, fon ishchilar)
 * AVVALDAN shu orqali o'tadi; o'chirgich o'sha funksiya ichida o'qiladi => qo'shimcha so'rov yo'q. O'chiq bo'lsa tekshiruv rad etadi:
 * provayderga so'rov ketmaydi, token yechilmaydi.
 *
 * Bu fayl: (1) o'chiq holat uchun odamga tushunarli xabar (narx/USD yo'q), (2) sarf_tekshir'dan o'tmaydigan yagona pullik yo'l — ovozni matnga
 * aylantirish (ombor-ovoz) — uchun ~1 daqiqa keshlangan tekshiruv. FAIL-SAFE: holatni o'qib bo'lmasa (RPC yo'q — migratsiya qo'llanmagan, tarmoq xatosi,
 * kutilmagan javob) — AI YOQIQ deb hisoblanadi, ya'ni xatti-harakat avvalgidek.
 */
import { supabaseBaseUrl } from './supabase-url';

export const AI_OCHIQ_XABAR = {
  PLATFORMA_AI_OCHIQ: 'AI vaqtincha o‘chirilgan. Uni platforma administratori yoqadi.',
  KOMPANIYA_AI_OCHIQ: 'Kompaniya administratori AI ni o‘chirgan. Yoqish uchun administratorga murojaat qiling (Sozlamalar → AI).',
} as const;
export type AiOchiqKod = keyof typeof AI_OCHIQ_XABAR;
export const aiOchiqKodmi = (k: unknown): k is AiOchiqKod => k === 'PLATFORMA_AI_OCHIQ' || k === 'KOMPANIYA_AI_OCHIQ';

export type AiOchirgichEnv = { SUPABASE_URL?: string; SUPABASE_KEY?: string };
export type AiOchirgichHolat = { ochiq: true } | { ochiq: false; kod: AiOchiqKod; xabar: string };

const KESH_MS = 60_000;
const KESH_MAX = 200;
const kesh = new Map<number, { t: number; h: AiOchirgichHolat }>();
export const aiOchirgichKeshTozala = () => kesh.clear();

/** Holatni bazadan o'qiydi (a'zolik tekshiruvi bilan). Aniq javob bo'lmasa — AI yoqiq (fail-safe). Aniq javob ~1 daqiqa keshlanadi. */
export async function aiOchirgichHolati(env: AiOchirgichEnv, actor: number, kompaniyaId: number, now = Date.now()): Promise<AiOchirgichHolat> {
  const bor = kesh.get(kompaniyaId);
  if (bor && now - bor.t < KESH_MS) return bor.h;
  try {
    if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return { ochiq: true };
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/t2_ai_ochirgich_holat_v1', {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_actor_id: actor, p_kompaniya_id: kompaniyaId }), signal: AbortSignal.timeout(3000),
    });
    if (!r || !r.ok) return { ochiq: true };
    const d = await r.json() as { ok?: unknown; ai_ochiq?: unknown; daraja?: unknown } | null;
    if (!d || d.ok !== true || typeof d.ai_ochiq !== 'boolean') return { ochiq: true };
    const h: AiOchirgichHolat = d.ai_ochiq ? { ochiq: true }
      : (() => { const kod: AiOchiqKod = d.daraja === 'platforma' ? 'PLATFORMA_AI_OCHIQ' : 'KOMPANIYA_AI_OCHIQ'; return { ochiq: false as const, kod, xabar: AI_OCHIQ_XABAR[kod] }; })();
    if (kesh.size >= KESH_MAX) kesh.clear();
    kesh.set(kompaniyaId, { t: now, h });
    return h;
  } catch { return { ochiq: true }; }
}

/** O'chiq bo'lsa darhol oddiy xabar bilan javob (402, avvalgi limit xatolari bilan bir xil shakl); yoqiq bo'lsa null. */
export async function aiOchirgichRad(env: AiOchirgichEnv, actor: number, kompaniyaId: number): Promise<Response | null> {
  const h = await aiOchirgichHolati(env, actor, kompaniyaId);
  if (h.ochiq) return null;
  return Response.json({ ok: false, code: h.kod, error: h.xabar, ai_ochirilgan: true }, { status: 402, headers: { 'Cache-Control': 'no-store' } });
}
