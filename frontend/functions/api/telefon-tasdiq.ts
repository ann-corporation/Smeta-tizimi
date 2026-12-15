/**
 * telefon-tasdiq.ts — TELEFONNI TASDIQLASH (Telegram Gateway) va sinov bonusi holati.
 *   GET                                     — { ok, yoqilgan (TELEGRAM_GATEWAY_TOKEN bor), holat: t2_token_sinov_holat_v1 }
 *   POST { amal:'yubor', telefon, operation_id? } — kod yuborish (limitlar bazada: IP/telefon/akkaunt/kunlik byudjet)
 *   POST { amal:'tasdiq', kod }             — kodni Telegram orqali tekshirish; to'g'ri bo'lsa telefon yoziladi va ushlangan bonus chiqariladi
 *   POST { amal:'tg_boshla' } / { amal:'tg_holat', nonce, sir } — Gateway'siz, bepul yo'l: mavjud Telegram bot (KIRISH_TELEGRAM_YOQILGAN) kontakti bilan telefon JORIY akkauntga yoziladi
 * Actor HAR DOIM sessiyadan. Token yo'q -> funksiya o'chiq (503 YOQILMAGAN), bazaga tegilmaydi. Origin (CSRF) tekshiruvi. Pul arifmetikasi YO'Q:
 * bonus faqat mavjud berish funksiyasi bilan, qachon berilishi bazadagi darvozada (20270212004950).
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { shaxsiyRpcAniq } from '../_shared/shaxsiy-ish-joyi';
import { gatewayYoqilgan, kodTekshir, kodYubor, type GatewayEnv } from '../_shared/telegram-gateway';
import { NONCE_PREFIKS, TOKEN_FORMAT, ipBelgi, nonceYaroqli, originYaroqsiz, tasodifiyToken, telefonNorm, UUID, xesh, yoqilgan } from '../_shared/kirish-emailsiz';
import { deepLink, tokenBormi } from '../_shared/telegram';

type Env = GatewayEnv & { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string; KIRISH_TELEGRAM_YOQILGAN?: string; TELEGRAM_BOT_TOKEN?: string; TELEGRAM_BOT_USERNAME?: string };
/** Telegram bot orqali tasdiqlash (Gateway'siz, bepul): mavjud kirish-telegram bot/webhook sozlamasi yoqilgan bo'lsa. */
const botYoqilgan = (env: Env) => yoqilgan(env.KIRISH_TELEGRAM_YOQILGAN) && tokenBormi(env as never);
const H = { headers: { 'Cache-Control': 'no-store' } };
const j = (b: unknown, status = 200) => Response.json(b, { status, ...H });

const RAD: Record<string, [number, string]> = {
  TELEFON_NOTOGRI: [400, 'Telefon raqami noto‘g‘ri (+998 …).'],
  TELEFON_BAND: [409, 'Bu raqam boshqa hisobda. Boshqa raqam yoki usulni tanlang.'],
  ALLAQACHON_TASDIQLANGAN: [409, 'Bu raqam allaqachon tasdiqlangan.'],
  LIMIT_IP: [429, 'Bu qurilmadan juda ko‘p so‘rov. Birozdan keyin urinib ko‘ring.'],
  LIMIT_TELEFON: [429, 'Bu raqamga bugun ko‘p kod yuborilgan. Ertaga urinib ko‘ring.'],
  LIMIT_HISOB: [429, 'Bugun juda ko‘p urinish. Ertaga urinib ko‘ring.'],
  LIMIT_KUNLIK: [429, 'Bugungi kodlar limiti tugadi. Ertaga urinib ko‘ring yoki boshqa usulni tanlang.'],
  LIMIT_URINISH: [429, 'Kod urinishlari tugadi. Yangi kod so‘rang.'],
  TOPILMADI: [404, 'Faol kod so‘rovi yo‘q. Yangi kod so‘rang.'],
  MUDDATI_OTGAN: [410, 'Muddat tugadi. Qaytadan boshlang.'],
  LIMIT: [429, 'Juda ko‘p urinish. Birozdan keyin urinib ko‘ring.'],
  TELEFON_BOSHQA: [409, 'Hisobingizda boshqa tasdiqlangan telefon bor.'],
  TELEGRAM_YOQ: [422, 'Bu raqamga Telegramda kod yuborib bo‘lmadi (Telegram yo‘q bo‘lishi mumkin). Boshqa usulni tanlang.'],
  GATEWAY_XATO: [502, 'Kod yuborib bo‘lmadi. Keyinroq urinib ko‘ring.'],
  TARMOQ: [502, 'Kod yuborib bo‘lmadi. Keyinroq urinib ko‘ring.'],
  GATEWAY_SOZLAMA: [503, 'Telefon tasdiqlash vaqtincha ishlamayapti.'],
};
const rad = (code: string) => { const [st, xabar] = RAD[code] ?? [400, 'Bajarilmadi.']; return j({ ok: false, code, xabar }, st); };

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return j({ ok: false, code: 'CONFIG', error: 'Server sozlanmagan' }, 503);
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return j({ ok: false, error: 'Kirish talab qilinadi' }, 401);
  const id = sess.foydalanuvchi_id;
  if (!Number.isSafeInteger(id) || (id as number) <= 0) return j({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, 401);
  return id as number;
}

type D = Record<string, unknown>;
const rpc = (env: Env, nom: string, yuk: D, qayta = 0) => shaxsiyRpcAniq<D>(env, nom, yuk, 12000, qayta);
const upstream = () => j({ ok: false, code: 'UPSTREAM', error: 'Server xatosi' }, 502);

/** Ushlangan yozuv bo'lmasa ('keyin'): bonus oddiy yo'l bilan — shaxsiy ish joyini ta'minlash (idempotent; darvoza endi o'tkazadi). */
async function bonusYakun(env: Env, a: number, bonus: string): Promise<string> {
  if (bonus !== 'keyin') return bonus;
  await rpc(env, 't2_kompaniya_shaxsiy_ta_minla_v1', { p_actor_id: a, p_bonus: true }, 1);
  const h = await rpc(env, 't2_token_sinov_holat_v1', { p_actor_id: a }, 1);
  return 'd' in h && typeof h.d.bonus === 'string' ? h.d.bonus : bonus;
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  const x = await rpc(ctx.env, 't2_token_sinov_holat_v1', { p_actor_id: a }, 1);
  if (!('d' in x)) return upstream();
  return j({ ok: x.d.ok === true, yoqilgan: gatewayYoqilgan(ctx.env), telegram_yoqilgan: botYoqilgan(ctx.env), holat: x.d }, x.d.ok === true ? 200 : 400);
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const { env, request } = ctx;
  if (originYaroqsiz(request)) return j({ ok: false, code: 'ORIGIN_INVALID' }, 403);
  const a = await actor(ctx); if (a instanceof Response) return a;
  let so: D = {};
  try { so = await request.json() as D; } catch { return j({ ok: false, code: 'BODY_INVALID' }, 400); }
  const amal = String(so.amal ?? '');
  const yoqilmagan = () => j({ ok: false, code: 'YOQILMAGAN', xabar: 'Telefonni Telegram orqali tasdiqlash hali yoqilmagan.' }, 503);

  /* Telegram bot yo'li (Gateway'siz): nonce + brauzer siri (kirish-telegram bilan bir xil sxema), telefon JORIY akkauntga yoziladi. */
  if (amal === 'tg_boshla') {
    if (!botYoqilgan(env) || !String(env.SESSIYA_KALIT ?? '').length) return yoqilmagan();
    const nonce = NONCE_PREFIKS + tasodifiyToken(24), sir = tasodifiyToken(32);
    const q = new Uint32Array(1); crypto.getRandomValues(q);
    const belgi = String(q[0] % 10000).padStart(4, '0');
    const b = await rpc(env, 't2_tg_dokaz_boshla_v1', {
      p_actor_id: a, p_nonce_xesh: await xesh('tg-nonce', nonce, env.SESSIYA_KALIT), p_brauzer_xesh: await xesh('tg-brauzer', sir, env.SESSIYA_KALIT), p_belgi: belgi, p_ip_belgi: await ipBelgi(request),
    });
    if (!('d' in b)) return upstream();
    if (b.d.ok !== true) return rad(b.d.code === 'LIMIT' ? 'LIMIT_HISOB' : 'GATEWAY_XATO');
    return j({ ok: true, nonce, sir, belgi, havola: deepLink(env as never, nonce), tugaydi: b.d.tugaydi });
  }
  if (amal === 'tg_holat') {
    if (!botYoqilgan(env)) return yoqilmagan();
    const nonce = typeof so.nonce === 'string' ? so.nonce : '', sir = typeof so.sir === 'string' ? so.sir : '';
    if (!nonceYaroqli(nonce) || !TOKEN_FORMAT.test(sir)) return rad('TOPILMADI');
    const r = await rpc(env, 't2_telefon_telegram_tasdiqla_v1', { p_actor_id: a, p_nonce_xesh: await xesh('tg-nonce', nonce, env.SESSIYA_KALIT), p_brauzer_xesh: await xesh('tg-brauzer', sir, env.SESSIYA_KALIT) });
    if (!('d' in r)) return upstream();
    if (r.d.ok === true && r.d.holat === 'kutmoqda') return j({ ok: true, holat: 'kutmoqda' });
    if (r.d.ok !== true) return rad(String(r.d.code ?? 'XATO'));
    return j({ ok: true, holat: 'tayyor', telefon_tasdiqlangan: true, bonus: await bonusYakun(env, a, String(r.d.bonus ?? '')) });
  }

  if (!gatewayYoqilgan(env)) return yoqilmagan();

  if (amal === 'yubor') {
    const tel = telefonNorm(so.telefon);
    if (!tel) return rad('TELEFON_NOTOGRI');
    const opId = UUID.test(String(so.operation_id ?? '')) ? String(so.operation_id) : crypto.randomUUID();
    const b = await rpc(env, 't2_telefon_gateway_boshla_v1', { p_actor_id: a, p_telefon: tel, p_ip_belgi: await ipBelgi(request), p_operation_id: opId }, 1);
    if (!('d' in b)) return upstream();
    if (b.d.ok !== true) return rad(String(b.d.code ?? 'XATO'));
    if (b.d.takror === true) return j({ ok: true, takror: true, holat: b.d.holat });
    const logId = Number(b.d.log_id);
    const y = await kodYubor(env, tel, { kodUzunlik: Number(b.d.kod_uzunlik) || 6, ttl: Number(b.d.ttl) || 300, payload: 'u' + a });
    if (!y.ok) {
      await rpc(env, 't2_telefon_gateway_yozuv_v1', { p_log_id: logId, p_holat: 'xato', p_request_id: null, p_xato: y.raw ?? y.code }, 1);
      if (y.code !== 'TELEGRAM_YOQ') console.warn(JSON.stringify({ t: 'telefon-tasdiq', code: y.code }));
      return rad(y.code === 'SOZLANMAGAN' ? 'GATEWAY_SOZLAMA' : y.code);
    }
    const w = await rpc(env, 't2_telefon_gateway_yozuv_v1', { p_log_id: logId, p_holat: 'yuborildi', p_request_id: y.requestId, p_xato: null }, 1);
    if (!('d' in w) || w.d.ok !== true) return upstream();
    return j({ ok: true, kod_uzunlik: Number(b.d.kod_uzunlik) || 6, ttl: Number(b.d.ttl) || 300 });
  }

  if (amal === 'tasdiq') {
    const kod = String(so.kod ?? '').trim();
    if (!/^\d{4,8}$/.test(kod)) return j({ ok: false, code: 'KOD_NOTOGRI', xabar: 'Kod 4–8 ta raqam.' }, 400);
    const k = await rpc(env, 't2_telefon_gateway_kod_v1', { p_actor_id: a });
    if (!('d' in k)) return upstream();
    if (k.d.ok !== true) return rad(String(k.d.code ?? 'XATO'));
    const t = await kodTekshir(env, String(k.d.request_id), kod);
    if (!t.ok) return rad(t.code === 'SOZLANMAGAN' ? 'GATEWAY_SOZLAMA' : t.code);
    if (t.holat !== 'togri') {
      const code = t.holat === 'urinish_tugadi' ? 'LIMIT_URINISH' : t.holat === 'muddat_otdi' ? 'MUDDAT_OTGAN' : 'KOD_XATO';
      if (code === 'MUDDAT_OTGAN') return j({ ok: false, code, xabar: 'Kod muddati tugadi. Yangi kod so‘rang.' }, 410);
      if (code === 'LIMIT_URINISH') return rad(code);
      return j({ ok: false, code, xabar: 'Kod noto‘g‘ri.' }, 400);
    }
    const r = await rpc(env, 't2_telefon_gateway_tasdiqla_v1', { p_actor_id: a, p_log_id: Number(k.d.log_id) });
    if (!('d' in r)) return upstream();
    if (r.d.ok !== true) return rad(String(r.d.code ?? 'XATO'));
    return j({ ok: true, telefon_tasdiqlangan: true, bonus: await bonusYakun(env, a, String(r.d.bonus ?? '')) });
  }
  return j({ ok: false, code: 'AMAL_NOMALUM' }, 400);
};
