/**
 * POST /api/bildirishnoma-yetkaz — t2_bildirishnoma (hujjat.*, taqdim, qaror: t2_bildirishnoma_yetkaz_mavzu_v1) ni Telegram va push (FCM) ga yetkazish
 * (fon ishi; GitHub Actions har 15 daqiqada). Push FAQAT FCM_* sirlari sozlangan bo'lsa ishlaydi; qurilma tokeni bo'lmagan foydalanuvchiga qator ochilmaydi.
 *
 *  • Kirish FAQAT `X-Cron-Kalit` sarlavhasi bilan: Cloudflare Pages sirri `BILDIRISHNOMA_CRON_KALIT` (kamida 24 belgi) ga teng bo'lishi shart.
 *    Sir sozlanmagan → 503, noto'g'ri → 403 (fail closed). Sessiya/foydalanuvchi yo'q — hech qanday kompaniya ma'lumoti qaytmaydi.
 *    Yoki `X-Yetkaz-Chipta`: baza yaratgan bir martalik chipta (5 daqiqa, 20270304160100) - GitHub jadvali kechiksa ham xabar bir necha daqiqada ketadi.
 *  • `TELEGRAM_BOT_TOKEN` yo'q → navbat OLINMAYDI (qatorlar keyinga qoladi), javob `telegram: false`.
 *  • Navbat/holat bazada: t2_bildirishnoma_tg_navbat_v1 → yetkazPartiya → t2_bildirishnoma_tg_natija_v1 (migratsiya 20261203000500).
 *    Ilova ichidagi qo'ng'iroqcha bunga bog'liq emas: t2_outbox → t2_bildirishnoma ni pg_cron (t2-outbox-bildirishnoma) bajaradi.
 *  • Matn, chat_id, token loglanmaydi; javobda faqat sonlar.
 */
import { belgiliTugmalar, saytUrl, tengSatr, tgApi, tgRpc, tokenBormi, type TgEnv } from '../_shared/telegram';
import { bildirishnomaTugmalari } from '../_shared/telegram-tugma';
import { fcmBormi, fcmMijoz, type FcmEnv } from '../_shared/fcm';
import { yetkazPush, type PushNatija, type PushQator } from '../_shared/bildirishnoma-push';
import { tgTarjima, xulosa, yetkazPartiya, type Bogliqlik, type Manzil, type Natija, type NavbatQator, type TgTil } from '../_shared/bildirishnoma-yetkaz';
import { jamlamaPush, jamlamaTelegram, rejaTuz, sozlamalarOl, ushlanganSoni, yetkazilganlar, type Ushlandi } from '../_shared/bildirishnoma-tinch';

import { faollikNudgeYubor, type NudgeEnv } from '../_shared/faollik-nudge';

type Env = TgEnv & FcmEnv & NudgeEnv & { BILDIRISHNOMA_CRON_KALIT?: string };

const JAVOB = { headers: { 'Cache-Control': 'no-store' } };
const javob = (d: unknown, status = 200) => Response.json(d, { status, ...JAVOB });
export const KALIT_MIN = 24;
/* Cloudflare bepul rejasida bitta chaqiruv 50 ta tashqi so'rovdan oshmaydi; oshsa xabar ketib, natijasi yozilmay qolardi. Telegram: 4 + 15 x 2, push: 4 + 10.
   Turtki 5 daqiqada bir yurgani uchun kichik partiya navbatni ushlab qolmaydi. */
export const PARTIYA = 15;
export const PUSH_PARTIYA = 10;
const MAX_URINISH = 3;

/** Kalit tekshiruvi: sozlanmagan → 'sozlanmagan', mos emas → 'rad'. */
export function cronKalitTekshir(req: Request, sir: string | undefined): 'ok' | 'sozlanmagan' | 'rad' {
  const kutilgan = String(sir || '').trim();
  if (kutilgan.length < KALIT_MIN) return 'sozlanmagan';
  const kelgan = req.headers.get('X-Cron-Kalit') || '';
  return tengSatr(kelgan, kutilgan) ? 'ok' : 'rad';
}

/** Baza turtkisi (t2_bildirishnoma_turt_v1, pg_net): bir martalik chipta. Shakli noto'g'ri bo'lsa bazaga umuman borilmaydi. */
export async function chiptaTekshir(req: Request, env: TgEnv): Promise<boolean> {
  const chipta = req.headers.get('X-Yetkaz-Chipta') || '';
  if (!/^[0-9a-f]{64}$/.test(chipta) || !env.SUPABASE_URL || !env.SUPABASE_KEY) return false;
  const r = await tgRpc<{ ok?: boolean }>(env, 't2_bildirishnoma_chipta_ol_v1', { p_chipta: chipta }).catch(() => null);
  return r?.ok === true;
}

export function bogliqlik(env: Env): Bogliqlik {
  return {
    manzil: async (foydalanuvchiId): Promise<Manzil> => {
      if (!Number.isSafeInteger(foydalanuvchiId) || foydalanuvchiId <= 0) return { yuborish: false };
      const m = await tgRpc<{ ok?: boolean; yuborish?: boolean; chat_id?: number; til?: TgTil | null }>(env, 't2_telegram_manzil_v1',
        { p_foydalanuvchi_id: foydalanuvchiId, p_tur: 'topshiriq' });
      if (!m?.ok) return null;
      return { yuborish: !!m.yuborish, chat_id: m.chat_id, til: m.til ?? null };
    },
    yubor: async (chatId, matn, til, havola, q) => {
      // «Ko'rish» — Mini App chuqur havola; hujjat tasdiqi navbatida qo'shimcha «Tasdiqlash» (callback; server qayta tekshiradi — telegram-bot.ts).
      const mk = q ? bildirishnomaTugmalari(env, til, q.mavzu, havola, q.parametrlar) : null;
      // Matn aynan qoladi; QURAI belgisi — oxirgi tugma qatori (docs/CHIQUVCHI_BELGI.md).
      const tugma = { reply_markup: belgiliTugmalar(mk ?? (havola ? { inline_keyboard: [[{ text: tgTarjima('Hujjatni ochish', til), url: saytUrl(env) + havola }]] } : null)) };
      const r = await tgApi(env, 'sendMessage', { chat_id: chatId, text: matn.slice(0, 4000), disable_web_page_preview: true, ...tugma });
      // TOKEN_YOQ — so'rov umuman ketmagan; TARMOQ — ketgan-ketmagani noma'lum (qayta yuborilmaydi).
      return { ok: r.ok, description: r.description, yetdi: r.description === 'TOKEN_YOQ' ? false : undefined };
    },
  };
}

type Qism = { javob?: Response; hisob: Record<string, unknown> };

async function telegramQismi(env: Env): Promise<Qism> {
  const n = await tgRpc<{ ok?: boolean; qatorlar?: NavbatQator[]; navbatga?: number; otkazildi?: number; nomalum?: number }>(env,
    't2_bildirishnoma_tg_navbat_v1', { p_limit: PARTIYA, p_max_urinish: MAX_URINISH });
  if (!n?.ok || !Array.isArray(n.qatorlar)) return { javob: javob({ ok: false, code: 'NAVBAT_XATO' }, 502), hisob: {} };
  // Foydalanuvchi sozlamasi (kanal o'chirgichi + tinch soat): butun partiya uchun BITTA so'rov; o'qilmasa — bugungidek.
  const reja = rejaTuz(n.qatorlar as (NavbatQator & { ushlangan?: boolean })[], n.qatorlar.length ? await sozlamalarOl(env, n.qatorlar.map((q) => q.foydalanuvchi_id)) : new Map(), 'telegram', new Date());
  const dep = bogliqlik(env);
  const natijalar: (Natija | Ushlandi)[] = [...reja.oldindan, ...(await yetkazPartiya(reja.yubor, dep)), ...(await jamlamaTelegram(reja.jamlama, dep))];
  let yozildi = 0;
  if (natijalar.length) {
    const w = await tgRpc<{ ok?: boolean; yangilandi?: number }>(env, 't2_bildirishnoma_tg_natija_v1', { p_natijalar: natijalar, p_max_urinish: MAX_URINISH });
    // Natija yozilmasa qatorlar «yuborilmoqda» qoladi va 30 daqiqadan keyin «nomalum» bo'ladi — qayta yuborilmaydi.
    if (!w?.ok) return { javob: javob({ ok: false, code: 'NATIJA_YOZILMADI', olindi: natijalar.length, ...xulosa(yetkazilganlar<Natija>(natijalar)) }, 502), hisob: {} };
    yozildi = w.yangilandi ?? 0;
  }
  return { hisob: { telegram: true, olindi: natijalar.length, yozildi, navbatga: n.navbatga ?? 0, ushlandi: ushlanganSoni(natijalar), ...xulosa(yetkazilganlar<Natija>(natijalar)) } };
}

async function pushQismi(env: Env): Promise<Qism> {
  const n = await tgRpc<{ ok?: boolean; qatorlar?: PushQator[]; navbatga?: number }>(env, 't2_bildirishnoma_push_navbat_v1', { p_limit: PUSH_PARTIYA, p_max_urinish: MAX_URINISH });
  if (!n?.ok || !Array.isArray(n.qatorlar)) return { javob: javob({ ok: false, code: 'PUSH_NAVBAT_XATO' }, 502), hisob: {} };
  const fcm = fcmMijoz(env);
  const reja = rejaTuz(n.qatorlar as (PushQator & { ushlangan?: boolean })[], n.qatorlar.length ? await sozlamalarOl(env, n.qatorlar.map((q) => q.foydalanuvchi_id)) : new Map(), 'push', new Date());
  const natijalar: (PushNatija | Ushlandi)[] = [...reja.oldindan, ...(await yetkazPush(reja.yubor, fcm)), ...(await jamlamaPush(reja.jamlama, fcm))];
  let yozildi = 0;
  if (natijalar.length) {
    const w = await tgRpc<{ ok?: boolean; yangilandi?: number }>(env, 't2_bildirishnoma_push_natija_v1', { p_natijalar: natijalar, p_max_urinish: MAX_URINISH });
    if (!w?.ok) return { javob: javob({ ok: false, code: 'PUSH_NATIJA_YOZILMADI', push_olindi: natijalar.length }, 502), hisob: {} };
    yozildi = w.yangilandi ?? 0;
  }
  const x = xulosa(yetkazilganlar<PushNatija>(natijalar));
  return { hisob: { push: true, push_ushlandi: ushlanganSoni(natijalar), push_olindi: natijalar.length, push_yozildi: yozildi, push_yuborildi: x.yuborildi, push_xato: x.xato, push_otkazildi: x.otkazildi, push_nomalum: x.nomalum } };
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const env = ctx.env;
  const k = cronKalitTekshir(ctx.request, env.BILDIRISHNOMA_CRON_KALIT);
  const turtki = k !== 'ok' && await chiptaTekshir(ctx.request, env);
  if (!turtki && k === 'sozlanmagan') return javob({ ok: false, code: 'SOZLANMAGAN' }, 503);
  if (!turtki && k === 'rad') return javob({ ok: false, code: 'RAD' }, 403);
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return javob({ ok: false, code: 'SERVER_SOZLANMAGAN' }, 503);
  const tgYoq = !tokenBormi(env);
  const pushYoq = !fcmBormi(env);
  // Faollashtirish eslatmalari (1 va 3-kun): shu tikda, alohida kanal; xatosi boshqa ishlarni to'xtatmaydi. FAOLLIK_ESLATMA=1 bo'lmasa - hech narsa.
  const faollik = turtki ? null : await faollikNudgeYubor(env).catch(() => ({ xato: 'istisno' })); // eslatma maromi o'zgarmasin: faqat GitHub tikida
  const faollikHisob = faollik ? { faollik } : {};
  if (tgYoq && pushYoq) return javob({ ok: true, telegram: false, push: false, olindi: 0, ...faollikHisob });

  // Kanallar bir-biriga to'sqinlik qilmaydi: Telegram xatosi pushni to'xtatmaydi (har biri o'z holat jadvalida).
  const tg: Qism = tgYoq ? { hisob: { telegram: false, olindi: 0 } } : await telegramQismi(env);
  const ps: Qism = pushYoq ? { hisob: {} } : await pushQismi(env);
  if (tg.javob) return tg.javob;
  if (ps.javob) return ps.javob;
  return javob({ ok: true, ...tg.hisob, ...ps.hisob, ...faollikHisob });
};
