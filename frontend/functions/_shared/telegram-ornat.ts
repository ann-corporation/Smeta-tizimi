/**
 * telegram-ornat.ts — botni Telegram tomonida sozlash (webhook, menyu tugmasi, buyruqlar) va uni AVTOMATIK tuzatish.
 *
 * Avval bu faqat superadmin panelidagi «O'rnatish» tugmasi bilan bo'lardi. Endi soatlik monitor ({ bot:true }) har safar
 * holatni o'qiydi va FAQAT farq bo'lsa tegishli qismini qayta o'rnatadi (idempotent):
 *  • webhook: URL kutilgan manzil emas, kerakli update turlari yo'q, yoki Telegram oxirgi 3 soatda 401/403 (sir mos emas) olgan;
 *  • menyu tugmasi: Mini App manzili boshqa;
 *  • buyruqlar: standart (o'zbek) ro'yxat boshqa — uchala til birga yoziladi.
 * Sir (TELEGRAM_WEBHOOK_SECRET) yaroqsiz bo'lsa hech narsa o'zgartirilmaydi. Token/sir javobga chiqmaydi.
 */
import { type TgEnv, miniAppUrl, saytUrl, tgApi, tokenBormi } from './telegram';

export type Buyruq = { command: string; description: string };
export type BuyruqTil = Record<'uz' | 'ru' | 'en', Buyruq[]>;
export type OrnatQism = 'joyida' | 'ornatildi' | 'xato';
export type OrnatNatija = { ok: boolean; webhook: OrnatQism; menyu: OrnatQism; buyruqlar: OrnatQism; code?: string; webhook_xato?: string | null; menyu_xato?: string | null };

type WebhookHolat = { url?: string; allowed_updates?: string[]; last_error_date?: number; last_error_message?: string };
type MenyuHolat = { type?: string; web_app?: { url?: string } };

export const webhookUrl = (env: TgEnv) => saytUrl(env) + '/api/telegram/webhook';
const sirOl = (env: TgEnv) => String(env.TELEGRAM_WEBHOOK_SECRET || '').trim();
export const sirYaroqli = (env: TgEnv) => /^[A-Za-z0-9_-]{16,256}$/.test(sirOl(env));

/** Sof: webhookni qayta o'rnatish kerakmi. */
export function webhookYangilansinmi(w: WebhookHolat | null, kutilgan: string, updatelar: readonly string[], hozirSek = Math.floor(Date.now() / 1000)): boolean {
  if (!w) return false;   // holatni o'qib bo'lmadi — ko'r-ko'rona o'zgartirmaymiz
  if ((w.url ?? '').replace(/\/+$/, '') !== kutilgan.replace(/\/+$/, '')) return true;
  const bor = new Set(w.allowed_updates ?? ['message', 'callback_query']);   // bo'sh ro'yxat = Telegram standarti (my_chat_member yo'q)
  if (updatelar.some((u) => !bor.has(u))) return true;
  const yangiXato = !!w.last_error_date && hozirSek - w.last_error_date < 3 * 3600;
  return yangiXato && /\b(401|403)\b/.test(w.last_error_message ?? '');
}

/** Sof: buyruqlar ro'yxati bir xilmi (tartib va matn bilan). */
export const buyruqlarTengmi = (a: Buyruq[] | undefined, b: Buyruq[]) =>
  Array.isArray(a) && a.length === b.length && a.every((x, i) => x.command === b[i].command && x.description === b[i].description);

async function webhookOrnat(env: TgEnv, updatelar: readonly string[]) {
  return tgApi(env, 'setWebhook', { url: webhookUrl(env), secret_token: sirOl(env), allowed_updates: updatelar, max_connections: 20 });
}
async function menyuOrnat(env: TgEnv) {
  return tgApi(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Smeta', web_app: { url: miniAppUrl(env) } } });
}
async function buyruqlarOrnat(env: TgEnv, b: BuyruqTil) {
  const r = await Promise.all([
    tgApi(env, 'setMyCommands', { commands: b.uz }),
    tgApi(env, 'setMyCommands', { commands: b.ru, language_code: 'ru' }),
    tgApi(env, 'setMyCommands', { commands: b.en, language_code: 'en' }),
  ]);
  return r.every((x) => x.ok);
}

/** Hammasini so'zsiz qayta o'rnatish (panel tugmasi — qo'lda zaxira yo'li). */
export async function botOrnat(env: TgEnv, updatelar: readonly string[], b: BuyruqTil): Promise<OrnatNatija> {
  if (!tokenBormi(env)) return { ok: false, code: 'TOKEN_YOQ', webhook: 'xato', menyu: 'xato', buyruqlar: 'xato' };
  if (!sirYaroqli(env)) return { ok: false, code: 'WEBHOOK_SIR_YOQ', webhook: 'xato', menyu: 'xato', buyruqlar: 'xato' };
  const [w, mb, cmd] = await Promise.all([webhookOrnat(env, updatelar), menyuOrnat(env), buyruqlarOrnat(env, b)]);
  return { ok: w.ok && mb.ok, code: w.ok && mb.ok ? undefined : 'TELEGRAM_RAD', webhook: w.ok ? 'ornatildi' : 'xato', menyu: mb.ok ? 'ornatildi' : 'xato',
    buyruqlar: cmd ? 'ornatildi' : 'xato', webhook_xato: w.ok ? null : (w.description ?? null), menyu_xato: mb.ok ? null : (mb.description ?? null) };
}

/** Avtomatik: holatni o'qiydi va faqat farq bo'lgan qismini o'rnatadi. Hammasi joyida bo'lsa Telegram'ga hech narsa yozilmaydi. */
export async function botAvtoSozla(env: TgEnv, updatelar: readonly string[], b: BuyruqTil): Promise<OrnatNatija> {
  if (!tokenBormi(env)) return { ok: false, code: 'TOKEN_YOQ', webhook: 'xato', menyu: 'xato', buyruqlar: 'xato' };
  if (!sirYaroqli(env)) return { ok: false, code: 'WEBHOOK_SIR_YOQ', webhook: 'xato', menyu: 'xato', buyruqlar: 'xato' };
  const [info, menyu, cmd] = await Promise.all([
    tgApi<WebhookHolat>(env, 'getWebhookInfo', {}),
    tgApi<MenyuHolat>(env, 'getChatMenuButton', {}),
    tgApi<Buyruq[]>(env, 'getMyCommands', {}),
  ]);
  const n: OrnatNatija = { ok: true, webhook: 'joyida', menyu: 'joyida', buyruqlar: 'joyida' };
  if (info.ok && webhookYangilansinmi(info.result ?? {}, webhookUrl(env), updatelar)) {
    const w = await webhookOrnat(env, updatelar);
    n.webhook = w.ok ? 'ornatildi' : 'xato'; if (!w.ok) n.webhook_xato = w.description ?? null;
  } else if (!info.ok) n.webhook = 'xato';
  if (menyu.ok && !(menyu.result?.type === 'web_app' && menyu.result.web_app?.url === miniAppUrl(env))) {
    const m = await menyuOrnat(env);
    n.menyu = m.ok ? 'ornatildi' : 'xato'; if (!m.ok) n.menyu_xato = m.description ?? null;
  } else if (!menyu.ok) n.menyu = 'xato';
  if (cmd.ok && !buyruqlarTengmi(cmd.result, b.uz)) n.buyruqlar = await buyruqlarOrnat(env, b) ? 'ornatildi' : 'xato';
  else if (!cmd.ok) n.buyruqlar = 'xato';
  n.ok = n.webhook !== 'xato' && n.menyu !== 'xato';
  if (!n.ok) n.code = 'TELEGRAM_RAD';
  return n;
}
