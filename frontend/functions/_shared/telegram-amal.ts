/**
 * telegram-amal.ts — bot amalini MAVJUD shlyuz + middleware orqali bajarish (Telegram V2, 1-bosqich).
 *
 * Qoida: Telegram hisobi faqat bog'langan t2_foydalanuvchi sifatida ishlaydi. Bot hech qachon o'z ruxsat tekshiruvini
 * yozmaydi va jadvalga to'g'ridan-to'g'ri tegmaydi: `botChaqiruv` ichki so'rov quradi (foydalanuvchi uchun qisqa muddatli
 * ichki sessiya — brauzerga HECH QACHON chiqmaydi) va uni AYNAN veb-so'rov o'tadigan yo'ldan o'tkazadi:
 *   middleware (roleAuthority → t2_men_v1, permissionsByCompany, modul holati, tenant) → shlyuz funksiyasi (RPC birinchi
 *   qatorida a'zolik/rol).  Natija: botda ham veb bilan bir xil ruxsat, bir xil hisob-kitob (aiHisobli, hujjat-sarf, …).
 * Ichki sessiya roli (`prorab`) HUQUQ BERMAYDI — middleware har safar DB vakolatini qayta o'qiydi (roleAuthority).
 * DOIRA: ichki sessiya `doira: 'azolik'` — bot HAR DOIM faqat faol a'zolik kompaniyalarida ishlaydi, platforma superadmini ham (butun
 * platforma faqat saytdagi pultda). Yangi buyruq buni o'zi meros oladi; so'rovdagi `kompaniya_id` ham shu yerda tekshiriladi.
 * Token/cookie/matn loglanmaydi.
 */
import { imzola } from './auth';
import { botVakolati } from './telegram-kompaniya';
import { type TgEnv, saytUrl } from './telegram';

export type BotChaqiruv = {
  /** `/api/<api>` oxirgi yo'l bo'lagi (middleware shu nom bilan ruxsatni aniqlaydi). */
  api: string;
  method?: 'GET' | 'POST';
  query?: Record<string, string | number>;
  json?: unknown;
  form?: FormData;
};
export type BotNatija<T = Record<string, unknown>> = { status: number; body: T | null };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (ctx: any) => Promise<Response> | Response;
type Mw = TgEnv & { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT?: string };

/** So'rovda aniq kompaniya berilgan bo'lsa (tugma/token/marker dan kelishi mumkin) — faol a'zolik SHART. 0 — ruxsat; aks holda HTTP kod. */
async function begonaKompaniya(env: Mw, uid: number, c: BotChaqiruv): Promise<number> {
  const j = c.json && typeof c.json === 'object' && !Array.isArray(c.json) ? c.json as Record<string, unknown> : {};
  const berilgan = [c.query?.kompaniya_id, j.kompaniya_id, c.form?.get('kompaniya_id')].filter((v) => v != null && v !== '');
  if (!berilgan.length) return 0;
  const v = await botVakolati(env, uid);
  if (!v) return 503;
  return berilgan.every((k) => v.kompaniyalar?.some((a) => a.kompaniya_id === Number(k))) ? 0 : 403;
}

/** Ichki so'rovni middleware → handler zanjirida bajaradi (umumiy qism). `number` — so'rov bajarilmadi (503; a'zo bo'lmagan kompaniya — 403). */
async function chaqir(env: Mw, uid: number, c: BotChaqiruv, middleware: Handler, handler: Handler): Promise<Response | number> {
  if (!Number.isSafeInteger(uid) || uid <= 0 || String(env.SESSIYA_KALIT || '').trim().length < 16) return 503;
  let sess: string;
  try { sess = await imzola({ rol: 'prorab', email: 'telegram-bot', foydalanuvchi_id: uid, kompaniyalar: [], doira: 'azolik' }, String(env.SESSIYA_KALIT)); }
  catch { return 503; }
  const rad = await begonaKompaniya(env, uid, c);
  if (rad) return rad;
  const url = new URL(saytUrl(env) + '/api/' + c.api);
  for (const [k, v] of Object.entries(c.query ?? {})) url.searchParams.set(k, String(v));
  const method = c.method ?? (c.json !== undefined || c.form ? 'POST' : 'GET');
  const headers: Record<string, string> = { Cookie: 'sess=' + sess };
  let body: BodyInit | undefined;
  if (c.form) body = c.form;
  else if (c.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(c.json); }
  const request = new Request(url.toString(), { method, headers, body });
  const data: Record<string, unknown> = {};
  const ctx = {
    request, env, data, params: {}, functionPath: '/api/' + c.api,
    waitUntil: () => undefined, passThroughOnException: () => undefined,
    next: async () => handler(ctx),
  };
  try { return await middleware(ctx); } catch { return 502; }
}

/** Ichki so'rovni middleware → handler zanjirida bajaradi. `uid` — FAQAT bog'lanishdan (t2_telegram_aniqla_v1) olingan id. */
export async function botChaqiruv<T = Record<string, unknown>>(
  env: Mw, uid: number, c: BotChaqiruv, middleware: Handler, handler: Handler,
): Promise<BotNatija<T>> {
  const r = await chaqir(env, uid, c, middleware, handler);
  if (typeof r === 'number') return { status: r, body: null };
  const j = await r.json().catch(() => null) as T | null;
  return { status: r.status, body: j };
}

/** Fayl qaytaradigan shlyuz (hujjat-yarat): 200 + JSON bo'lmagan javob — baytlar; aks holda JSON tana (xato). Hech narsa loglanmaydi. */
export async function botChaqiruvFayl(
  env: Mw, uid: number, c: BotChaqiruv, middleware: Handler, handler: Handler,
): Promise<{ status: number; bayt: Uint8Array | null; sarlavhalar: Headers | null; body: Record<string, unknown> | null }> {
  const r = await chaqir(env, uid, c, middleware, handler);
  if (typeof r === 'number') return { status: r, bayt: null, sarlavhalar: null, body: null };
  if (/json/i.test(r.headers.get('Content-Type') || '')) return { status: r.status, bayt: null, sarlavhalar: r.headers, body: await r.json().catch(() => null) as Record<string, unknown> | null };
  return { status: r.status, bayt: r.status === 200 ? new Uint8Array(await r.arrayBuffer()) : null, sarlavhalar: r.headers, body: null };
}