import { afterEach, describe, expect, it, vi } from 'vitest';
import { emailHtml, emailMatn, faollikNudgeYubor, ochirImzo, ochirImzoTogri, telegramMatn, tilTanla, xabarYasa, type NudgeEnv, type NudgeQadam } from './faollik-nudge';
import { onRequestGet } from '../api/faollik-ochir';

const TOKEN = '123456:' + 'A'.repeat(30);
const env = (o: Partial<NudgeEnv> = {}): NudgeEnv => ({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc', SESSIYA_KALIT: 's'.repeat(32), TELEGRAM_BOT_TOKEN: TOKEN,
  RESEND_API_KEY: 're_test', EMAIL_FROM: 'QURAI <xabar@qurai.uz>', FAOLLIK_ESLATMA: '1', ...o });
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status });
afterEach(() => vi.unstubAllGlobals());

const QADAMLAR: NudgeQadam[] = ['obyekt', 'smeta', 'f2', 'taklif'];

describe('matnlar', () => {
  it('har qadam uchun uz va ru matn, havola va o‘chirish havolasi bor', async () => {
    for (const q of QADAMLAR) for (const til of ['uz', 'ru']) {
      const x = await xabarYasa(env(), { qadam: q, til, foydalanuvchi_id: 7 });
      expect(x.sarlavha.startsWith('QURAI')).toBe(true);
      expect(x.matn.length).toBeGreaterThan(30);
      expect(x.havola.startsWith('https://')).toBe(true);
      expect(x.ochir).toMatch(/\/api\/faollik-ochir\?u=7&k=[0-9a-f]{32}$/);
      expect(telegramMatn(x)).toContain(x.ochir as string);
      expect(emailMatn(x)).toContain(x.ochir as string);
      expect(emailHtml(x)).toContain('href="' + (x.ochir as string).replace('&', '&amp;'));
    }
    const uz = await xabarYasa(env(), { qadam: 'obyekt', til: 'uz', foydalanuvchi_id: 1 });
    const ru = await xabarYasa(env(), { qadam: 'obyekt', til: 'ru', foydalanuvchi_id: 1 });
    expect(uz.matn).not.toBe(ru.matn);
    expect(ru.matn).toMatch(/[а-я]/i);
  });
  it('til: ru -> ru, qolgani (en, bo‘sh, null) -> uz', () => {
    expect(tilTanla('ru')).toBe('ru'); expect(tilTanla('ru-RU')).toBe('ru');
    expect(tilTanla('en')).toBe('uz'); expect(tilTanla(null)).toBe('uz'); expect(tilTanla('')).toBe('uz');
  });
  it('namuna obyekt va tokensiz qoralama matnda aytiladi (xarajatsiz boshlash)', async () => {
    const x = await xabarYasa(env(), { qadam: 'obyekt', til: 'uz', foydalanuvchi_id: 1 });
    expect(x.matn).toContain('namuna'); expect(x.matn).toContain('token yechilmaydi');
  });
});

describe('o‘chirish imzosi', () => {
  it('to‘g‘ri imzo o‘tadi; boshqa foydalanuvchi, buzilgan yoki sirsiz — yo‘q', async () => {
    const e = env(); const k = await ochirImzo(e, 5);
    expect(k).toMatch(/^[0-9a-f]{32}$/);
    expect(await ochirImzoTogri(e, 5, k as string)).toBe(true);
    expect(await ochirImzoTogri(e, 6, k as string)).toBe(false);
    expect(await ochirImzoTogri(e, 5, (k as string).replace(/.$/, 'x'))).toBe(false);
    expect(await ochirImzoTogri(env({ SESSIYA_KALIT: undefined }), 5, k as string)).toBe(false);
    expect(await ochirImzoTogri(e, 0, k as string)).toBe(false);
  });
  it('/api/faollik-ochir: imzo to‘g‘ri -> RPC chaqiriladi; noto‘g‘ri -> 400 va RPC chaqirilmaydi', async () => {
    const e = env(); const k = await ochirImzo(e, 9);
    const f = vi.fn(async () => json({ ok: true })); vi.stubGlobal('fetch', f);
    const get = (u: string) => onRequestGet({ request: new Request(u), env: e } as never) as Promise<Response>;
    expect((await get('https://t/api/faollik-ochir?u=9&k=' + 'f'.repeat(32))).status).toBe(400);
    expect((await get('https://t/api/faollik-ochir?u=9')).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    const r = await get(`https://t/api/faollik-ochir?u=9&k=${k}`);
    expect(r.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(1);
    expect(String((f.mock.calls[0] as unknown[])[0])).toMatch(/rpc\/t2_faollik_nudge_ochir_v1$/);
    expect(JSON.parse(String(((f.mock.calls[0] as unknown[])[1] as RequestInit).body))).toEqual({ p_foydalanuvchi_id: 9 });
  });
});

describe('faollikNudgeYubor', () => {
  const navbat = [
    { id: 1, foydalanuvchi_id: 7, kompaniya_id: 3, qadam: 'obyekt', kun: 1, kanal: 'telegram', chat_id: 555, email: null, til: 'ru' },
    { id: 2, foydalanuvchi_id: 8, kompaniya_id: 4, qadam: 'f2', kun: 3, kanal: 'email', chat_id: null, email: 'a@b.uz', til: 'uz' },
    { id: 3, foydalanuvchi_id: 9, kompaniya_id: 5, qadam: 'taklif', kun: 1, kanal: 'email', chat_id: null, email: 'x@y.uz', til: 'uz' },
  ];
  function stub(resendOk = (to: string) => to !== 'x@y.uz') {
    const natija: unknown[] = []; const tg: Record<string, unknown>[] = []; const mail: Record<string, unknown>[] = [];
    const f = vi.fn(async (u: string, init?: RequestInit) => {
      const url = String(u); const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (url.endsWith('/rpc/t2_faollik_nudge_navbat_v1')) return json({ ok: true, qatorlar: navbat });
      if (url.endsWith('/rpc/t2_faollik_nudge_natija_v1')) { natija.push(body); return json({ ok: true, yangilandi: 3 }); }
      if (url.startsWith('https://api.telegram.org/')) { tg.push(body); return json({ ok: true, result: {} }); }
      if (url === 'https://api.resend.com/emails') { mail.push({ ...body, auth: (init?.headers as Record<string, string>).Authorization }); return json({ id: 'm' }, resendOk(body.to[0]) ? 200 : 422); }
      return json({ ok: false }, 404);
    });
    vi.stubGlobal('fetch', f);
    return { f, natija, tg, mail };
  }

  it('telegram -> sendMessage (ru), email -> Resend (EMAIL_FROM, o‘chirish havolasi, List-Unsubscribe); natija yoziladi, xato sanaladi', async () => {
    const s = stub();
    const h = await faollikNudgeYubor(env());
    expect(h).toEqual({ olindi: 3, yuborildi: 2, xato: 1 });
    expect(s.tg).toHaveLength(1);
    expect(s.tg[0].chat_id).toBe(555);
    expect(String(s.tg[0].text)).toContain('QURAI: создайте первый объект');
    expect(String(s.tg[0].text)).toMatch(/faollik-ochir\?u=7&k=/);
    expect(s.mail).toHaveLength(2);
    expect(s.mail[0]).toMatchObject({ from: 'QURAI <xabar@qurai.uz>', to: ['a@b.uz'], subject: 'QURAI: birinchi F-2 ni tayyorlang', auth: 'Bearer re_test' });
    expect(String(s.mail[0].html)).toContain('faollik-ochir?u=8&amp;k=');
    expect((s.mail[0].headers as Record<string, string>)['List-Unsubscribe']).toMatch(/^<https:\/\/.+faollik-ochir\?u=8&k=[0-9a-f]{32}>$/);
    expect(s.natija).toEqual([{ p_natijalar: [{ id: 1, holat: 'yuborildi' }, { id: 2, holat: 'yuborildi' }, { id: 3, holat: 'xato' }] }]);
  });
  it('bayroq yo‘q — null; kanallar sozlanmagan — kuzatiladigan xato kodi; hech narsa chaqirilmaydi', async () => {
    const s = stub();
    expect(await faollikNudgeYubor(env({ FAOLLIK_ESLATMA: undefined }))).toBeNull();
    expect(await faollikNudgeYubor(env({ TELEGRAM_BOT_TOKEN: undefined, RESEND_API_KEY: undefined }))).toEqual({ xato: 'kanal_yoq' });
    expect(s.f).not.toHaveBeenCalled();
  });
  it('email sozlanmagan bo‘lsa Telegram baribir ketadi; email qatori xato bo‘ladi, so‘rov yuborilmaydi', async () => {
    const s = stub();
    const h = await faollikNudgeYubor(env({ RESEND_API_KEY: undefined }));
    expect(h).toEqual({ olindi: 3, yuborildi: 1, xato: 2 });
    expect(s.mail).toHaveLength(0);
  });
  it('navbat RPC xatosi — jim emas: HTTP holat + PostgREST kodi (sxema keshida yo‘q), yuborish yo‘q', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function', hint: 'sir-kalit-x' }), { status: 404 })); vi.stubGlobal('fetch', f);
    const h = await faollikNudgeYubor(env());
    expect(h).toEqual({ xato: 'navbat_404_PGRST202' });
    expect(JSON.stringify(h)).not.toMatch(/sir-kalit|Could not/);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('navbat RPC: kodsiz 500, noto‘g‘ri javob, tarmoq xatosi, sozlanmagan baza - har biri o‘z kodi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 500 })));
    expect(await faollikNudgeYubor(env())).toEqual({ xato: 'navbat_500' });
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: false })));
    expect(await faollikNudgeYubor(env())).toEqual({ xato: 'navbat_javob' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('tarmoq-sir'); }));
    expect(await faollikNudgeYubor(env())).toEqual({ xato: 'navbat_tarmoq' });
    expect(await faollikNudgeYubor(env({ SUPABASE_KEY: undefined }))).toEqual({ xato: 'navbat_sozlanmagan' });
  });  it('bo‘sh navbat — natija RPC chaqirilmaydi', async () => {
    const f = vi.fn(async () => json({ ok: true, qatorlar: [] })); vi.stubGlobal('fetch', f);
    expect(await faollikNudgeYubor(env())).toEqual({ olindi: 0, yuborildi: 0, xato: 0 });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('javobda matn/email/chat_id yo‘q — faqat sonlar', async () => {
    stub();
    expect(Object.keys((await faollikNudgeYubor(env())) as object).sort()).toEqual(['olindi', 'xato', 'yuborildi']);
  });
});
