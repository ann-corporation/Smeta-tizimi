/* Botni avtomatik sozlash: «O'rnatish» tugmasisiz, faqat farq bo'lsa (idempotent). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { botAvtoSozla, botOrnat, buyruqlarTengmi, webhookUrl, webhookYangilansinmi } from '../../_shared/telegram-ornat';
import { BOT_UPDATELARI, BUYRUQLAR } from './index';
import { onRequestPost as monitorPost } from './monitor';

const URL0 = 'https://qurai.uz/api/telegram/webhook';
const SIR = 's'.repeat(20);
const ENV = { BILDIRISHNOMA_CRON_KALIT: 'k'.repeat(30), SUPABASE_URL: 'https://p.supabase.co', SUPABASE_KEY: 's', MONITOR_EGASI_ID: '1',
  TELEGRAM_BOT_TOKEN: '123456:' + 'a'.repeat(30), TELEGRAM_WEBHOOK_SECRET: SIR, TELEGRAM_SAYT_URL: 'https://qurai.uz' };
const HOZIR = 1_800_000_000;
afterEach(() => { vi.unstubAllGlobals(); });

/** Holatli soxta Telegram: set* chaqiruvlari keyingi get* javobini o'zgartiradi. */
function telegram(boshi: { webhook?: Record<string, unknown>; menyu?: Record<string, unknown>; buyruqlar?: unknown[] }) {
  const h = { webhook: boshi.webhook ?? {}, menyu: boshi.menyu ?? { type: 'default' }, buyruqlar: boshi.buyruqlar ?? [] };
  const set: { metod: string; yuk: Record<string, unknown> }[] = []; const yuborilgan: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('t2_telegram_manzil_v1')) return Response.json({ ok: true, yuborish: true, chat_id: 555 });
    if (!u.includes('api.telegram.org')) return Response.json({ ok: true });
    const metod = u.split('/').pop() ?? ''; const yuk = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    if (metod === 'getWebhookInfo') return Response.json({ ok: true, result: h.webhook });
    if (metod === 'getChatMenuButton') return Response.json({ ok: true, result: h.menyu });
    if (metod === 'getMyCommands') return Response.json({ ok: true, result: h.buyruqlar });
    if (metod === 'sendMessage') { yuborilgan.push(String(yuk.text)); return Response.json({ ok: true, result: {} }); }
    if (metod.startsWith('set')) set.push({ metod, yuk });
    if (metod === 'setWebhook') h.webhook = { url: yuk.url, allowed_updates: yuk.allowed_updates, pending_update_count: 0 };
    if (metod === 'setChatMenuButton') h.menyu = yuk.menu_button as Record<string, unknown>;
    if (metod === 'setMyCommands' && !yuk.language_code) h.buyruqlar = yuk.commands as unknown[];
    return Response.json({ ok: true, result: true });
  }));
  return { set, yuborilgan };
}
const JOYIDA = { webhook: { url: URL0, allowed_updates: [...BOT_UPDATELARI] }, menyu: { type: 'web_app', text: 'Smeta', web_app: { url: 'https://qurai.uz/tg' } }, buyruqlar: BUYRUQLAR.uz };
const monitor = (env: Record<string, unknown> = ENV) => monitorPost({
  request: new Request('https://qurai.uz/api/telegram/monitor', { method: 'POST', headers: { 'X-Cron-Kalit': 'k'.repeat(30), 'Content-Type': 'application/json' }, body: JSON.stringify({ bot: true }) }),
  env,
} as never);

describe('webhookYangilansinmi (sof)', () => {
  it('URL boshqa / yo‘q yoki update turi yetmasa — ha; hammasi joyida — yo‘q', () => {
    expect(webhookYangilansinmi({ url: URL0, allowed_updates: [...BOT_UPDATELARI] }, URL0, BOT_UPDATELARI, HOZIR)).toBe(false);
    expect(webhookYangilansinmi({ url: URL0 + '/', allowed_updates: [...BOT_UPDATELARI] }, URL0, BOT_UPDATELARI, HOZIR)).toBe(false);
    expect(webhookYangilansinmi({ url: '' }, URL0, BOT_UPDATELARI, HOZIR)).toBe(true);
    expect(webhookYangilansinmi({ url: 'https://smeta-tizimi.pages.dev/api/telegram/webhook' }, URL0, BOT_UPDATELARI, HOZIR)).toBe(true);
    expect(webhookYangilansinmi({ url: URL0 }, URL0, BOT_UPDATELARI, HOZIR)).toBe(true);   // standart turlar — my_chat_member yo'q
    expect(webhookYangilansinmi(null, URL0, BOT_UPDATELARI, HOZIR)).toBe(false);
  });
  it('yangi 401/403 (sir mos emas) — ha; eski yoki boshqa xato — yo‘q', () => {
    const w = { url: URL0, allowed_updates: [...BOT_UPDATELARI] };
    expect(webhookYangilansinmi({ ...w, last_error_date: HOZIR - 600, last_error_message: 'Wrong response from the webhook: 403 Forbidden' }, URL0, BOT_UPDATELARI, HOZIR)).toBe(true);
    expect(webhookYangilansinmi({ ...w, last_error_date: HOZIR - 4 * 3600, last_error_message: '403 Forbidden' }, URL0, BOT_UPDATELARI, HOZIR)).toBe(false);
    expect(webhookYangilansinmi({ ...w, last_error_date: HOZIR - 600, last_error_message: 'Connection timed out' }, URL0, BOT_UPDATELARI, HOZIR)).toBe(false);
  });
  it('buyruqlarTengmi: tartib va matn bilan', () => {
    expect(buyruqlarTengmi(BUYRUQLAR.uz, BUYRUQLAR.uz)).toBe(true);
    expect(buyruqlarTengmi(BUYRUQLAR.uz.slice(1), BUYRUQLAR.uz)).toBe(false);
    expect(buyruqlarTengmi(undefined, BUYRUQLAR.uz)).toBe(false);
  });
});

describe('botAvtoSozla', () => {
  it('hammasi joyida — Telegram’ga hech narsa yozilmaydi', async () => {
    const t = telegram(JOYIDA);
    expect(await botAvtoSozla(ENV as never, BOT_UPDATELARI, BUYRUQLAR)).toEqual({ ok: true, webhook: 'joyida', menyu: 'joyida', buyruqlar: 'joyida' });
    expect(t.set).toEqual([]);
  });
  it('yangi bot (hech narsa sozlanmagan) — webhook sir bilan, menyu va uchala til buyruqlari o‘rnatiladi; ikkinchi marta hech narsa', async () => {
    const t = telegram({});
    const n = await botAvtoSozla(ENV as never, BOT_UPDATELARI, BUYRUQLAR);
    expect(n).toMatchObject({ ok: true, webhook: 'ornatildi', menyu: 'ornatildi', buyruqlar: 'ornatildi' });
    const wh = t.set.find((s) => s.metod === 'setWebhook')!;
    expect(wh.yuk).toMatchObject({ url: URL0, secret_token: SIR, allowed_updates: [...BOT_UPDATELARI] });
    expect(t.set.filter((s) => s.metod === 'setMyCommands').map((s) => s.yuk.language_code ?? 'uz')).toEqual(['uz', 'ru', 'en']);
    t.set.length = 0;
    expect(await botAvtoSozla(ENV as never, BOT_UPDATELARI, BUYRUQLAR)).toMatchObject({ webhook: 'joyida', menyu: 'joyida', buyruqlar: 'joyida' });
    expect(t.set).toEqual([]);
  });
  it('faqat farq qilgan qism tuzatiladi (masalan, faqat buyruqlar)', async () => {
    const t = telegram({ ...JOYIDA, buyruqlar: BUYRUQLAR.uz.slice(0, 2) });
    expect(await botAvtoSozla(ENV as never, BOT_UPDATELARI, BUYRUQLAR)).toMatchObject({ webhook: 'joyida', menyu: 'joyida', buyruqlar: 'ornatildi' });
    expect(new Set(t.set.map((s) => s.metod))).toEqual(new Set(['setMyCommands']));
  });
  it('sir yaroqsiz yoki token yo‘q — hech narsa o‘zgartirilmaydi', async () => {
    const t = telegram({});
    expect((await botAvtoSozla({ ...ENV, TELEGRAM_WEBHOOK_SECRET: 'qisqa' } as never, BOT_UPDATELARI, BUYRUQLAR)).code).toBe('WEBHOOK_SIR_YOQ');
    expect((await botAvtoSozla({ ...ENV, TELEGRAM_BOT_TOKEN: '' } as never, BOT_UPDATELARI, BUYRUQLAR)).code).toBe('TOKEN_YOQ');
    expect(t.set).toEqual([]);
  });
  it('botOrnat (panel zaxira tugmasi) — hammasini qayta yozadi', async () => {
    const t = telegram(JOYIDA);
    expect(await botOrnat(ENV as never, BOT_UPDATELARI, BUYRUQLAR)).toMatchObject({ ok: true, webhook: 'ornatildi' });
    expect(t.set.map((s) => s.metod).sort()).toEqual(['setChatMenuButton', 'setMyCommands', 'setMyCommands', 'setMyCommands', 'setWebhook']);
    expect(webhookUrl(ENV as never)).toBe(URL0);
  });
});

describe('monitor { bot:true } — tugmasiz ishlaydi', () => {
  it('webhook o‘rnatilmagan bo‘lsa monitor o‘zi o‘rnatadi va egasini bezovta qilmaydi', async () => {
    const t = telegram({});
    const j = await (await monitor()).json() as { bot: string; avto: Record<string, string> };
    expect(j.bot).toBe('yaxshi');
    expect(j.avto).toEqual({ webhook: 'ornatildi', menyu: 'ornatildi', buyruqlar: 'ornatildi' });
    expect(t.yuborilgan).toEqual([]);
    expect(JSON.stringify(j)).not.toContain(SIR);
  });
  it('hammasi joyida — o‘qiydi xolos', async () => {
    const t = telegram(JOYIDA);
    expect(await (await monitor()).json()).toMatchObject({ bot: 'yaxshi', avto: { webhook: 'joyida', menyu: 'joyida', buyruqlar: 'joyida' } });
    expect(t.set).toEqual([]);
  });
  it('MONITOR_EGASI_ID sozlanmagan bo‘lsa ham bot o‘zi sozlanadi (faqat egasiga xabar yo‘q)', async () => {
    const t = telegram({});
    const r = await monitor({ ...ENV, MONITOR_EGASI_ID: '' });
    expect(r.status).toBe(200);
    const j = await r.json() as { bot: string; avto: Record<string, string> };
    expect(j.avto).toEqual({ webhook: 'ornatildi', menyu: 'ornatildi', buyruqlar: 'ornatildi' });
    expect(t.set.map((x) => x.metod)).toContain('setWebhook');
    expect(t.yuborilgan).toEqual([]);
  });
  it('egasisiz va muammo qolsa — xabar yuborilmaydi, egasi:false', async () => {
    const t = telegram({});
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = String(url);
      if (!u.includes('api.telegram.org')) return Response.json({ ok: true });
      if (u.endsWith('getWebhookInfo')) return Response.json({ ok: true, result: { url: 'https://boshqa.uz/x', allowed_updates: [] } });
      if (u.endsWith('sendMessage')) { t.yuborilgan.push('x'); return Response.json({ ok: true, result: {} }); }
      return Response.json({ ok: false, error_code: 400, description: 'rad' });
    }));
    const j = await (await monitor({ ...ENV, MONITOR_EGASI_ID: '' })).json() as Record<string, unknown>;
    expect(j).toMatchObject({ ok: true, telegram: false, egasi: false });
    expect(t.yuborilgan).toEqual([]);
  });
});
