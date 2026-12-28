/**
 * telegram.ts — @qur_uz_bot + Telegram Mini App umumiy (sof) mantiqi (egasi 2026-10-28, PR 1 poydevor).
 *
 * XAVFSIZLIK QOIDALARI:
 *  • Bot tokeni FAQAT Cloudflare Pages secret `TELEGRAM_BOT_TOKEN` dan; hech qachon log/javob/xatoga yozilmaydi.
 *    Telegram API manzili (token ichida) hech qayerga chiqarilmaydi — xato bo'lsa faqat `ok:false` qaytadi.
 *  • Webhook: `X-Telegram-Bot-Api-Secret-Token` == `TELEGRAM_WEBHOOK_SECRET` (vaqt-barqaror solishtirish); sir yo'q → fail closed.
 *  • Mini App: initData HMAC (secret = HMAC_SHA256(key="WebAppData", msg=bot_token)) + auth_date yangiligi SERVERDA.
 *  • Telegram hisobi faqat bog'langan t2_foydalanuvchi sifatida ishlaydi — ruxsatlar mavjud qatlamdan (t2_men_v1 + middleware).
 *  • Xabar matni, username, telefon logga yozilmaydi va bazada saqlanmaydi.
 */
import { supabaseBaseUrl } from './supabase-url';
import { tgChuqurHavola } from '../../src/lib/tg-yol';
import matnlar from '../../src/i18n/lugat/qism/telegram-bot.json';
import kirishMatnlar from '../../src/i18n/lugat/qism/telegram-kirish.json';
import bot2Matnlar from '../../src/i18n/lugat/qism/telegram-bot-2.json';
import usernameMatnlar from '../../src/i18n/lugat/qism/telegram-username.json';
import jarvisMatnlar from '../../src/i18n/lugat/qism/telegram-jarvis.json';
import paketMatnlar from '../../src/i18n/lugat/qism/telegram-paket.json';
import kanalMatnlar from '../../src/i18n/lugat/qism/telegram-kanal.json';
import omborSiklMatnlar from '../../src/i18n/lugat/qism/ombor-ideal-sikl.json';
import omborSavolMatnlar from '../../src/i18n/lugat/qism/telegram-ombor-savol.json';
import toliqBotMatnlar from '../../src/i18n/lugat/qism/telegram-toliq-bot.json';
import toliqBot2Matnlar from '../../src/i18n/lugat/qism/telegram-toliq-bot-2.json';
import bildirishnomaMatnlar from '../../src/i18n/lugat/qism/bildirishnoma.json';
import relizMatnlar from '../../src/i18n/lugat/qism/telegram-reliz.json';
import sifatMatnlar from '../../src/i18n/lugat/qism/telegram-sifat.json';
import topshiriqMatnlar from '../../src/i18n/lugat/qism/telegram-topshiriq.json';
import soglikMatnlar from '../../src/i18n/lugat/qism/telegram-soglik.json';
import guruhKanalMatnlar from '../../src/i18n/lugat/qism/telegram-guruh-kanal.json';
import ishJoyiMatnlar from '../../src/i18n/lugat/qism/telegram-ish-joyi.json';
import asosiyMatnlar from '../../src/i18n/lugat/qism/telegram-asosiy.json';
import { KANONIK_ORIGIN, publicOrigin } from '../../src/lib/sayt-manzil';
import { BREND } from '../../src/lib/brend';
import { belgiHavola, belgiQatori } from '../../src/lib/brend-belgi';

export type TgEnv = {
  SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT?: string;
  TELEGRAM_BOT_TOKEN?: string; TELEGRAM_WEBHOOK_SECRET?: string; TELEGRAM_BOT_USERNAME?: string; TELEGRAM_SAYT_URL?: string;
  /** Domen: saytning kanonik manzili (lib/sayt-manzil.ts). TELEGRAM_SAYT_URL (eski nom) ustun, bo'lmasa PUBLIC_ORIGIN, bo'lmasa qurai.uz. */
  PUBLIC_ORIGIN?: string;
};
export type TgTil = 'uz' | 'ru' | 'en';

export const STANDART_BOT = 'qur_uz_bot';
export const STANDART_SAYT = KANONIK_ORIGIN;
/** Mini App initData yaroqlilik muddati (soniya). Mini App ochilgach bir soat ichida kirish kerak. */
export const INIT_DATA_MAX_YOSH = 3600;
/** Ulash kodi muddati (bazada ham 10 daqiqa). */
export const ULASH_KOD_DAQIQA = 10;

export const botNomi = (env: TgEnv) => (env.TELEGRAM_BOT_USERNAME || STANDART_BOT).replace(/^@/, '').trim();
export const saytUrl = (env: TgEnv) => (env.TELEGRAM_SAYT_URL || publicOrigin(env)).replace(/\/+$/, '');
export const miniAppUrl = (env: TgEnv) => saytUrl(env) + '/tg';
export const tokenBormi = (env: TgEnv) => /^\d+:[A-Za-z0-9_-]{20,}$/.test(String(env.TELEGRAM_BOT_TOKEN || '').trim());

/* ───────── i18n (lugat/qism/telegram-bot.json; kalit = o'zbek lotin matn) ───────── */
const LUG = { ...(bildirishnomaMatnlar as Record<string, { ru: string; en: string }>), ...(matnlar as Record<string, { ru: string; en: string }>), ...(kirishMatnlar as Record<string, { ru: string; en: string }>), ...(bot2Matnlar as Record<string, { ru: string; en: string }>), ...(usernameMatnlar as Record<string, { ru: string; en: string }>), ...(kanalMatnlar as Record<string, { ru: string; en: string }>), ...(omborSiklMatnlar as Record<string, { ru: string; en: string }>), ...(omborSavolMatnlar as Record<string, { ru: string; en: string }>), ...(toliqBotMatnlar as Record<string, { ru: string; en: string }>), ...(toliqBot2Matnlar as Record<string, { ru: string; en: string }>),...(relizMatnlar as Record<string, { ru: string; en: string }>), ...(sifatMatnlar as Record<string, { ru: string; en: string }>), ...(topshiriqMatnlar as Record<string, { ru: string; en: string }>), ...(soglikMatnlar as Record<string, { ru: string; en: string }>), ...(guruhKanalMatnlar as Record<string, { ru: string; en: string }>), ...(ishJoyiMatnlar as Record<string, { ru: string; en: string }>), ...(asosiyMatnlar as Record<string, { ru: string; en: string }>) };
export function tilAniqla(languageCode: unknown): TgTil {
  const s = String(languageCode || '').toLowerCase();
  return s.startsWith('ru') ? 'ru' : s.startsWith('en') ? 'en' : 'uz';
}
export function tgT(kalit: string, til: TgTil | null | undefined, p?: Record<string, string | number>): string {
  const s = til === 'ru' || til === 'en' ? (LUG[kalit]?.[til] ?? (jarvisMatnlar as typeof LUG)[kalit]?.[til] ?? (paketMatnlar as typeof LUG)[kalit]?.[til] ?? kalit) : kalit;
  return p ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in p ? String(p[k]) : m)) : s;
}

/* ───────── kripto yordamchilar ───────── */
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(data));
}
/** Vaqt-barqaror satr solishtirish. */
export function tengSatr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/* ───────── Webhook sirini tekshirish ───────── */
export function webhookSirTekshir(req: Request, sir: string | undefined): 'ok' | 'sozlanmagan' | 'rad' {
  const kutilgan = String(sir || '').trim();
  if (kutilgan.length < 16) return 'sozlanmagan';
  const kelgan = req.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
  return tengSatr(kelgan, kutilgan) ? 'ok' : 'rad';
}

/* ───────── Mini App initData ───────── */
export type TgFoydalanuvchi = { id: number; language_code?: string; first_name?: string };
export type InitNatija = { ok: true; user: TgFoydalanuvchi; authDate: number } | { ok: false; sabab: 'BOSH' | 'HASH_YOQ' | 'IMZO_NOTOGRI' | 'MUDDATI_OTGAN' | 'KELAJAK' | 'USER_YOQ' };

/** Telegram hujjati: data_check_string = hash dan boshqa barcha maydonlar, kalit bo'yicha saralangan, `k=v`, `\n` bilan.
 *  secret_key = HMAC_SHA256(key="WebAppData", msg=bot_token); hash = hex(HMAC_SHA256(key=secret_key, msg=data_check_string)). */
export async function initDataTekshir(initData: string, botToken: string, hozirSek = Math.floor(Date.now() / 1000), maxYosh = INIT_DATA_MAX_YOSH): Promise<InitNatija> {
  if (!initData || initData.length > 8192 || !botToken) return { ok: false, sabab: 'BOSH' };
  let p: URLSearchParams;
  try { p = new URLSearchParams(initData); } catch { return { ok: false, sabab: 'BOSH' }; }
  const hash = (p.get('hash') || '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hash)) return { ok: false, sabab: 'HASH_YOQ' };
  const juftlar: string[] = [];
  for (const [k, v] of p.entries()) if (k !== 'hash') juftlar.push(`${k}=${v}`);
  juftlar.sort();
  const sirKalit = await hmac(enc.encode('WebAppData'), botToken);
  const hisob = hex(await hmac(sirKalit, juftlar.join('\n')));
  if (!tengSatr(hisob, hash)) return { ok: false, sabab: 'IMZO_NOTOGRI' };
  const authDate = Number(p.get('auth_date'));
  if (!Number.isSafeInteger(authDate) || authDate <= 0) return { ok: false, sabab: 'MUDDATI_OTGAN' };
  if (authDate > hozirSek + 60) return { ok: false, sabab: 'KELAJAK' };
  if (hozirSek - authDate > maxYosh) return { ok: false, sabab: 'MUDDATI_OTGAN' };
  let user: TgFoydalanuvchi | null = null;
  try { user = JSON.parse(p.get('user') || 'null') as TgFoydalanuvchi | null; } catch { user = null; }
  if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) return { ok: false, sabab: 'USER_YOQ' };
  return { ok: true, user: { id: user.id, language_code: user.language_code, first_name: user.first_name }, authDate };
}

/** Testlar va lokal sinov uchun: initData ni imzolaydi (Telegram serverining o'zi shunday quradi). */
export async function initDataImzola(maydonlar: Record<string, string>, botToken: string): Promise<string> {
  const juftlar = Object.entries(maydonlar).map(([k, v]) => `${k}=${v}`).sort();
  const sirKalit = await hmac(enc.encode('WebAppData'), botToken);
  const hash = hex(await hmac(sirKalit, juftlar.join('\n')));
  const p = new URLSearchParams(maydonlar); p.set('hash', hash);
  return p.toString();
}

/* ───────── Ulash kodi (bir martalik; bazada faqat SHA-256 xesh) ───────── */
export function ulashKodYarat(): string {
  const b = new Uint8Array(24); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); // 32 belgi, t.me start ga mos
}
export const ulashKodYaroqli = (kod: string) => /^[A-Za-z0-9_-]{16,64}$/.test(kod);
export async function ulashKodXesh(kod: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode('tg-ulash:' + kod)));
}
export const deepLink = (env: TgEnv, kod: string) => `https://t.me/${botNomi(env)}?start=${encodeURIComponent(kod)}`;

/* ───────── Supabase RPC (service_role, faqat server) ───────── */
export async function tgRpc<T = Record<string, unknown>>(env: TgEnv, nom: string, yuk: Record<string, unknown>): Promise<T | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return null;
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(yuk),
    });
    if (!r.ok) return null;
    return await r.json().catch(() => null) as T | null;
  } catch { return null; }
}

/* ───────── Telegram Bot API ───────── */
/** Token hech qachon qaytarilmaydi/loglanmaydi. Xato bo'lsa — faqat `{ ok:false, description? }` (Telegram matni, tokensiz). */
export async function tgApi<T = unknown>(env: TgEnv, metod: string, yuk: Record<string, unknown>): Promise<{ ok: boolean; result?: T; description?: string }> {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!tokenBormi(env) || !/^[A-Za-z]+$/.test(metod)) return { ok: false, description: 'TOKEN_YOQ' };
  try {
    for (let urinish = 0; ; urinish++) {
      const r = await fetch(`https://api.telegram.org/bot${token}/${metod}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
      });
      const j = await r.json().catch(() => null) as { ok?: boolean; result?: T; description?: string; error_code?: number; parameters?: { retry_after?: number } } | null;
      // 429 (Telegram chegarasi): qisqa kutish (≤ TG_KUTISH_MAX s) bilan BIR marta qayta urinish; uzoq kutish — darhol xato (fon ishi to'xtamasin).
      const kut = qaytaKutish(r.status, j);
      if (kut !== null && urinish === 0) { await new Promise((ok) => setTimeout(ok, kut * 1000)); continue; }
      const desc = typeof j?.description === 'string' ? j.description.split(token).join('***').slice(0, 200) : undefined;
      return { ok: !!j?.ok, result: j?.result, description: desc };
    }
  } catch { return { ok: false, description: 'TARMOQ' }; }
}

/** 429 javobidagi `retry_after` (soniya), agar qisqa bo'lsa; aks holda null (qayta urinilmaydi). */
export const TG_KUTISH_MAX = 3;
export function qaytaKutish(status: number, j: { error_code?: number; parameters?: { retry_after?: number } } | null): number | null {
  if (status !== 429 && j?.error_code !== 429) return null;
  const s = Number(j?.parameters?.retry_after);
  return Number.isFinite(s) && s >= 0 && s <= TG_KUTISH_MAX ? Math.max(s, 0.2) : null;
}

/** Xom tana (multipart/form-data, oqim) bilan Bot API chaqiruvi — fayl yuborish uchun (reliz). Token hech qachon qaytmaydi. */
export async function tgApiHam<T = unknown>(env: TgEnv, metod: string, tana: BodyInit, sarlavhalar: Record<string, string>): Promise<{ ok: boolean; result?: T; description?: string }> {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!tokenBormi(env) || !/^[A-Za-z]+$/.test(metod)) return { ok: false, description: 'TOKEN_YOQ' };
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${metod}`, { method: 'POST', headers: sarlavhalar, body: tana });
    const j = await r.json().catch(() => null) as { ok?: boolean; result?: T; description?: string } | null;
    const desc = typeof j?.description === 'string' ? j.description.split(token).join('***').slice(0, 200) : undefined;
    return { ok: !!j?.ok, result: j?.result, description: desc };
  } catch { return { ok: false, description: 'TARMOQ' }; }
}

export function miniAppTugma(env: TgEnv, til: TgTil | null) {
  return { inline_keyboard: [[{ text: tgT('Tizimni ochish', til), web_app: { url: miniAppUrl(env) } }]] };
}

/** Mini App ni aniq ichki sahifada ochuvchi tugma (`/tg?to=/admin/...`); yo'l yaroqsiz bo'lsa — oddiy kirish. */
export function miniAppYoliTugma(env: TgEnv, til: TgTil | null, yol: string | null | undefined, kalit = 'Tizimni ochish') {
  return { text: tgT(kalit, til), web_app: { url: tgChuqurHavola(miniAppUrl(env), yol) } };
}

/** Telegram faylini yuklab oladi (rasm). Fayl URL i token ichida — hech qayerga yozilmaydi/qaytarilmaydi. Katta/yo'q — null. */
export async function tgFaylOl(env: TgEnv, fileId: string, maxBayt: number): Promise<{ bayt: ArrayBuffer; mime: string } | null> {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!tokenBormi(env) || !/^[A-Za-z0-9_-]{10,200}$/.test(fileId)) return null;
  const g = await tgApi<{ file_path?: string; file_size?: number }>(env, 'getFile', { file_id: fileId });
  const yol = g.result?.file_path;
  if (!g.ok || !yol || !/^[A-Za-z0-9_\-./]{3,200}$/.test(yol) || yol.includes('..')) return null;
  if (Number.isFinite(g.result?.file_size) && (g.result?.file_size as number) > maxBayt) return null;
  try {
    const r = await fetch(`https://api.telegram.org/file/bot${token}/${yol}`);
    if (!r.ok) return null;
    const bayt = await r.arrayBuffer();
    if (bayt.byteLength === 0 || bayt.byteLength > maxBayt) return null;
    const mime = /\.png$/i.test(yol) ? 'image/png' : /\.webp$/i.test(yol) ? 'image/webp' : 'image/jpeg';
    return { bayt, mime };
  } catch { return null; }
}

/* QURAI belgisi (docs/CHIQUVCHI_BELGI.md): bot shaxsiy xabarlari ostida. Kanal postlariga QO'SHILMAYDI (o'z kanalimiz). */
export const botBelgisi = (): string => belgiQatori(BREND);
export function belgiliXabar(matn: string): string {
  const belgi = botBelgisi();
  if (matn.includes(belgi)) return matn;
  // Tasdiq markerlari (#JF:, #OB:, ...) xabar OXIRIDA qolishi shart — belgi ulardan oldin turadi.
  const i = matn.search(/\n#(?:JF|OB|SB|TX|KP|TT):/);
  return i < 0 ? `${matn}\n\n${belgi}` : `${matn.slice(0, i)}\n\n${belgi}${matn.slice(i)}`;
}
/** Matni aynan saqlanishi kerak bo'lgan xabarlar (bildirishnoma) uchun belgi — oxirgi tugma qatori. */
export function belgiliTugmalar(markup?: unknown): { inline_keyboard: unknown[] } {
  const qatorlar = (markup as { inline_keyboard?: unknown[] } | null | undefined)?.inline_keyboard ?? [];
  return { inline_keyboard: [...qatorlar, [{ text: botBelgisi(), url: belgiHavola('ulashish') }]] };
}

export async function xabarYubor(env: TgEnv, chatId: number, matn: string, qoshimcha: Record<string, unknown> = {}, belgisiz = false): Promise<boolean> {
  // parse_mode yo'q — oddiy matn (foydalanuvchi kiritgan sarlavhalar HTML/Markdown in'ektsiyasi bo'lmasin).
  // QURAI belgisi: shaxsiy chat (musbat id) xabarlarining HAMMASIDA; guruh/kanal matni o'zgarmaydi.
  const toliq = chatId > 0 && !belgisiz ? belgiliXabar(matn.slice(0, 3900)) : matn;
  const r = await tgApi(env, 'sendMessage', { chat_id: chatId, text: toliq.slice(0, 4000), disable_web_page_preview: true, ...qoshimcha });
  return r.ok;
}

/* ───────── Bildirishnoma kanali ───────── */
export type BildirishnomaTur = 'topshiriq' | 'f2' | 'signal';
/**
 * Bog'langan va shu turga rozi bo'lgan foydalanuvchiga Telegram xabari. Ulanmagan/rozi emas/token yo'q — jim `false`.
 * `matn` — kalit (o'zbek lotin) + o'rinbosarlar; qabul qiluvchining tilida yuboriladi. Hech narsa loglanmaydi.
 */
export async function telegramYubor(env: TgEnv, foydalanuvchiId: number, kalit: string, p?: Record<string, string | number>, tur: BildirishnomaTur = 'topshiriq'): Promise<boolean> {
  if (!tokenBormi(env) || !Number.isSafeInteger(foydalanuvchiId) || foydalanuvchiId <= 0) return false;
  const m = await tgRpc<{ ok?: boolean; yuborish?: boolean; chat_id?: number; til?: TgTil | null }>(env, 't2_telegram_manzil_v1', { p_foydalanuvchi_id: foydalanuvchiId, p_tur: tur });
  if (!m?.ok || !m.yuborish || !Number.isSafeInteger(m.chat_id)) return false;
  return xabarYubor(env, m.chat_id as number, tgT(kalit, m.til ?? 'uz', p), { reply_markup: belgiliTugmalar(miniAppTugma(env, m.til ?? 'uz')) },
    true); // belgisiz: telegram.test.ts matnni aynan qotirgan (PR tavsifida yozilgan)
}

/** Pages `ctx.waitUntil` bo'lmasa (test) — promise jim kutiladi; xato hech qachon asosiy javobni buzmaydi. */
export function fonda(ctx: { waitUntil?: (p: Promise<unknown>) => void }, p: Promise<unknown>): void {
  const xavfsiz = p.catch(() => undefined);
  try { if (typeof ctx.waitUntil === 'function') { ctx.waitUntil(xavfsiz); return; } } catch { /* test muhiti */ }
  void xavfsiz;
}
