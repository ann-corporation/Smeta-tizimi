/**
 * ESF holat webhooki (operator → QURAI). Tekshirib bo'lmaydigan hamma narsa RAD etiladi.
 *
 *  1. Sozlanmagan (ESF_PROVIDER yoki ESF_WEBHOOK_SECRET yo'q) → 501 ESF_NOT_CONFIGURED; tana o'qilmaydi, bazaga hech narsa yozilmaydi.
 *  2. Tana ≤ 64 KB. Imzo: HMAC-SHA256(secret, `${timestamp}.${xom_tana}`) hex, sarlavhalar `X-ESF-Timestamp` (unix soniya) va
 *     `X-ESF-Signature` (`sha256=<hex>` yoki `<hex>`), doimiy vaqtli solishtirish; ±300 s dan eski/kelajak — rad (qayta yuborish hujumi).
 *     DIQQAT: bu QURAI ning neytral sxemasi. Haqiqiy operator boshqa sxema ishlatsa, adapter o'z `imzoTekshir` ini beradi
 *     (docs/ESF_INTEGRATSIYA.md — tekshirilmagan).
 *  3. Hodisa: { hodisa_id, tashqi_id, holat: yuborildi|qabul|rad }. Boshqa shakl — 400.
 *  4. Idempotent: `t2_esf_webhook_qabul_v1` (provider, hodisa_id) bo'yicha bir marta yozadi; takror — 200 {takror:true};
 *     bir xil hodisa_id, boshqa tana — 409. Javob chegarada tekshiriladi: `{ ok: true }` o'zi (takror yo'q) — 502, operator qayta yuboradi.
 */
import { supabaseBaseUrl } from '../supabase-url';
import type { EsfEnv } from './provayder';

export const ESF_WEBHOOK_TANA_CHEGARA = 65_536;
export const ESF_WEBHOOK_VAQT_OYNA_S = 300;
const NO_STORE = { 'Cache-Control': 'no-store' } as const;
const javob = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: NO_STORE });

export type EsfWebhookHolat = 'yuborildi' | 'qabul' | 'rad';
export interface EsfHodisa { hodisaId: string; tashqiId: string; holat: EsfWebhookHolat }
export type EsfSaqlaNatija = { ok: true; takror: boolean; natija: string | null } | { ok: false; code: string };
export interface EsfWebhookDeps {
  /** Webhook sozlamasi; null — ulanmagan. */
  sozlama: { provider: string; sir: string } | null;
  saqla: (p: { provider: string; hodisa: EsfHodisa; tanaSha256: string }) => Promise<unknown>;
  hozirMs?: () => number;
}

const enc = new TextEncoder();
async function hmacHex(sir: string, matn: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(sir), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(matn)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function sha256Hex(matn: string): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(matn)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function teng(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
/** Neytral imzo (test va kelajak adapteri uchun ham shu funksiya). */
export async function esfWebhookImzo(sir: string, timestamp: string, tana: string): Promise<string> {
  return 'sha256=' + await hmacHex(sir, `${timestamp}.${tana}`);
}

const ID = /^[A-Za-z0-9._:-]{1,128}$/;
export function esfHodisaOqi(raw: unknown): EsfHodisa | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const hodisaId = o.hodisa_id, tashqiId = o.tashqi_id, holat = o.holat;
  if (typeof hodisaId !== 'string' || !ID.test(hodisaId)) return null;
  if (typeof tashqiId !== 'string' || !ID.test(tashqiId)) return null;
  if (holat !== 'yuborildi' && holat !== 'qabul' && holat !== 'rad') return null;
  return { hodisaId, tashqiId, holat };
}

/** RPC javobini chegarada tekshirish: ok:true bo'lsa `takror` boolean bo'lishi SHART. */
export function saqlaJavobTekshir(r: unknown): EsfSaqlaNatija {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return { ok: false, code: 'ESF_STORE_FAILED' };
  const o = r as Record<string, unknown>;
  if (o.ok === true) {
    if (typeof o.takror !== 'boolean') return { ok: false, code: 'ESF_STORE_FAILED' };
    return { ok: true, takror: o.takror, natija: typeof o.natija === 'string' ? o.natija : null };
  }
  return { ok: false, code: typeof o.code === 'string' ? o.code : 'ESF_STORE_FAILED' };
}

export async function esfWebhookQabul(req: Request, deps: EsfWebhookDeps): Promise<Response> {
  if (req.method !== 'POST') return javob(405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
  const s = deps.sozlama;
  if (!s || !s.provider.trim() || s.sir.length < 32) return javob(501, { ok: false, code: 'ESF_NOT_CONFIGURED', error: 'ESF operatori ulanmagan.' });

  const uzunlik = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(uzunlik) && uzunlik > ESF_WEBHOOK_TANA_CHEGARA) return javob(413, { ok: false, code: 'ESF_PAYLOAD_TOO_LARGE' });
  const tana = await req.text();
  if (enc.encode(tana).length > ESF_WEBHOOK_TANA_CHEGARA) return javob(413, { ok: false, code: 'ESF_PAYLOAD_TOO_LARGE' });

  const ts = req.headers.get('x-esf-timestamp') ?? '';
  const imzo = (req.headers.get('x-esf-signature') ?? '').trim().toLowerCase();
  if (!/^\d{9,11}$/.test(ts) || !/^(?:sha256=)?[0-9a-f]{64}$/.test(imzo)) return javob(401, { ok: false, code: 'ESF_SIGNATURE_INVALID' });
  const kutilgan = await esfWebhookImzo(s.sir, ts, tana);
  if (!teng(imzo.startsWith('sha256=') ? imzo : 'sha256=' + imzo, kutilgan)) return javob(401, { ok: false, code: 'ESF_SIGNATURE_INVALID' });
  const hozir = (deps.hozirMs ?? Date.now)();
  if (Math.abs(hozir / 1000 - Number(ts)) > ESF_WEBHOOK_VAQT_OYNA_S) return javob(401, { ok: false, code: 'ESF_TIMESTAMP_INVALID' });

  let raw: unknown;
  try { raw = JSON.parse(tana); } catch { return javob(400, { ok: false, code: 'ESF_PAYLOAD_INVALID' }); }
  const hodisa = esfHodisaOqi(raw);
  if (!hodisa) return javob(400, { ok: false, code: 'ESF_PAYLOAD_INVALID' });

  let r: EsfSaqlaNatija;
  try { r = saqlaJavobTekshir(await deps.saqla({ provider: s.provider, hodisa, tanaSha256: await sha256Hex(tana) })); }
  catch { r = { ok: false, code: 'ESF_STORE_FAILED' }; }
  if (!r.ok) {
    if (r.code === 'HODISA_ZIDDIYAT') return javob(409, { ok: false, code: 'ESF_EVENT_CONFLICT' });
    if (r.code === 'PARAMS') return javob(400, { ok: false, code: 'ESF_PAYLOAD_INVALID' });
    return javob(502, { ok: false, code: 'ESF_STORE_FAILED' });
  }
  return javob(200, { ok: true, takror: r.takror });
}

/** Ishlab chiqarish uchun bog'lash: muhitdan sozlama va service_role RPC. Secret bo'lmasa — sozlanmagan. */
export function esfWebhookDepsEnv(env: EsfEnv & { SUPABASE_URL?: string; SUPABASE_KEY?: string }): EsfWebhookDeps {
  const provider = (env.ESF_PROVIDER ?? '').trim().toLowerCase();
  const sir = env.ESF_WEBHOOK_SECRET ?? '';
  const tayyor = !!provider && sir.length >= 32 && !!env.SUPABASE_URL && !!env.SUPABASE_KEY;
  return {
    sozlama: tayyor ? { provider, sir } : null,
    saqla: async ({ provider: pr, hodisa, tanaSha256 }) => {
      const r = await fetch(supabaseBaseUrl(String(env.SUPABASE_URL)) + '/rest/v1/rpc/t2_esf_webhook_qabul_v1', {
        method: 'POST',
        headers: { apikey: String(env.SUPABASE_KEY), Authorization: 'Bearer ' + String(env.SUPABASE_KEY), 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_provider: pr, p_hodisa_id: hodisa.hodisaId, p_tashqi_id: hodisa.tashqiId, p_holat: hodisa.holat, p_body_sha256: tanaSha256 }),
      });
      if (!r.ok) return null;
      return r.json().catch(() => null);
    },
  };
}
