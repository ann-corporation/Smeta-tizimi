/**
 * Faollashtirish eslatmalari (1 va 3-kun): yangi foydalanuvchi keyingi qadamni (obyekt -> smeta -> F-2 -> hamkasb) bajarmagan bo'lsa,
 * BITTA xabar - Telegram (ulangan bo'lsa, mavjud `tgApi`) yoki tasdiqlangan email (mavjud Resend yuboruvchi). Matn uz va ru.
 *
 * Navbat va belgilar bazada (`t2_faollik_nudge_navbat_v1`): belgi yuborishdan OLDIN yoziladi -> qayta ishga tushsa ham ikki marta ketmaydi.
 * O'chirish: `faollik_eslatma=false` (xatdagi/xabardagi havola, HMAC imzo bilan). Chaqiruvchi: `bildirishnoma-yetkaz` (mavjud 15 daqiqalik tik).
 * Matn/chat_id/email loglanmaydi; natijada faqat sonlar.
 */
import { saytUrl, tengSatr, tgApi, tgRpc, tokenBormi, type TgEnv } from './telegram';
import { emailYuboruvchi } from './email-yuboruvchi';
import { supabaseBaseUrl } from './supabase-url';

export type NudgeQadam = 'obyekt' | 'smeta' | 'f2' | 'taklif';
export type NudgeQator = {
  id: number; foydalanuvchi_id: number; kompaniya_id: number; qadam: NudgeQadam; kun: 1 | 3;
  kanal: 'telegram' | 'email'; chat_id: number | null; email: string | null; til: string;
};
export type NudgeEnv = TgEnv & { RESEND_API_KEY?: string; EMAIL_FROM?: string; FAOLLIK_ESLATMA?: string };
export type NudgeTil = 'uz' | 'ru';

const YOL: Record<NudgeQadam, string> = { obyekt: '/admin/obyektlar', smeta: '/admin/obyektlar', f2: '/admin/f2-tayyorlash', taklif: '/admin/kompaniya' };

const MATN: Record<NudgeQadam, Record<NudgeTil, { sarlavha: string; matn: string; tugma: string }>> = {
  obyekt: {
    uz: { sarlavha: 'QURAI: birinchi obyektingizni oching', matn: 'Birinchi obyektni yaratish 1 daqiqa oladi. Xohlasangiz, tayyor namuna obyektni bir tugma bilan oching va smeta, fakt hamda F-2 qanday ishlashini ko‘ring (token yechilmaydi).', tugma: 'Obyekt yaratish' },
    ru: { sarlavha: 'QURAI: создайте первый объект', matn: 'Создать первый объект — минута. Или откройте готовый образец одной кнопкой и посмотрите, как работают смета, факт и Ф-2 (токены не списываются).', tugma: 'Создать объект' },
  },
  smeta: {
    uz: { sarlavha: 'QURAI: smetani yuklang', matn: 'Obyekt tayyor. Excel smetangizni yuklang — import bepul. Shundan keyin fakt va F-2 tayyorlash mumkin.', tugma: 'Smetani yuklash' },
    ru: { sarlavha: 'QURAI: загрузите смету', matn: 'Объект готов. Загрузите смету из Excel — импорт бесплатный. После этого можно вести факт и готовить Ф-2.', tugma: 'Загрузить смету' },
  },
  f2: {
    uz: { sarlavha: 'QURAI: birinchi F-2 ni tayyorlang', matn: 'Smeta yuklangan. Bajarilgan hajmni kiriting va birinchi F-2 qoralamasini tayyorlang — qoralama bepul.', tugma: 'F-2 tayyorlash' },
    ru: { sarlavha: 'QURAI: подготовьте первый Ф-2', matn: 'Смета загружена. Введите выполненные объёмы и подготовьте первый черновик Ф-2 — черновик бесплатный.', tugma: 'Подготовить Ф-2' },
  },
  taklif: {
    uz: { sarlavha: 'QURAI: hamkasbingizni taklif qiling', matn: 'Jamoa bilan ishlash qulayroq: hamkasbingizni (PTO, prorab, buxgalter) kompaniyaga taklif qiling.', tugma: 'Hamkasb taklif qilish' },
    ru: { sarlavha: 'QURAI: пригласите коллегу', matn: 'С командой удобнее: пригласите коллегу (ПТО, прораба, бухгалтера) в компанию.', tugma: 'Пригласить коллегу' },
  },
};

const OCHIRISH: Record<NudgeTil, string> = {
  uz: 'Eslatmalarni to‘xtatish',
  ru: 'Отключить напоминания',
};

export const tilTanla = (til: string | null | undefined): NudgeTil => (String(til || '').toLowerCase().startsWith('ru') ? 'ru' : 'uz');

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** O'chirish havolasi imzosi: HMAC-SHA256(SESSIYA_KALIT, 'faollik-ochir:' + id). Imzosiz havola ishlamaydi. */
export async function ochirImzo(env: { SESSIYA_KALIT?: string }, foydalanuvchiId: number): Promise<string | null> {
  const sir = String(env.SESSIYA_KALIT || '');
  if (sir.length < 16 || !Number.isSafeInteger(foydalanuvchiId) || foydalanuvchiId <= 0) return null;
  const kalit = await crypto.subtle.importKey('raw', new TextEncoder().encode(sir), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', kalit, new TextEncoder().encode('faollik-ochir:' + foydalanuvchiId))).slice(0, 32);
}

export async function ochirImzoTogri(env: { SESSIYA_KALIT?: string }, foydalanuvchiId: number, imzo: string): Promise<boolean> {
  const kutilgan = await ochirImzo(env, foydalanuvchiId);
  return !!kutilgan && tengSatr(kutilgan, String(imzo || ''));
}

export async function ochirHavola(env: NudgeEnv, foydalanuvchiId: number): Promise<string | null> {
  const imzo = await ochirImzo(env, foydalanuvchiId);
  return imzo ? `${saytUrl(env)}/api/faollik-ochir?u=${foydalanuvchiId}&k=${imzo}` : null;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export type NudgeXabar = { sarlavha: string; matn: string; tugma: string; havola: string; ochir: string | null; ochirMatn: string };

export async function xabarYasa(env: NudgeEnv, q: Pick<NudgeQator, 'qadam' | 'til' | 'foydalanuvchi_id'>): Promise<NudgeXabar> {
  const til = tilTanla(q.til);
  const m = MATN[q.qadam][til];
  return { ...m, havola: saytUrl(env) + YOL[q.qadam], ochir: await ochirHavola(env, q.foydalanuvchi_id), ochirMatn: OCHIRISH[til] };
}

export const telegramMatn = (x: NudgeXabar) => `${x.sarlavha}\n\n${x.matn}${x.ochir ? `\n\n${x.ochirMatn}: ${x.ochir}` : ''}`.slice(0, 4000);
export const emailHtml = (x: NudgeXabar) =>
  `<p>${esc(x.matn)}</p><p><a href="${esc(x.havola)}">${esc(x.tugma)}</a></p>` +
  (x.ochir ? `<p style="color:#888;font-size:12px"><a href="${esc(x.ochir)}">${esc(x.ochirMatn)}</a></p>` : '');
export const emailMatn = (x: NudgeXabar) => `${x.matn}\n\n${x.tugma}: ${x.havola}` + (x.ochir ? `\n\n${x.ochirMatn}: ${x.ochir}` : '');

export type NudgeHisob = { olindi: number; yuborildi: number; xato: number };
/** Kuzatiladigan xato: sabab KODI (maxfiy qiymatsiz): bayroq/kanal/RPC holati. Tik javobida `faollik.xato` bo'lib ko'rinadi. */
export type NudgeXato = { xato: string };

type NavbatJavob = { ok?: boolean; qatorlar?: NudgeQator[] };

/** Navbat RPC si. Muvaffaqiyatsizlikda sabab kodi qaytadi: HTTP holat + PostgREST `code` (masalan 404/PGRST202 - RPC sxema keshida yo'q; 401/403/42501 - ruxsat). Matn/kalit qaytmaydi. */
async function navbatOl(env: NudgeEnv, limit: number): Promise<{ n: NavbatJavob } | NudgeXato> {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return { xato: 'navbat_sozlanmagan' };
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/t2_faollik_nudge_navbat_v1', {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_limit: limit }),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => null) as { code?: unknown } | null;
      const kod = typeof j?.code === 'string' ? j.code.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16) : '';
      return { xato: `navbat_${r.status}${kod ? '_' + kod : ''}` };
    }
    const n = await r.json().catch(() => null) as NavbatJavob | null;
    if (!n?.ok || !Array.isArray(n.qatorlar)) return { xato: 'navbat_javob' };
    return { n };
  } catch { return { xato: 'navbat_tarmoq' }; }
}

/** Navbatni olish -> yuborish -> natijani yozish. Bayroq (`FAOLLIK_ESLATMA`) yo'q bo'lsa `null` (o'chiq - kutilgan holat); boshqa muvaffaqiyatsizlik - `{ xato: <kod> }` (jim emas). */
export async function faollikNudgeYubor(env: NudgeEnv, limit = 25): Promise<NudgeHisob | NudgeXato | null> {
  if (env.FAOLLIK_ESLATMA !== '1') return null;
  const emailBor = !!String(env.RESEND_API_KEY || '').trim();
  if (!tokenBormi(env) && !emailBor) return { xato: 'kanal_yoq' };
  const nv = await navbatOl(env, limit);
  if ('xato' in nv) return nv;
  const n = nv.n;  const natijalar: { id: number; holat: 'yuborildi' | 'xato' }[] = [];
  for (const q of n.qatorlar ?? []) {
    let ok = false;
    try {
      const x = await xabarYasa(env, q);
      if (q.kanal === 'telegram' && q.chat_id && tokenBormi(env)) {
        const r = await tgApi(env, 'sendMessage', {
          chat_id: q.chat_id, text: telegramMatn(x), disable_web_page_preview: true,
          reply_markup: { inline_keyboard: [[{ text: x.tugma, url: x.havola }]] },
        });
        ok = r.ok;
      } else if (q.kanal === 'email' && q.email && emailBor) {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: emailYuboruvchi(env), to: [q.email], subject: x.sarlavha, text: emailMatn(x), html: emailHtml(x),
            headers: x.ochir ? { 'List-Unsubscribe': `<${x.ochir}>` } : undefined }),
        });
        ok = r.ok;
      }
    } catch { ok = false; }
    natijalar.push({ id: q.id, holat: ok ? 'yuborildi' : 'xato' });
  }
  if (natijalar.length) await tgRpc(env, 't2_faollik_nudge_natija_v1', { p_natijalar: natijalar });
  const yuborildi = natijalar.filter((x) => x.holat === 'yuborildi').length;
  return { olindi: natijalar.length, yuborildi, xato: natijalar.length - yuborildi };
}
