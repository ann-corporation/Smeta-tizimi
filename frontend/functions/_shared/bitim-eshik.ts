/**
 * bitim-eshik.ts — ikkinchi tomon eshigi (F7): taklif tokeni, sessiya siri, xeshlar, havolalar, Telegram chuqur havola (`/start bk_<token>`).
 * Bazada FAQAT sha256 xesh saqlanadi; xom token/sessiya siri faqat shu yerda va foydalanuvchi qurilmasida (docs E10_BITIM_ESHIK.md).
 * Pul/token yechilmaydi: mehmon amallari bepul (egasi 08.12 pul modeli).
 */
import { botNomi, saytUrl, tgRpc, type TgEnv } from './telegram';

/** Taklif tokeni kaliti: alohida BITIM_TOKEN_KALIT; yo'q bo'lsa SESSIYA_KALIT ga qaytadi (ogohlantirish bilan) - sessiya kaliti sizib chiqsa tokenlar ham soxtalashmasin. */
export function tokenKalit(env: { BITIM_TOKEN_KALIT?: string; SESSIYA_KALIT?: string }): string {
  if (env.BITIM_TOKEN_KALIT) return env.BITIM_TOKEN_KALIT;
  console.warn('BITIM_TOKEN_KALIT sozlanmagan: SESSIYA_KALIT ishlatilmoqda');
  return String(env.SESSIYA_KALIT || '');
}

export const TOKEN_RE = /^[A-Za-z0-9_-]{24,64}$/;
export const TG_PREFIKS = 'bk_';
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function sha256Hex(matn: string): Promise<string> { return hex(await crypto.subtle.digest('SHA-256', enc.encode(matn))); }
export const tokenXesh = (token: string) => sha256Hex('bitim-taklif:' + token);
export const sessiyaXesh = (sir: string) => sha256Hex('bitim-sessiya:' + sir);

/** Taklif tokeni operation_id dan HMAC bilan hosil bo'ladi: takror chaqiruv (retry) o'sha havolani beradi, token bazada saqlanmaydi. */
export async function taklifTokeni(kalit: string, operationId: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(kalit), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode('bitim-taklif|' + operationId)));
  return b64url(mac.slice(0, 24)); // 32 belgi
}
export function sessiyaSiri(): string { const b = new Uint8Array(24); crypto.getRandomValues(b); return b64url(b); }

export const eshikUrl = (origin: string, token: string) => `${origin.replace(/\/+$/, '')}/bitim-eshik/${token}`;
export const telegramHavola = (env: TgEnv, token: string) => `https://t.me/${botNomi(env)}?start=${TG_PREFIKS}${token}`;
/** Bot `/start bk_<token>` argumentidan token (yaroqsiz bo'lsa null). */
export function telegramTokenOl(arg: string): string | null {
  if (!arg.startsWith(TG_PREFIKS)) return null;
  const t = arg.slice(TG_PREFIKS.length);
  return TOKEN_RE.test(t) ? t : null;
}

const MATN = {
  tayyor: { uz: 'Bitim suhbatiga havola tayyor. Hisob ochish shart emas — pastdagi havoladan kiring:', ru: 'Ссылка на беседу по сделке готова. Аккаунт создавать не нужно — войдите по ссылке ниже:', en: 'Your deal conversation link is ready. No account needed — open the link below:' },
  yoq: { uz: 'Taklif topilmadi yoki muddati tugagan. Yuboruvchidan yangi havola so‘rang.', ru: 'Приглашение не найдено или срок истёк. Попросите у отправителя новую ссылку.', en: 'Invitation not found or expired. Ask the sender for a new link.' },
} as const;
/** Bot xabari (tgT lug'ati bilan bog'lanmagan: bitim eshigi o'z matnlarini shu yerda tutadi). */
export const bitimXabar = (kalit: keyof typeof MATN, til: 'uz' | 'ru' | 'en') => MATN[kalit][til];

/**
 * Telegram yo'li: bot `/start bk_<token>` oladi -> mehmon (telegram_user_id bilan) + yangi sessiya; javobda sessiyali havola (sir faqat #fragment da —
 * serverga/referer ga ketmaydi). Qaytadi: bot xabari matni (o'zbek lotin; chaqiruvchi tgT bilan tarjima qiladi) yoki xato kodi.
 */
export async function telegramKirish(env: TgEnv, tgId: number, chatId: number, ism: string, token: string): Promise<{ ok: true; url: string } | { ok: false; code: string }> {
  const sir = sessiyaSiri();
  const r = await tgRpc<{ ok?: boolean; code?: string }>(env, 't2_bitim_eshik_kir_v1', {
    p_token_xesh: await tokenXesh(token), p_sessiya_xesh: await sessiyaXesh(sir), p_ism: ism.slice(0, 80) || null,
    p_telegram_user_id: tgId, p_telegram_chat_id: chatId, p_ip_belgi: null,
  });
  if (!r?.ok) return { ok: false, code: r?.code || 'XATO' };
  return { ok: true, url: `${eshikUrl(saytUrl(env), token)}#s=${sir}` };
}
