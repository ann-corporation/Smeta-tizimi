/**
 * telegram-soglik.ts — @qur_uz_bot webhook sog'ligi (jim qolgan webhook ko'rinadigan bo'lsin; egasi 2026-12-13).
 *
 * Telegram webhook yetkaza olmasa (URL boshqa, sir mos emas → 403, sayt 5xx, sertifikat) — foydalanuvchi bot «jim» deb o'ylaydi,
 * bizda esa hech qanday iz qolmaydi. Bu modul getWebhookInfo javobini SOF baholaydi; uni ikki joy ishlatadi:
 *   • /api/telegram/monitor { bot:true } — GitHub Actions (monitor.yml, soatiga bir marta) → muammo bo'lsa egasiga Telegram xabari;
 *   • /api/telegram { amal:'admin_holat' } — superadmin paneli (TelegramBotPanel) muammolar ro'yxatini ko'rsatadi.
 * Bu modul faqat O'QIYDI va baholaydi; farqni tuzatish — _shared/telegram-ornat.ts (monitor uni baholashdan oldin chaqiradi).
 * Token, URL sirlari va xabar matni javobga chiqmaydi.
 */
import { type TgEnv, type TgTil, tgT } from './telegram';

export type WebhookInfo = { url?: string; pending_update_count?: number; last_error_date?: number; last_error_message?: string };
export type SoglikKod = 'TOKEN_YOQ' | 'SIR_YOQ' | 'INFO_OLINMADI' | 'URL_YOQ' | 'URL_BOSHQA' | 'OXIRGI_XATO' | 'NAVBAT_KOP';
export type SoglikDaraja = 'yaxshi' | 'ogoh' | 'xato';
export type SoglikMuammo = { kod: SoglikKod; daraja: Exclude<SoglikDaraja, 'yaxshi'>; matn: string };
export type SoglikNatija = { holat: SoglikDaraja; muammolar: SoglikMuammo[] };

/** Oxirgi yetkazish xatosi shu soat ichida bo'lsa — hozirgi muammo (eskisi tarix). */
export const XATO_YANGI_SOAT = 3;
/** Telegram navbatida shuncha update kutib tursa — yetkazish to'xtagan. */
export const NAVBAT_OGOH = 20;
export const NAVBAT_XATO = 100;

const sirSozlanganmi = (env: TgEnv) => /^[A-Za-z0-9_-]{16,256}$/.test(String(env.TELEGRAM_WEBHOOK_SECRET || '').trim());

/**
 * Sof baho. `info === null` — getWebhookInfo o'qilmadi (token noto'g'ri/tarmoq). URL taqqoslashda so'rov qatori e'tiborsiz
 * (Telegram URL ni o'zgartirmaydi, lekin oxiridagi «/» farqi xato emas).
 */
export function webhookSoglikBaho(
  info: WebhookInfo | null, kutilganUrl: string, opts: { token: boolean; sir: boolean; hozirSek?: number; til?: TgTil } ,
): SoglikNatija {
  const til = opts.til ?? 'uz';
  const m: SoglikMuammo[] = [];
  const qosh = (kod: SoglikKod, daraja: SoglikMuammo['daraja'], kalit: string, p?: Record<string, string | number>) => m.push({ kod, daraja, matn: tgT(kalit, til, p) });
  if (!opts.token) { qosh('TOKEN_YOQ', 'xato', 'Bot tokeni sozlanmagan (TELEGRAM_BOT_TOKEN).'); return { holat: 'xato', muammolar: m }; }
  if (!opts.sir) qosh('SIR_YOQ', 'xato', 'Webhook siri sozlanmagan (TELEGRAM_WEBHOOK_SECRET): webhook har so‘rovni rad etadi.');
  if (!info) { qosh('INFO_OLINMADI', 'xato', 'Telegramdan webhook holatini o‘qib bo‘lmadi.'); return { holat: 'xato', muammolar: m }; }
  const toza = (u: string) => u.trim().replace(/\/+$/, '');
  const url = String(info.url || '');
  if (!url) qosh('URL_YOQ', 'xato', 'Webhook o‘rnatilmagan: Telegram xabarlarni hech qayerga yubormayapti.');
  else if (toza(url) !== toza(kutilganUrl)) qosh('URL_BOSHQA', 'xato', 'Webhook boshqa manzilga o‘rnatilgan: xabarlar bu saytga kelmayapti.');
  const hozir = opts.hozirSek ?? Math.floor(Date.now() / 1000);
  const xatoSek = Number(info.last_error_date);
  if (Number.isFinite(xatoSek) && xatoSek > 0 && hozir - xatoSek <= XATO_YANGI_SOAT * 3600) {
    const daq = Math.max(0, Math.round((hozir - xatoSek) / 60));
    qosh('OXIRGI_XATO', 'xato', 'Telegram {daq} daqiqa oldin xabarni yetkaza olmadi: {xato}', { daq, xato: String(info.last_error_message || '—').slice(0, 160) });
  }
  const navbat = Number(info.pending_update_count);
  if (Number.isFinite(navbat) && navbat >= NAVBAT_OGOH) {
    qosh('NAVBAT_KOP', navbat >= NAVBAT_XATO ? 'xato' : 'ogoh', 'Telegram navbatida {n} ta yetkazilmagan xabar turibdi.', { n: navbat });
  }
  const holat: SoglikDaraja = m.some((x) => x.daraja === 'xato') ? 'xato' : m.length ? 'ogoh' : 'yaxshi';
  return { holat, muammolar: m };
}

/** Env bo'yicha qulay o'ram (token/sir tekshiruvi bilan). */
export function soglikBahoEnv(env: TgEnv, info: WebhookInfo | null, kutilganUrl: string, tokenBor: boolean, til: TgTil = 'uz', hozirSek?: number): SoglikNatija {
  return webhookSoglikBaho(info, kutilganUrl, { token: tokenBor, sir: sirSozlanganmi(env), til, hozirSek });
}

/** Egasiga yuboriladigan qisqa xabar (bir xil muammo takrorlanishini kamaytirish uchun kodlar imzosi bilan). */
export function soglikXabari(n: SoglikNatija, til: TgTil = 'uz'): { matn: string; imzo: string } | null {
  if (n.holat === 'yaxshi') return null;
  const sarlavha = n.holat === 'xato' ? tgT('QURAI bot: webhook ishlamayapti.', til) : tgT('QURAI bot: webhook ogohlantirishi.', til);
  return {
    matn: [sarlavha, ...n.muammolar.map((x) => '• ' + x.matn), '', tgT('Tekshirish: Boshqaruv → Telegram bot paneli.', til)].join('\n'),
    imzo: n.muammolar.map((x) => x.kod).sort().join(','),
  };
}

/* Bir xil muammo haqida egasiga har soatda qayta yozilmasin: imzo 6 soat eslab qolinadi (Cloudflare Cache API; bo'lmasa isolate xotirasi). */
const ESDA = new Map<string, number>();
type KeshLike = { put(r: Request, s: Response): Promise<void>; match(r: Request): Promise<Response | undefined> };
const kesh = (): KeshLike | null => { try { return ((globalThis as { caches?: { default?: KeshLike } }).caches?.default) ?? null; } catch { return null; } };
export async function yangiOgohmi(imzo: string, soniya = 6 * 3600, hozirMs = Date.now()): Promise<boolean> {
  const kalit = 'https://tg-soglik.invalid/' + encodeURIComponent(imzo);
  const c = kesh();
  if (c) {
    try {
      if (await c.match(new Request(kalit))) return false;
      await c.put(new Request(kalit), new Response('1', { headers: { 'Cache-Control': `max-age=${soniya}` } }));
      return true;
    } catch { /* xotiraga tushadi */ }
  }
  const t = ESDA.get(imzo);
  if (t && t > hozirMs) return false;
  if (ESDA.size > 200) ESDA.clear();
  ESDA.set(imzo, hozirMs + soniya * 1000);
  return true;
}
