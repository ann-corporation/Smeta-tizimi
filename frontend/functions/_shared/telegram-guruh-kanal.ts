/**
 * telegram-guruh-kanal.ts — QURAI guruhi (yangi a'zoga salom, oddiy spam himoyasi) va egasining kanal buyruqlari (/post, /post_ai).
 *
 * QOIDALAR:
 *  • Faqat SOZLANGAN guruh (TG_GURUH) da ishlaydi; boshqa guruhlarda bot salomlashmaydi va hech narsani o'chirmaydi.
 *  • Spam: begona havola (qurai.uz, sayt va o'z boti bundan mustasno) yoki kanaldan uzatilgan xabar — faqat ADMIN BO'LMAGAN a'zodan.
 *    Bot o'chira olmasa (huquq yo'q) — jim qoladi. Ogohlantirish bir a'zoga soatiga bir marta.
 *  • /post va /post_ai — FAQAT superadmin. Ikkalasi ham faqat QORALAMA yaratadi (mavjud postTaklif): kanal/Facebook/Instagram ga
 *    egasi «Chiqarish» tugmasini bosgandagina chiqadi. AI faqat egasi so'raganda, hisobli o'ram (aiHisobli: egasining
 *    birinchi faol kompaniyasi limiti, hamyon, sarf jurnali) orqali chaqiriladi — fon xarajati yo'q.
 */
import { AiByudjetXatosi, aiHisobli, type HisobEnv } from './ai-hisobli';
import { type TgEnv, type TgTil, botNomi, saytUrl, tgApi, tgRpc, tgT, xabarYubor } from './telegram';
import { type KanalEnv, MAX_POST, chatTanla, kanalMatnXatosi, postTaklif, superadminUid } from './telegram-kanal';
import { yangiOgohmi } from './telegram-soglik';

export type GuruhXabar = {
  message_id?: number; text?: string; caption?: string;
  entities?: { type?: string; url?: string; offset?: number; length?: number }[];
  caption_entities?: { type?: string; url?: string; offset?: number; length?: number }[];
  chat?: { id?: number; type?: string; username?: string };
  from?: { id?: number; is_bot?: boolean; first_name?: string };
  new_chat_members?: { id?: number; is_bot?: boolean; first_name?: string }[];
  forward_origin?: { type?: string };
  forward_from_chat?: { type?: string };
};

/* ───────── sozlangan guruh ───────── */
/** Xabar sozlangan QURAI guruhidanmi (TG_GURUH: "-100…" yoki "@username"). */
export function sozlanganGuruhmi(env: { TG_GURUH?: string }, chat: GuruhXabar['chat']): boolean {
  const g = String(env.TG_GURUH ?? '').trim();
  if (!g || !chat || (chat.type !== 'group' && chat.type !== 'supergroup')) return false;
  if (g.startsWith('@')) return !!chat.username && chat.username.toLowerCase() === g.slice(1).toLowerCase();
  return String(chat.id) === g;
}

const tugmalar = (env: TgEnv, til: TgTil) => ({ inline_keyboard: [[
  { text: tgT('Botni ochish', til), url: `https://t.me/${botNomi(env)}` },
  { text: tgT('Saytni ochish', til), url: saytUrl(env) },
]] });

/** Yangi a'zolarga BITTA qisqa salom + qoidalar (botlar hisobga olinmaydi). */
export async function yangiAzoSalom(env: TgEnv, msg: GuruhXabar, til: TgTil = 'uz'): Promise<string> {
  const odamlar = (msg.new_chat_members ?? []).filter((m) => !m.is_bot);
  if (!odamlar.length || !Number.isSafeInteger(msg.chat?.id)) return 'guruh_salom_yoq';
  const ismlar = odamlar.map((m) => String(m.first_name || '').replace(/\s+/g, ' ').trim().slice(0, 40)).filter(Boolean).slice(0, 5).join(', ');
  const matn = [
    ismlar ? tgT('Xush kelibsiz, {ism}!', til, { ism: ismlar }) : tgT('Xush kelibsiz!', til),
    tgT('Bu QURAI foydalanuvchilari guruhi: smeta, PTO, F-2 va tizim bo‘yicha savollar.', til),
    tgT('Qoidalar: mavzuga oid yozing, reklama va begona havolalar o‘chiriladi.', til),
    tgT('Botga savol: guruhda /savol deb yozing yoki botni eslating.', til),
  ].join('\n');
  await xabarYubor(env, msg.chat!.id as number, matn, { reply_markup: tugmalar(env, til) });
  return 'guruh_salom';
}

/* ───────── spam ───────── */
const HAVOLA_RE = /(https?:\/\/[^\s]+|\bt\.me\/[^\s]+|\bwww\.[^\s]+|\b[a-z0-9-]+\.(?:com|ru|uz|net|org|io|me|xyz|info|top|link)\b[^\s]*)/gi;

function hostOl(h: string): string {
  const t = h.trim().replace(/[).,!?]+$/, '');
  try { return new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
}

/** Ruxsat etilgan havola: qurai.uz (va subdomenlari), saytning o'z hosti, o'z boti (t.me/<bot>). */
export function havolaRuxsatmi(env: TgEnv, havola: string): boolean {
  const host = hostOl(havola);
  if (!host) return true;
  const sayt = hostOl(saytUrl(env));
  if (host === 'qurai.uz' || host.endsWith('.qurai.uz') || (sayt && (host === sayt || host.endsWith('.' + sayt)))) return true;
  if (host === 't.me' || host === 'telegram.me') {
    const yol = havola.replace(/^https?:\/\//i, '').split('/')[1]?.split(/[?#]/)[0]?.toLowerCase() ?? '';
    return yol === botNomi(env).toLowerCase();
  }
  return false;
}

/** Xabar spam belgisiga egami: kanaldan uzatilgan yoki begona havola (matn, izoh yoki yashirin text_link). */
export function spammi(env: TgEnv, msg: GuruhXabar): boolean {
  if (msg.forward_origin?.type === 'channel' || msg.forward_from_chat?.type === 'channel') return true;
  const matn = `${msg.text ?? ''}\n${msg.caption ?? ''}`;
  const topilgan = [...(matn.match(HAVOLA_RE) ?? [])];
  for (const e of [...(msg.entities ?? []), ...(msg.caption_entities ?? [])]) if (e.type === 'text_link' && e.url) topilgan.push(e.url);
  return topilgan.some((h) => !havolaRuxsatmi(env, h));
}

/** Sozlangan guruhda admin bo'lmagan a'zoning spam xabarini o'chiradi; o'chirilsa — soatiga bir marta qisqa eslatma. */
export async function spamTozala(env: TgEnv, msg: GuruhXabar, til: TgTil = 'uz'): Promise<string | null> {
  const chatId = msg.chat?.id; const uid = msg.from?.id;
  if (!Number.isSafeInteger(chatId) || !Number.isSafeInteger(uid) || !msg.message_id || msg.from?.is_bot || !spammi(env, msg)) return null;
  const a = await tgApi<{ status?: string }>(env, 'getChatMember', { chat_id: chatId, user_id: uid });
  if (!a.ok || a.result?.status === 'creator' || a.result?.status === 'administrator') return 'spam_admin';
  const o = await tgApi(env, 'deleteMessage', { chat_id: chatId, message_id: msg.message_id });
  if (!o.ok) return 'spam_ochirilmadi';
  if (await yangiOgohmi(`spam:${chatId}:${uid}`, 3600)) {
    const ism = String(msg.from?.first_name || '').trim().slice(0, 40);
    await xabarYubor(env, chatId as number, tgT('{ism}, guruhda begona havola va reklama mumkin emas. Xabar o‘chirildi.', til, { ism: ism || '—' }));
  }
  return 'spam_ochirildi';
}

/* ───────── egasi: /post va /post_ai ───────── */
type Javob = { matn: string; amal: string };

const XATO: Record<string, string> = {
  CHAT_SOZLANMAGAN: 'Kanal sozlanmagan (TG_KANAL).', MATN_NOTOGRI: 'Post matni bo‘sh yoki juda uzun.',
  EGASI_TELEGRAM_ULANMAGAN: 'Telegramingiz hisobingizga ulanmagan.', SAQLANMADI: 'Qoralama saqlanmadi. Keyinroq urinib ko‘ring.',
  AUDIT_YOZILMADI: 'Qoralama saqlanmadi. Keyinroq urinib ko‘ring.', TELEGRAM_RAD: 'Telegram qoralamani qabul qilmadi.', EGASI_EMAS: 'Faqat egasi uchun',
};

async function taklifQil(env: KanalEnv, uid: number, til: TgTil, matn: string, amal: string): Promise<Javob> {
  const c = chatTanla(env, 'kanal');
  if (!c) return { matn: tgT(XATO.CHAT_SOZLANMAGAN, til), amal: amal + '_kanal_yoq' };
  const r = await postTaklif({ ...env, META_TOKEN: '' }, uid, c, { matn });   // bot orqali — faqat Telegram kanali (ko'rsatuv = chiqadigan narsa)
  if (!r.ok) return { matn: tgT(('xabar' in r && r.xabar) || (XATO[r.code] ?? 'Qoralama yaratilmadi.'), til), amal: amal + '_xato' };
  return { matn: '', amal };   // qoralamaning o'zi tugmalari bilan egasiga keldi — qo'shimcha xabar shart emas
}

/** Bitta buyruqda ikki til: --- yoki ## RU qatori ajratadi — har biri ALOHIDA ko'rsatuv va alohida tugma (ko'pi bilan ikkita). */
export function postQismlari(arg: string): string[] {
  const m = /^[ \t]*(?:---|##[ \t]*RU)[ \t]*$/m.exec(arg);
  const xom = m ? [arg.slice(0, m.index), arg.slice(m.index + m[0].length)] : [arg];
  return xom.map((x) => x.replace(/^\s*##[ \t]*UZ[ \t]*\r?\n/, '').trim()).filter(Boolean);
}

/** /post <matn> — egasi o'zi yozgan postni qoralama qiladi (Chiqarish / Tahrirlash / Bekor). */
export async function postBuyruq(env: KanalEnv, uid: number, til: TgTil, arg: string): Promise<Javob> {
  if (!await superadminUid(env, uid)) return { matn: tgT('Bu buyruq faqat superadmin uchun.', til), amal: 'post_ruxsatsiz' };
  const qismlar = postQismlari(arg);
  if (!qismlar.length) return { matn: tgT('Namuna: /post Yangi imkoniyat: F-2 endi bir bosishda tayyor.', til), amal: 'post_namuna' };
  if (qismlar.some((m) => m.length > MAX_POST)) return { matn: tgT(XATO.MATN_NOTOGRI, til), amal: 'post_uzun' };
  // Avval hammasi tekshiriladi: biri yaroqsiz bo'lsa hech biri qoralama bo'lmaydi.
  const xato = qismlar.map((m) => kanalMatnXatosi(env, m)).find(Boolean);
  if (xato) return { matn: tgT(xato, til), amal: 'post_xato_matn' };
  let j: Javob = { matn: '', amal: 'post_taklif' };
  for (const m of qismlar) { j = await taklifQil(env, uid, til, m, 'post_taklif'); if (j.matn) break; }
  return j;
}

export const POST_AI_TIZIM = [
  'Sen QURAI (qurai.uz) marketing yordamchisisan. QURAI — O‘zbekistondagi qurilish kompaniyalari uchun platforma: smeta (ShNQ), fakt, F-2 akt, PTO hujjatlari, ombor, Telegram bot.',
  'Vazifa: berilgan mavzu bo‘yicha Telegram kanal uchun BITTA post yoz. O‘zbek tilida (lotin), sodda va aniq, 300–550 belgi.',
  'Tuzilma: birinchi qatorda foyda; 2–4 qisqa qator (kim uchun, nima beradi); oxirida chaqiruv va havola aynan shunday: https://qurai.uz/?m=tg',
  'Taqiqlar: o‘ylab topilgan raqam, mijoz nomi, narx va va’da yozma; 2 tadan ortiq hashtag qo‘yma; Markdown va HTML ishlatma. Faqat post matnini qaytar.',
].join('\n');

/** /post_ai <mavzu> — AI post qoralamasini yozadi; egasi ko'rib chiqadi, kerak bo'lsa tahrirlaydi va o'zi chiqaradi. */
export async function postAiBuyruq(env: KanalEnv & HisobEnv, uid: number, til: TgTil, arg: string): Promise<Javob> {
  if (!await superadminUid(env, uid)) return { matn: tgT('Bu buyruq faqat superadmin uchun.', til), amal: 'post_ai_ruxsatsiz' };
  const mavzu = arg.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!mavzu) return { matn: tgT('Namuna: /post_ai F-2 aktni fakt asosida avtomatik tuzish', til), amal: 'post_ai_namuna' };
  const kid = await egasiKompaniyasi(env, uid);
  if (!kid) return { matn: tgT('Hali hech qaysi ish joyiga a’zo emassiz.', til), amal: 'post_ai_kompaniya_yoq' };
  let matn = '';
  try {
    const r = await aiHisobli(env, uid, kid, 'company_access', 'kanal_post', { system: POST_AI_TIZIM, text: `Mavzu: ${mavzu}`, tier: 'fast', workload: 'utility', temperature: 0.6, maxOutputTokens: 700, totalTimeoutMs: 25_000 });
    matn = postTozala(r.text);
  } catch (e) {
    if (e instanceof AiByudjetXatosi) return { matn: e.xabar, amal: 'post_ai_byudjet' };
    matn = '';
  }
  if (!matn) return { matn: tgT('AI hozir javob bermadi. Keyinroq urinib ko‘ring yoki /post bilan o‘zingiz yozing.', til), amal: 'post_ai_xato' };
  return taklifQil(env, uid, til, matn, 'post_ai_taklif');
}

/** AI sarfi yoziladigan kompaniya: egasining birinchi faol a'zoligi (t2_men_v1, Jarvis menyusi bilan bir xil manba). */
async function egasiKompaniyasi(env: TgEnv, uid: number): Promise<number | null> {
  const r = await tgRpc<{ ok?: boolean; azoliklar?: Array<{ kompaniya_id?: number; faol?: boolean }> }>(env, 't2_men_v1', { p_actor_id: uid });
  const k = r?.ok ? (r.azoliklar ?? []).find((a) => a.faol !== false && Number.isSafeInteger(a.kompaniya_id) && (a.kompaniya_id as number) > 0) : undefined;
  return k ? k.kompaniya_id as number : null;
}

/** Model javobini post matniga keltiradi: Markdown belgilarini olib tashlaydi, uzunlikni chegaralaydi. */
export function postTozala(t: string): string {
  return String(t ?? '')
    .replace(/^```[a-z]*\n?|```$/gim, '')
    .replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/^#+\s*/gm, '')
    .replace(/\n{3,}/g, '\n\n').trim().slice(0, 1000);
}
