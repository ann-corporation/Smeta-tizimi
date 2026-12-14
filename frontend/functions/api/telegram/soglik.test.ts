import { afterEach, describe, expect, it, vi } from 'vitest';
import { NAVBAT_OGOH, NAVBAT_XATO, soglikXabari, webhookSoglikBaho, yangiOgohmi } from '../../_shared/telegram-soglik';
import { qaytaKutish, tgApi } from '../../_shared/telegram';
import { kichikSuhbat } from '../../_shared/telegram-sifat';
import { BOT_UPDATELARI, BUYRUQLAR } from './index';
import { haftalikMatn, onRequestPost as monitorPost } from './monitor';
import { azolikTuri, guruhgaQaratilgan, updateIshla, updateKuzatib } from './webhook';

const URL0 = 'https://qurai.uz/api/telegram/webhook';
const HOZIR = 1_800_000_000;
const OK = { token: true, sir: true, hozirSek: HOZIR };
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('webhook sog‘ligi (sof baho)', () => {
  it('hammasi joyida → yaxshi, xabar yo‘q', () => {
    const n = webhookSoglikBaho({ url: URL0, pending_update_count: 0 }, URL0, OK);
    expect(n).toEqual({ holat: 'yaxshi', muammolar: [] });
    expect(soglikXabari(n)).toBeNull();
  });
  it('URL o‘rnatilmagan / boshqa manzil → xato (oxiridagi «/» farqi xato emas)', () => {
    expect(webhookSoglikBaho({ url: '' }, URL0, OK).muammolar.map((m) => m.kod)).toEqual(['URL_YOQ']);
    expect(webhookSoglikBaho({ url: 'https://smeta-tizimi.pages.dev/api/telegram/webhook' }, URL0, OK).muammolar.map((m) => m.kod)).toEqual(['URL_BOSHQA']);
    expect(webhookSoglikBaho({ url: URL0 + '/' }, URL0, OK).holat).toBe('yaxshi');
  });
  it('yangi yetkazish xatosi xato, eski (3 soatdan oldin) — tarix', () => {
    const yangi = webhookSoglikBaho({ url: URL0, last_error_date: HOZIR - 600, last_error_message: 'Wrong response from the webhook: 403 Forbidden' }, URL0, OK);
    expect(yangi.holat).toBe('xato');
    expect(yangi.muammolar[0]).toMatchObject({ kod: 'OXIRGI_XATO' });
    expect(yangi.muammolar[0].matn).toContain('10 daqiqa');
    expect(webhookSoglikBaho({ url: URL0, last_error_date: HOZIR - 4 * 3600, last_error_message: 'x' }, URL0, OK).holat).toBe('yaxshi');
  });
  it('navbat: chegaradan oshsa ogoh, juda ko‘p bo‘lsa xato', () => {
    expect(webhookSoglikBaho({ url: URL0, pending_update_count: NAVBAT_OGOH - 1 }, URL0, OK).holat).toBe('yaxshi');
    expect(webhookSoglikBaho({ url: URL0, pending_update_count: NAVBAT_OGOH }, URL0, OK).holat).toBe('ogoh');
    expect(webhookSoglikBaho({ url: URL0, pending_update_count: NAVBAT_XATO }, URL0, OK).holat).toBe('xato');
  });
  it('token / sir / info yo‘q → xato; tarjima tilida', () => {
    expect(webhookSoglikBaho(null, URL0, { token: false, sir: true }).muammolar.map((m) => m.kod)).toEqual(['TOKEN_YOQ']);
    expect(webhookSoglikBaho(null, URL0, { token: true, sir: false }).muammolar.map((m) => m.kod)).toEqual(['SIR_YOQ', 'INFO_OLINMADI']);
    expect(webhookSoglikBaho({ url: '' }, URL0, { ...OK, til: 'ru' }).muammolar[0].matn).toContain('Вебхук не установлен');
  });
  it('egasiga xabar: sarlavha + muammolar; imzo kodlardan', () => {
    const x = soglikXabari(webhookSoglikBaho({ url: '', pending_update_count: 30 }, URL0, OK));
    expect(x?.matn).toContain('webhook ishlamayapti');
    expect(x?.imzo).toBe('NAVBAT_KOP,URL_YOQ');
  });
  it('bir xil ogohlantirish 6 soat ichida qayta yuborilmaydi', async () => {
    const t = 1_000_000;
    expect(await yangiOgohmi('SINOV_A', 60, t)).toBe(true);
    expect(await yangiOgohmi('SINOV_A', 60, t + 1000)).toBe(false);
    expect(await yangiOgohmi('SINOV_A', 60, t + 61_000)).toBe(true);
  });
});

const KALIT = 'k'.repeat(30);
const ENV = { BILDIRISHNOMA_CRON_KALIT: KALIT, SUPABASE_URL: 'https://p.supabase.co', SUPABASE_KEY: 's', MONITOR_EGASI_ID: '1',
  TELEGRAM_BOT_TOKEN: '123456:' + 'a'.repeat(30), TELEGRAM_WEBHOOK_SECRET: 's'.repeat(20), TELEGRAM_SAYT_URL: 'https://qurai.uz', TG_KANAL: '@qurai_uz' };
const post = (body: unknown, env: Record<string, unknown> = ENV) => monitorPost({
  request: new Request('https://x/api/telegram/monitor', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Cron-Kalit': KALIT }, body: JSON.stringify(body) }), env,
} as never);
function tarmoq(info: Record<string, unknown>) {
  const yuborilgan: string[] = []; const metodlar: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('t2_telegram_manzil_v1')) return Response.json({ ok: true, yuborish: true, chat_id: 555 });
    if (u.includes('t2_telegram_statistika_v1')) return Response.json({ ok: true, ulangan: 2, update_24s: 0, miniapp_24s: 0 });
    if (u.includes('api.telegram.org')) {
      const metod = u.split('/').pop() ?? '';
      metodlar.push(metod);
      if (metod === 'getWebhookInfo') return Response.json({ ok: true, result: info });
      if (metod === 'getChat') return Response.json({ ok: true, result: { id: -1001, type: 'channel', title: 'QURAI' } });
      if (metod === 'getChatMemberCount') return Response.json({ ok: true, result: 41 });
      if (metod === 'getMe') return Response.json({ ok: true, result: { id: 9 } });
      if (metod === 'sendMessage') { yuborilgan.push(String(JSON.parse(String(init?.body)).text)); return Response.json({ ok: true, result: {} }); }
      return Response.json({ ok: true, result: {} });
    }
    return Response.json({ ok: true });
  }));
  return { yuborilgan, metodlar };
}

describe('monitor { bot:true }', () => {
  it('webhook joyida → xabar yo‘q', async () => {
    const t = tarmoq({ url: 'https://qurai.uz/api/telegram/webhook', pending_update_count: 0 });
    expect(await (await post({ bot: true })).json()).toMatchObject({ ok: true, bot: 'yaxshi' });
    expect(t.yuborilgan).toEqual([]);
  });
  it('webhook boshqa manzilda → avval avtomatik qayta o‘rnatiladi; tuzalmasa egasiga bir marta xabar, keyingi tekshiruvda takror yo‘q', async () => {
    const t = tarmoq({ url: 'https://eski.example/api/telegram/webhook', pending_update_count: 5, last_error_date: Math.floor(Date.now() / 1000) - 60, last_error_message: 'Connection timed out' });
    const j1 = await (await post({ bot: true })).json() as { bot: string; kodlar: string[]; yuborildi: boolean };
    expect(j1).toMatchObject({ bot: 'xato', yuborildi: true });
    expect(j1.kodlar).toEqual(['URL_BOSHQA', 'OXIRGI_XATO']);
    expect(t.yuborilgan[0]).toContain('boshqa manzilga');
    expect(JSON.stringify(j1)).not.toContain('eski.example');   // javobda URL/matn yo'q
    expect(await (await post({ bot: true })).json()).toMatchObject({ takror: true, telegram: false });
    expect(t.yuborilgan).toHaveLength(1);
    expect(t.metodlar).toContain('setWebhook');   // o'rnatish urinildi (soxta tarmoqda URL o'zgarmaydi → ogohlantirish qoladi)
  });
});

describe('monitor { haftalik:true }', () => {
  it('haftalikMatn: noma‘lum — «—» (0 emas), jim bot haqida maslahat', () => {
    const m = haftalikMatn({ bot: { ulangan: 2, update_24s: 0, miniapp_24s: null }, kanal: { azolar: 41 }, guruh: null,
      ig: { postlar: [{ qamrov: 10, yoqtirish: 2, izoh: null }, { qamrov: 5, yoqtirish: 1, izoh: null }] }, fb: { xato: 'TOKEN' }, webhook: 'joyida' });
    expect(m).toContain('ulangan 2');
    expect(m).toContain('Mini App —');
    expect(m).toContain('kanal a‘zolari 41, guruh a‘zolari —');
    expect(m).toContain('qamrov 15, yoqtirish 3, izoh —');
    expect(m).toContain('Facebook: o‘qib bo‘lmadi (TOKEN)');
    expect(m).toContain('hech kim yozmadi');
  });
  it('egasiga bitta hisobot yuboriladi; kanalga hech narsa chiqmaydi', async () => {
    const t = tarmoq({ url: 'https://qurai.uz/api/telegram/webhook' });
    expect(await (await post({ haftalik: true })).json()).toMatchObject({ ok: true, haftalik: true, yuborildi: true });
    expect(t.yuborilgan).toHaveLength(1);
    expect(t.yuborilgan[0]).toContain('QURAI haftalik hisobot');
    expect(t.metodlar.filter((m) => m === 'sendMessage')).toHaveLength(1);
  });
});

describe('Telegram API: 429 chegarasi', () => {
  it('qaytaKutish: qisqa retry_after — kutiladi, uzog‘i — yo‘q', () => {
    expect(qaytaKutish(429, { parameters: { retry_after: 1 } })).toBe(1);
    expect(qaytaKutish(200, { error_code: 429, parameters: { retry_after: 0 } })).toBe(0.2);
    expect(qaytaKutish(429, { parameters: { retry_after: 30 } })).toBeNull();
    expect(qaytaKutish(400, { parameters: { retry_after: 1 } })).toBeNull();
  });
  it('tgApi 429 dan keyin bir marta qayta urinadi', async () => {
    vi.useFakeTimers();
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => (++n === 1
      ? Response.json({ ok: false, error_code: 429, description: 'Too Many Requests', parameters: { retry_after: 1 } }, { status: 429 })
      : Response.json({ ok: true, result: { message_id: 1 } }))));
    const p = tgApi({ TELEGRAM_BOT_TOKEN: '123456:' + 'a'.repeat(30) } as never, 'sendMessage', { chat_id: 1, text: 'x' });
    await vi.advanceTimersByTimeAsync(1100);
    expect(await p).toMatchObject({ ok: true });
    expect(n).toBe(2);
    vi.useRealTimers();
  });
});

describe('bot: bepul qisqa suhbat, guruh, a‘zolik', () => {
  it('kichikSuhbat: salom/rahmat/xayr tanilaydi, ish matni — yo‘q', () => {
    expect(kichikSuhbat('Assalomu alaykum!')).toBe('salom');
    expect(kichikSuhbat('salom')).toBe('salom');
    expect(kichikSuhbat('Rahmat')).toBe('rahmat');
    expect(kichikSuhbat('спасибо!')).toBe('rahmat');
    expect(kichikSuhbat('xayr')).toBe('xayr');
    expect(kichikSuhbat('salom, 240 obyektda beton quyildi')).toBeNull();
    expect(kichikSuhbat('qoldiq sement')).toBeNull();
  });
  it('guruhgaQaratilgan: faqat /savol, /start, /yordam yoki @bot eslatmasi', () => {
    expect(guruhgaQaratilgan('/savol', 'qur_uz_bot')).toBe(true);
    expect(guruhgaQaratilgan('/savol@qur_uz_bot narx qancha', 'qur_uz_bot')).toBe(true);
    expect(guruhgaQaratilgan('/savol@boshqa_bot', 'qur_uz_bot')).toBe(false);
    expect(guruhgaQaratilgan('@Qur_Uz_Bot bu nima?', 'qur_uz_bot')).toBe(true);
    expect(guruhgaQaratilgan('/men', 'qur_uz_bot')).toBe(false);
    expect(guruhgaQaratilgan('bugun ish bo‘ldimi', 'qur_uz_bot')).toBe(false);
  });
  it('azolikTuri: bloklash, guruhga qo‘shish/chiqarish, admin', () => {
    expect(azolikTuri({ chat: { type: 'private' }, old_chat_member: { status: 'member' }, new_chat_member: { status: 'kicked' } })).toBe('blok');
    expect(azolikTuri({ chat: { type: 'private' }, old_chat_member: { status: 'kicked' }, new_chat_member: { status: 'member' } })).toBe('blokdan_chiqdi');
    expect(azolikTuri({ chat: { type: 'supergroup' }, old_chat_member: { status: 'left' }, new_chat_member: { status: 'member' } })).toBe('qoshildi');
    expect(azolikTuri({ chat: { type: 'channel' }, old_chat_member: { status: 'administrator' }, new_chat_member: { status: 'left' } })).toBe('chiqarildi');
    expect(azolikTuri({ chat: { type: 'group' }, old_chat_member: { status: 'member' }, new_chat_member: { status: 'administrator' } })).toBe('admin');
  });
  it('guruhdagi /savol — bepul javob (hisob ma‘lumotisiz), guruhdagi oddiy suhbat — e‘tiborsiz', async () => {
    const t = tarmoq({});
    const upd = (text: string, id: number) => ({ update_id: id, message: { message_id: 3, text, chat: { id: -100500, type: 'supergroup' }, from: { id: 77 } } });
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('t2_telegram_update_qabul_v1')) return Response.json({ ok: true, yangi: true });
      if (u.includes('sendMessage')) { t.yuborilgan.push(String(JSON.parse(String(init?.body)).text)); return Response.json({ ok: true, result: {} }); }
      return Response.json({ ok: true });
    }));
    expect(await updateIshla(ENV as never, upd('/savol', 9001))).toBe('guruh_javob');
    expect(t.yuborilgan[0]).toContain('QURAI');
    expect(await updateIshla(ENV as never, upd('bugun yomg‘ir', 9002))).toBe('etibor_yoq');
    expect(t.yuborilgan).toHaveLength(1);
  });
  it('bot guruhga qo‘shilsa egasiga xabar ketadi', async () => {
    const t = tarmoq({});
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('t2_telegram_update_qabul_v1')) return Response.json({ ok: true, yangi: true });
      if (u.includes('t2_telegram_manzil_v1')) return Response.json({ ok: true, yuborish: true, chat_id: 555 });
      if (u.includes('sendMessage')) { t.yuborilgan.push(String(JSON.parse(String(init?.body)).text)); return Response.json({ ok: true, result: {} }); }
      return Response.json({ ok: true });
    }));
    const r = await updateIshla(ENV as never, { update_id: 9100, my_chat_member: { chat: { id: -1009, type: 'supergroup', title: 'QURAI guruh' }, from: { id: 77 }, old_chat_member: { status: 'left' }, new_chat_member: { status: 'member' } } });
    expect(r).toBe('azolik:qoshildi');
    expect(t.yuborilgan[0]).toContain('QURAI guruh');
  });
  it('fondagi istisno jim yo‘qolmaydi: tuzilgan log (matnsiz)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('maxfiy matn'); }));
    // tgRpc tarmoq xatosini o'zi ushlaydi → 'baza_xato' (ogohlantirish logi); istisno bo'lsa — 'istisno'.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = await updateKuzatib(ENV as never, { update_id: 9200, message: { text: 'salom', chat: { id: 1, type: 'private' }, from: { id: 1 } } });
    expect(['baza_xato', 'istisno']).toContain(r);
    const yozuv = [...log.mock.calls, ...warn.mock.calls].map((c) => String(c[0])).join('\n');
    expect(yozuv).toContain('tg_webhook');
    expect(yozuv).not.toContain('maxfiy matn');
    expect(yozuv).not.toContain('salom');
  });
});

describe('bot menyusi va update turlari', () => {
  it('menyu kundalik amallarni o‘z ichiga oladi; Telegram cheklovlari (≤ 100 buyruq, tavsif 3..256)', () => {
    const nomlar = BUYRUQLAR.uz.map((b) => b.command);
    for (const k of ['menyu', 'fakt', 'tasdiqlar', 'topshiriq', 'yuklash']) expect(nomlar).toContain(k);
    expect(nomlar.length).toBeLessThanOrEqual(100);
    for (const b of BUYRUQLAR.uz) { expect(b.command).toMatch(/^[a-z0-9_]{1,32}$/); expect(b.description.length).toBeGreaterThanOrEqual(3); expect(b.description.length).toBeLessThanOrEqual(256); }
  });
  it('webhook o‘rnatilganda bot a‘zoligi (my_chat_member) ham qabul qilinadi', () => {
    expect(BOT_UPDATELARI).toEqual(['message', 'callback_query', 'my_chat_member']);
  });
});
