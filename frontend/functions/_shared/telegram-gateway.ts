/**
 * telegram-gateway.ts — Telegram Gateway (https://core.telegram.org/gateway/api) mijozi: telefonni Telegramdagi kod bilan tasdiqlash.
 *   checkSendAbility (oldindan haq olinadi; request_id qayta ishlatilsa sendVerificationMessage BEPUL) -> sendVerificationMessage -> checkVerificationStatus.
 * TELEGRAM_GATEWAY_TOKEN yo'q bo'lsa funksiya O'CHIQ (gatewayYoqilgan = false). Token faqat server tomonida, hech qachon javob/jurnalga chiqmaydi.
 * Hisobot (callback) URL KERAK EMAS: kod foydalanuvchidan olinadi va checkVerificationStatus(request_id, code) bilan tekshiriladi.
 */
const BAZA = 'https://gatewayapi.telegram.org/';

export type GatewayEnv = { TELEGRAM_GATEWAY_TOKEN?: string };
export type GatewayXato = 'SOZLANMAGAN' | 'TELEGRAM_YOQ' | 'GATEWAY_SOZLAMA' | 'GATEWAY_XATO' | 'TARMOQ';
type Javob = { ok: boolean; result?: Record<string, unknown>; error?: string };

export const gatewayYoqilgan = (env: GatewayEnv): boolean => String(env.TELEGRAM_GATEWAY_TOKEN ?? '').trim().length >= 10;

/** Gateway xato satrini bizning kodga: token/balans — sozlama xatosi; raqam Telegramda yo'q/yuborib bo'lmaydi — TELEGRAM_YOQ. */
export function xatoKodi(error: string | undefined): GatewayXato {
  const e = String(error ?? '').toUpperCase();
  if (/TOKEN|BALANCE|ACCESS|FUNDS|UNAUTHORI/.test(e)) return 'GATEWAY_SOZLAMA';
  if (/PHONE|NUMBER|SEND|ABILITY|OCCUPIED|NOT_FOUND|BLOCK/.test(e)) return 'TELEGRAM_YOQ';
  return 'GATEWAY_XATO';
}

async function chaqir(env: GatewayEnv, metod: string, yuk: Record<string, unknown>, fetchFn: typeof fetch): Promise<{ d: Javob } | { xato: GatewayXato }> {
  if (!gatewayYoqilgan(env)) return { xato: 'SOZLANMAGAN' };
  try {
    const r = await fetchFn(BAZA + metod, {
      method: 'POST', headers: { Authorization: 'Bearer ' + String(env.TELEGRAM_GATEWAY_TOKEN).trim(), 'Content-Type': 'application/json' },
      body: JSON.stringify(yuk), signal: AbortSignal.timeout(8000),
    });
    const d = (await r.json().catch(() => null)) as Javob | null;
    if (!d || typeof d.ok !== 'boolean') return { xato: 'GATEWAY_XATO' };
    return { d };
  } catch { return { xato: 'TARMOQ' }; }
}

export type YuborNatija = { ok: true; requestId: string; narx: number | null } | { ok: false; code: GatewayXato; raw?: string };

/** 1) checkSendAbility (haq shu yerda), 2) sendVerificationMessage(request_id) — qo'shimcha haq YO'Q. Kodni Telegram o'zi yaratadi. */
export async function kodYubor(env: GatewayEnv, telefon: string, o: { kodUzunlik: number; ttl: number; payload?: string }, fetchFn: typeof fetch = fetch): Promise<YuborNatija> {
  const a = await chaqir(env, 'checkSendAbility', { phone_number: telefon }, fetchFn);
  if ('xato' in a) return { ok: false, code: a.xato };
  if (!a.d.ok || !a.d.result || typeof a.d.result.request_id !== 'string') return { ok: false, code: xatoKodi(a.d.error), raw: a.d.error };
  const requestId = a.d.result.request_id;
  const s = await chaqir(env, 'sendVerificationMessage', {
    phone_number: telefon, request_id: requestId, code_length: o.kodUzunlik, ttl: o.ttl, ...(o.payload ? { payload: o.payload.slice(0, 128) } : {}),
  }, fetchFn);
  if ('xato' in s) return { ok: false, code: s.xato };
  if (!s.d.ok) return { ok: false, code: xatoKodi(s.d.error), raw: s.d.error };
  const narx = typeof a.d.result.request_cost === 'number' ? a.d.result.request_cost : null;
  return { ok: true, requestId, narx };
}

export type TekshirNatija = { ok: true; holat: 'togri' | 'notogri' | 'urinish_tugadi' | 'muddat_otdi' | 'nomalum' } | { ok: false; code: GatewayXato };

/** checkVerificationStatus(request_id, code): code_valid -> to'g'ri. Telegram konversiyani ham shu chaqiruvdan hisoblaydi. */
export async function kodTekshir(env: GatewayEnv, requestId: string, kod: string, fetchFn: typeof fetch = fetch): Promise<TekshirNatija> {
  const c = await chaqir(env, 'checkVerificationStatus', { request_id: requestId, code: kod }, fetchFn);
  if ('xato' in c) return { ok: false, code: c.xato };
  if (!c.d.ok) return { ok: false, code: xatoKodi(c.d.error) === 'GATEWAY_SOZLAMA' ? 'GATEWAY_SOZLAMA' : 'GATEWAY_XATO' };
  const h = (c.d.result?.verification_status as { status?: string } | undefined)?.status;
  if (h === 'code_valid') return { ok: true, holat: 'togri' };
  if (h === 'code_invalid') return { ok: true, holat: 'notogri' };
  if (h === 'code_max_attempts_exceeded') return { ok: true, holat: 'urinish_tugadi' };
  if (h === 'expired') return { ok: true, holat: 'muddat_otdi' };
  return { ok: true, holat: 'nomalum' };
}
