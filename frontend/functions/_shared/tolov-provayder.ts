/**
 * tolov-provayder.ts — token onlayn to'lov: Payme (Paycom) Merchant API + Click SHOP API.
 *
 * Mantiq bazada (t2_token_payme_* / t2_token_click_*, migratsiya 20270212004930): holat mashinasi, summa tekshiruvi, bitta-kredit.
 * Bu yerda: autentifikatsiya (Payme Basic, Click MD5 sign_string), protokol xatolari, javob shakllari, checkout URL.
 * Hamma summa — BUTUN TIYIN (so'm x 100). Payme: tiyin; Click: so'm matni ("50000.00") -> tiyin satr bo'yicha (float YO'Q).
 * Sirlar env'dan (PAYME_MERCHANT_ID, PAYME_KEY, CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY; TOLOV_TEST='1' — sinov checkout).
 * Sozlanmagan provayder: endpoint 503 TOLOV_O_CHIRILGAN; UI uni yashiradi (/api/tolov/sozlama).
 */
import { md5Hex, teng } from './md5';
import { supabaseBaseUrl } from './supabase-url';

export type TolovEnv = {
  SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT?: string; PUBLIC_ORIGIN?: string;
  PAYME_MERCHANT_ID?: string; PAYME_KEY?: string;
  CLICK_SERVICE_ID?: string; CLICK_MERCHANT_ID?: string; CLICK_SECRET_KEY?: string;
  TOLOV_TEST?: string;
};
export type TolovRpc = (nom: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;

const bor = (v: string | undefined) => typeof v === 'string' && v.trim().length > 0;
export const paymeYoqilgan = (e: TolovEnv) => bor(e.PAYME_MERCHANT_ID) && bor(e.PAYME_KEY);
export const clickYoqilgan = (e: TolovEnv) => bor(e.CLICK_SERVICE_ID) && bor(e.CLICK_MERCHANT_ID) && bor(e.CLICK_SECRET_KEY);
export const tolovSinov = (e: TolovEnv) => e.TOLOV_TEST === '1' || e.TOLOV_TEST === 'true';

export const OCHIRILGAN = () => Response.json({ ok: false, code: 'TOLOV_O_CHIRILGAN', error: 'Bu to‘lov usuli hozir ulanmagan.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });

/** Service-role RPC (PostgREST). Tarmoq/HTTP xatosida tashlaydi — chaqiruvchi provayder «tizim xatosi» ga o'giradi (provayder qayta urinadi). */
export function supabaseRpc(env: TolovEnv): TolovRpc {
  return async (nom, args) => {
    if (!env.SUPABASE_URL || !env.SUPABASE_KEY) throw new Error('CONFIG');
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    });
    if (!r.ok) throw new Error('RPC_' + r.status);
    const j = await r.json();
    if (!j || typeof j !== 'object') throw new Error('RPC_BOSH');
    return j as Record<string, unknown>;
  };
}

/* ───────────────────────── Payme ───────────────────────── */
type Til = { uz: string; ru: string; en: string };
const PAYME_XATO: Record<string, { kod: number; xabar: Til; data?: string }> = {
  ORDER_YOQ: { kod: -31050, data: 'order_id', xabar: { uz: 'Buyurtma topilmadi', ru: 'Заказ не найден', en: 'Order not found' } },
  TOLANGAN: { kod: -31051, data: 'order_id', xabar: { uz: 'Buyurtma allaqachon toʻlangan', ru: 'Заказ уже оплачен', en: 'Order already paid' } },
  BEKOR: { kod: -31051, data: 'order_id', xabar: { uz: 'Buyurtma bekor qilingan', ru: 'Заказ отменён', en: 'Order cancelled' } },
  ORDER_BAND: { kod: -31099, data: 'order_id', xabar: { uz: 'Buyurtma band', ru: 'Заказ занят другой транзакцией', en: 'Order is busy' } },
  SUMMA_NOTOGRI: { kod: -31001, xabar: { uz: 'Summa notoʻgʻri', ru: 'Неверная сумма', en: 'Wrong amount' } },
  TR_YOQ: { kod: -31003, xabar: { uz: 'Tranzaksiya topilmadi', ru: 'Транзакция не найдена', en: 'Transaction not found' } },
  BEKOR_MUMKIN_EMAS: { kod: -31007, xabar: { uz: 'Buyurtma bajarilgan, tranzaksiyani bekor qilib boʻlmaydi', ru: 'Заказ выполнен. Невозможно отменить транзакцию', en: 'Order completed, transaction cannot be cancelled' } },
  BAJARIB_BOLMAYDI: { kod: -31008, xabar: { uz: 'Amalni bajarib boʻlmaydi', ru: 'Невозможно выполнить операцию', en: 'Operation cannot be performed' } },
  SOROV_NOTOGRI: { kod: -32600, xabar: { uz: 'Soʻrov notoʻgʻri', ru: 'Неверный запрос', en: 'Invalid request' } },
};
const PAYME_UMUMIY = {
  AUTH: { kod: -32504, xabar: { uz: 'Ruxsat yoʻq', ru: 'Недостаточно привилегий для выполнения метода', en: 'Insufficient privileges' } },
  PARSE: { kod: -32700, xabar: { uz: 'JSON xato', ru: 'Ошибка разбора JSON', en: 'Parse error' } },
  SOROV: { kod: -32600, xabar: { uz: 'Soʻrov notoʻgʻri', ru: 'Неверный запрос', en: 'Invalid request' } },
  METOD: { kod: -32601, xabar: { uz: 'Metod topilmadi', ru: 'Метод не найден', en: 'Method not found' } },
  POST: { kod: -32300, xabar: { uz: 'Faqat POST', ru: 'Только POST', en: 'POST only' } },
  TIZIM: { kod: -32400, xabar: { uz: 'Tizim xatosi', ru: 'Внутренняя ошибка', en: 'System error' } },
} as const;

const rpcJavob = (id: unknown, result: unknown) => Response.json({ jsonrpc: '2.0', id: id ?? null, result }, { headers: { 'Cache-Control': 'no-store' } });
const rpcXato = (id: unknown, e: { kod: number; xabar: Til; data?: string }) =>
  Response.json({ jsonrpc: '2.0', id: id ?? null, error: { code: e.kod, message: e.xabar, ...(e.data ? { data: e.data } : {}) } }, { headers: { 'Cache-Control': 'no-store' } });

/** Basic auth: login «Paycom», parol — PAYME_KEY. */
export function paymeAvtorizatsiya(req: Request, env: TolovEnv): boolean {
  const h = req.headers.get('authorization') ?? '';
  const m = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(h.trim());
  if (!m || !bor(env.PAYME_KEY)) return false;
  let dek = '';
  try { dek = new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))); } catch { return false; }
  return teng(dek, 'Paycom:' + env.PAYME_KEY);
}

const butunMusbat = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);
const orderId = (p: Record<string, unknown>): number | null => {
  const a = p.account as Record<string, unknown> | undefined;
  const s = a && typeof a === 'object' ? a.order_id : undefined;
  const n = typeof s === 'string' && /^\d{1,15}$/.test(s) ? Number(s) : typeof s === 'number' ? s : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

export async function paymeIshla(req: Request, env: TolovEnv, rpc: TolovRpc = supabaseRpc(env)): Promise<Response> {
  if (!paymeYoqilgan(env)) return OCHIRILGAN();
  if (req.method !== 'POST') return rpcXato(null, PAYME_UMUMIY.POST);
  let govdaId: unknown = null;
  // Avtorizatsiya HAR so'rovda va tana o'qilishidan oldin (xato -32504, HTTP 200 — Payme shuni kutadi).
  if (!paymeAvtorizatsiya(req, env)) return rpcXato(null, PAYME_UMUMIY.AUTH);
  let tana: Record<string, unknown>;
  try { const j = await req.json(); if (!j || typeof j !== 'object' || Array.isArray(j)) return rpcXato(null, PAYME_UMUMIY.SOROV); tana = j as Record<string, unknown>; }
  catch { return rpcXato(null, PAYME_UMUMIY.PARSE); }
  govdaId = tana.id ?? null;
  const metod = tana.method;
  const p = (tana.params && typeof tana.params === 'object' && !Array.isArray(tana.params) ? tana.params : {}) as Record<string, unknown>;
  if (typeof metod !== 'string') return rpcXato(govdaId, PAYME_UMUMIY.SOROV);
  const xato = (kod: string) => rpcXato(govdaId, PAYME_XATO[kod] ?? PAYME_UMUMIY.TIZIM);
  const holatKod = (h: unknown) => (h === 'yaratildi' ? 1 : h === 'bajarildi' ? 2 : -1);
  const vaqt = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
  const trId = typeof p.id === 'string' && p.id.length > 0 && p.id.length <= 100 ? p.id : null;
  try {
    switch (metod) {
      case 'CheckPerformTransaction': {
        const oid = orderId(p); const tiyin = butunMusbat(p.amount);
        if (tiyin == null) return xato('SUMMA_NOTOGRI');
        if (oid == null) return xato('ORDER_YOQ');
        const r = await rpc('t2_token_payme_tekshir_v1', { p_order: oid, p_tiyin: tiyin });
        return r.ok === true ? rpcJavob(govdaId, { allow: true }) : xato(String(r.code));
      }
      case 'CreateTransaction': {
        const oid = orderId(p); const tiyin = butunMusbat(p.amount); const t = butunMusbat(p.time);
        if (!trId || t == null) return xato('SOROV_NOTOGRI');
        if (tiyin == null) return xato('SUMMA_NOTOGRI');
        if (oid == null) return xato('ORDER_YOQ');
        const r = await rpc('t2_token_payme_yarat_v1', { p_id: trId, p_vaqt: t, p_order: oid, p_tiyin: tiyin });
        return r.ok === true ? rpcJavob(govdaId, { create_time: vaqt(r.yaratildi_ms), transaction: String(r.tr), state: holatKod(r.holat) }) : xato(String(r.code));
      }
      case 'PerformTransaction': {
        if (!trId) return xato('TR_YOQ');
        const r = await rpc('t2_token_payme_bajar_v1', { p_id: trId });
        return r.ok === true ? rpcJavob(govdaId, { transaction: String(r.tr), perform_time: vaqt(r.bajarildi_ms), state: holatKod(r.holat) }) : xato(String(r.code));
      }
      case 'CancelTransaction': {
        if (!trId) return xato('TR_YOQ');
        const sabab = Number.isSafeInteger(p.reason) ? Number(p.reason) : 0;
        const r = await rpc('t2_token_payme_bekor_v1', { p_id: trId, p_sabab: sabab });
        return r.ok === true ? rpcJavob(govdaId, { transaction: String(r.tr), cancel_time: vaqt(r.bekor_ms), state: holatKod(r.holat) }) : xato(String(r.code));
      }
      case 'CheckTransaction': {
        if (!trId) return xato('TR_YOQ');
        const r = await rpc('t2_token_payme_holat_v1', { p_id: trId });
        if (r.ok !== true) return xato(String(r.code));
        return rpcJavob(govdaId, { create_time: vaqt(r.yaratildi_ms), perform_time: vaqt(r.bajarildi_ms), cancel_time: vaqt(r.bekor_ms), transaction: String(r.tr), state: holatKod(r.holat), reason: r.sabab ?? null });
      }
      case 'GetStatement': {
        const from = typeof p.from === 'number' ? p.from : NaN; const to = typeof p.to === 'number' ? p.to : NaN;
        if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from > to) return xato('SOROV_NOTOGRI');
        const r = await rpc('t2_token_payme_royxat_v1', { p_from: from, p_to: to });
        const royxat = Array.isArray(r.tranzaksiyalar) ? r.tranzaksiyalar as Record<string, unknown>[] : [];
        return rpcJavob(govdaId, { transactions: royxat.map((x) => ({
          id: String(x.tashqi_id), time: vaqt(x.provayder_vaqt_ms), amount: vaqt(x.summa_tiyin), account: { order_id: String(x.sorov_id) },
          create_time: vaqt(x.yaratildi_ms), perform_time: vaqt(x.bajarildi_ms), cancel_time: vaqt(x.bekor_ms), transaction: String(x.tr),
          state: holatKod(x.holat), reason: x.sabab ?? null, receivers: null })) });
      }
      default: return rpcXato(govdaId, PAYME_UMUMIY.METOD);
    }
  } catch { return rpcXato(govdaId, PAYME_UMUMIY.TIZIM); }
}

/* ───────────────────────── Click ───────────────────────── */
const CLICK_XATO: Record<string, [number, string]> = {
  IMZO: [-1, 'SIGN CHECK FAILED!'], SUMMA_NOTOGRI: [-2, 'Incorrect parameter amount'], AMAL: [-3, 'Action not found'], TOLANGAN: [-4, 'Already paid'],
  ORDER_YOQ: [-5, 'User does not exist'], TR_YOQ: [-6, 'Transaction does not exist'], TIZIM: [-7, 'Failed to update user'],
  SOROV_NOTOGRI: [-8, 'Error in request from click'], BEKOR: [-9, 'Transaction cancelled'],
};

/** "50000" | "50000.5" | "50000.50" -> 5000050 tiyin (butun); boshqa shakl — null. Float ISHLATILMAYDI. */
export function somMatniTiyin(s: unknown): number | null {
  if (typeof s !== 'string') return null;
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(s.trim());
  if (!m) return null;
  const n = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
export const tiyinSomMatni = (t: number) => `${Math.floor(t / 100)}.${String(t % 100).padStart(2, '0')}`;

const clickJavob = (x: Record<string, unknown>) => Response.json(x, { headers: { 'Cache-Control': 'no-store' } });
async function clickTana(req: Request): Promise<Record<string, string>> {
  const ct = req.headers.get('content-type') ?? '';
  const out: Record<string, string> = {};
  if (ct.includes('application/json')) { const j = await req.json() as Record<string, unknown>; for (const [k, v] of Object.entries(j ?? {})) out[k] = String(v ?? ''); return out; }
  new URLSearchParams(await req.text()).forEach((v, k) => { out[k] = v; });
  return out;
}

export async function clickIshla(req: Request, env: TolovEnv, bosqich: 'prepare' | 'complete', rpc: TolovRpc = supabaseRpc(env)): Promise<Response> {
  if (!clickYoqilgan(env)) return OCHIRILGAN();
  if (req.method !== 'POST') return Response.json({ error: -3, error_note: 'Action not found' }, { status: 405 });
  let b: Record<string, string>;
  try { b = await clickTana(req); } catch { return clickJavob({ error: -8, error_note: CLICK_XATO.SOROV_NOTOGRI[1] }); }
  const asos = { click_trans_id: b.click_trans_id ?? null, merchant_trans_id: b.merchant_trans_id ?? null };
  const xato = (k: string, qosh: Record<string, unknown> = {}) => clickJavob({ ...asos, ...qosh, error: CLICK_XATO[k][0], error_note: CLICK_XATO[k][1] });
  const amal = bosqich === 'prepare' ? '0' : '1';
  // 1) imzo (har doim birinchi): md5(click_trans_id + service_id + SECRET + merchant_trans_id + [merchant_prepare_id] + amount + action + sign_time)
  const imzoMatn = bosqich === 'prepare'
    ? `${b.click_trans_id ?? ''}${b.service_id ?? ''}${env.CLICK_SECRET_KEY}${b.merchant_trans_id ?? ''}${b.amount ?? ''}${b.action ?? ''}${b.sign_time ?? ''}`
    : `${b.click_trans_id ?? ''}${b.service_id ?? ''}${env.CLICK_SECRET_KEY}${b.merchant_trans_id ?? ''}${b.merchant_prepare_id ?? ''}${b.amount ?? ''}${b.action ?? ''}${b.sign_time ?? ''}`;
  if (!b.sign_string || !teng(md5Hex(imzoMatn), String(b.sign_string).toLowerCase())) return xato('IMZO');
  // 2) so'rov shakli
  if (b.service_id !== String(env.CLICK_SERVICE_ID).trim()) return xato('SOROV_NOTOGRI');
  if (b.action !== amal) return xato('AMAL');
  if (!b.click_trans_id || !/^\d{1,15}$/.test(b.merchant_trans_id ?? '')) return xato('SOROV_NOTOGRI');
  const tiyin = somMatniTiyin(b.amount);
  if (tiyin == null) return xato('SUMMA_NOTOGRI');
  const oid = Number(b.merchant_trans_id);
  try {
    if (bosqich === 'prepare') {
      const r = await rpc('t2_token_click_tayyorla_v1', { p_click_trans_id: b.click_trans_id, p_paydoc: b.click_paydoc_id ?? '', p_order: oid, p_tiyin: tiyin });
      return r.ok === true ? clickJavob({ ...asos, merchant_prepare_id: Number(r.tr), error: 0, error_note: 'Success' }) : xato(String(r.code), {});
    }
    if (!/^\d{1,15}$/.test(b.merchant_prepare_id ?? '')) return xato('SOROV_NOTOGRI');
    const klikXato = Number.isSafeInteger(Number(b.error)) ? Number(b.error) : 0;
    const r = await rpc('t2_token_click_yakunla_v1', { p_click_trans_id: b.click_trans_id, p_prepare_id: Number(b.merchant_prepare_id), p_order: oid, p_tiyin: tiyin, p_click_xato: klikXato });
    return r.ok === true ? clickJavob({ ...asos, merchant_confirm_id: Number(r.tr), error: 0, error_note: 'Success' }) : xato(String(r.code));
  } catch { return xato('TIZIM'); }
}

/* ───────────────────────── Checkout URL ───────────────────────── */
export function paymeCheckoutUrl(env: TolovEnv, p: { sorovId: number; tiyin: number; qaytishUrl: string; til: 'uz' | 'ru' | 'en' }): string {
  const param = `m=${String(env.PAYME_MERCHANT_ID).trim()};ac.order_id=${p.sorovId};a=${p.tiyin};l=${p.til};c=${p.qaytishUrl}`;
  const b64 = btoa(param);
  return (tolovSinov(env) ? 'https://test.paycom.uz/' : 'https://checkout.paycom.uz/') + b64;
}
export function clickCheckoutUrl(env: TolovEnv, p: { sorovId: number; tiyin: number; qaytishUrl: string }): string {
  const q = new URLSearchParams({ service_id: String(env.CLICK_SERVICE_ID).trim(), merchant_id: String(env.CLICK_MERCHANT_ID).trim(), amount: tiyinSomMatni(p.tiyin), transaction_param: String(p.sorovId), return_url: p.qaytishUrl });
  return 'https://my.click.uz/services/pay?' + q.toString();
}
