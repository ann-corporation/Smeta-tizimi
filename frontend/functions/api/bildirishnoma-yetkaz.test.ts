import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost, PARTIYA, PUSH_PARTIYA } from './bildirishnoma-yetkaz';

const KALIT = 'k'.repeat(32);
const TOKEN = '123456:' + 'A'.repeat(30);
const env = (o: Record<string, unknown> = {}) => ({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc', BILDIRISHNOMA_CRON_KALIT: KALIT, TELEGRAM_BOT_TOKEN: TOKEN, ...o });
const post = (e = env(), kalit: string | null = KALIT) =>
  onRequestPost({ request: new Request('https://t/api/bildirishnoma-yetkaz', { method: 'POST', headers: kalit === null ? {} : { 'X-Cron-Kalit': kalit } }), env: e } as never);
const json = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe('/api/bildirishnoma-yetkaz', () => {
  it('kalit sozlanmagan yoki qisqa — 503, hech narsa chaqirilmaydi (fail closed)', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect((await post(env({ BILDIRISHNOMA_CRON_KALIT: undefined }))).status).toBe(503);
    expect((await post(env({ BILDIRISHNOMA_CRON_KALIT: 'qisqa' }), 'qisqa')).status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });
  it('noto‘g‘ri yoki yo‘q kalit — 403', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect((await post(env(), 'x'.repeat(32))).status).toBe(403);
    expect((await post(env(), null)).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });
  it('bot tokeni yo‘q — navbat olinmaydi', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const r = await post(env({ TELEGRAM_BOT_TOKEN: undefined }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, telegram: false, olindi: 0 });
    expect(f).not.toHaveBeenCalled();
  });
  it('navbat → yuborish → natija; matn/token javobga chiqmaydi', async () => {
    const natijaYuki: unknown[] = [];
    const f = vi.fn(async (u: string, init?: RequestInit) => {
      const url = String(u);
      if (url.endsWith('/rpc/t2_bildirishnoma_tg_navbat_v1')) return json({ ok: true, navbatga: 2, qatorlar: [
        { id: 1, foydalanuvchi_id: 7, mavzu: 'hujjat.muddat_otdi', parametrlar: { xat_id: 3, muddat: '2026-11-04' }, urinish: 1 },
        { id: 2, foydalanuvchi_id: 8, mavzu: 'hujjat.tasdiqlandi', parametrlar: { zanjir_id: 4 }, urinish: 1 }] });
      if (url.endsWith('/rpc/t2_telegram_manzil_v1')) {
        const b = JSON.parse(String(init?.body));
        expect(b.p_tur).toBe('topshiriq');
        return json(b.p_foydalanuvchi_id === 7 ? { ok: true, yuborish: true, chat_id: 555, til: 'uz' } : { ok: true, yuborish: false });
      }
      if (url.startsWith('https://api.telegram.org/')) {
        const b = JSON.parse(String(init?.body));
        expect(b.chat_id).toBe(555);
        expect(b.text).toBe('Hujjat muddati o‘tib ketdi\nMuddat: 04.11.2026');
        // «Ko'rish» — Mini App chuqur havola (V2); tashqi url tugma emas.
        expect(b.reply_markup.inline_keyboard[0][0].web_app.url).toBe('https://qurai.uz/tg?to=' + encodeURIComponent('/admin/hujjat-aylanish?xat=3'));
        return json({ ok: true, result: {} });
      }
      if (url.endsWith('/rpc/t2_bildirishnoma_tg_natija_v1')) { natijaYuki.push(JSON.parse(String(init?.body))); return json({ ok: true, yangilandi: 2 }); }
      return json({ ok: false });
    });
    vi.stubGlobal('fetch', f);
    const r = await post();
    const d = await r.json() as Record<string, unknown>;
    expect(r.status).toBe(200);
    expect(d).toMatchObject({ ok: true, telegram: true, olindi: 2, yozildi: 2, yuborildi: 1, otkazildi: 1, xato: 0, nomalum: 0 });
    expect(natijaYuki).toEqual([{ p_natijalar: [{ id: 1, holat: 'yuborildi' }, { id: 2, holat: 'otkazildi', xato: 'ULANMAGAN_YOKI_ROZI_EMAS' }], p_max_urinish: 3 }]);
    expect(JSON.stringify(d)).not.toContain(TOKEN);
    expect(JSON.stringify(d)).not.toContain('muddati');
  });
  it('to‘la partiya, har biri alohida odamga: tashqi so‘rovlar Cloudflare chegarasidan (50) oshmaydi', async () => {
    const f = vi.fn(async (u: string, init?: RequestInit) => {
      const url = String(u);
      if (url.endsWith('/rpc/t2_bildirishnoma_tg_navbat_v1')) {
        const { p_limit } = JSON.parse(String(init?.body)) as { p_limit: number };
        return json({ ok: true, navbatga: 90, qatorlar: Array.from({ length: p_limit }, (_, i) => ({ id: i + 1, foydalanuvchi_id: i + 1, mavzu: 'hujjat.tasdiqlandi', parametrlar: { zanjir_id: 4 }, urinish: 1 })) });
      }
      if (url.endsWith('/rpc/t2_telegram_manzil_v1')) return json({ ok: true, yuborish: true, chat_id: 555, til: 'uz' });
      if (url.startsWith('https://api.telegram.org/')) return json({ ok: true, result: {} });
      if (url.endsWith('/rpc/t2_bildirishnoma_tg_natija_v1')) return json({ ok: true, yangilandi: PARTIYA });
      return json({ ok: false });
    });
    vi.stubGlobal('fetch', f);
    expect(await (await post()).json()).toMatchObject({ yuborildi: PARTIYA, yozildi: PARTIYA });
    // Ustiga chipta (1) va push: navbat, sozlama, Google tokeni, natija (4) + har qurilmaga bittadan.
    expect(f.mock.calls.length + 1 + 4 + PUSH_PARTIYA).toBeLessThanOrEqual(50);
  });
  it('navbat RPC xatosi — 502, Telegram chaqirilmaydi', async () => {
    const f = vi.fn(async () => new Response('x', { status: 500 })); vi.stubGlobal('fetch', f);
    expect((await post()).status).toBe(502);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('bo‘sh navbat — natija RPC chaqirilmaydi', async () => {
    const f = vi.fn(async () => json({ ok: true, qatorlar: [] })); vi.stubGlobal('fetch', f);
    expect(await (await post()).json()).toMatchObject({ ok: true, olindi: 0 });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('FCM sozlangan: push partiyasi alohida navbatdan; Telegram yo‘q bo‘lsa ham ishlaydi, token/matn javobga chiqmaydi', async () => {
    const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
    const bytes = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey) as ArrayBuffer); let bin = ''; for (const x of bytes) bin += String.fromCharCode(x);
    const PEM = `-----BEGIN PRIVATE KEY-----\n${btoa(bin)}\n-----END PRIVATE KEY-----`;
    const QT = 'q'.repeat(32); const natijaYuki: unknown[] = [];
    const f = vi.fn(async (u: string, init?: RequestInit) => {
      const url = String(u);
      if (url.endsWith('/rpc/t2_bildirishnoma_push_navbat_v1')) return json({ ok: true, qatorlar: [{ id: 9, foydalanuvchi_id: 7, mavzu: 'chizma.qaror', parametrlar: {}, urinish: 1, qurilmalar: [{ token: QT, til: 'en' }] }] });
      if (url.startsWith('https://oauth2.googleapis.com/')) return json({ access_token: 'AT', expires_in: 3600 });
      if (url.startsWith('https://fcm.googleapis.com/')) { expect(JSON.parse(String(init?.body)).message.notification.title).toBe('A decision on the drawing revision arrived'); return json({}); }
      if (url.endsWith('/rpc/t2_bildirishnoma_push_natija_v1')) { natijaYuki.push(JSON.parse(String(init?.body))); return json({ ok: true, yangilandi: 1 }); }
      return json({ ok: false });
    });
    vi.stubGlobal('fetch', f);
    const r = await post(env({ TELEGRAM_BOT_TOKEN: undefined, FCM_PROJECT_ID: 'p', FCM_CLIENT_EMAIL: 'svc@p.iam.gserviceaccount.com', FCM_PRIVATE_KEY: PEM }));
    const d = await r.json() as Record<string, unknown>;
    expect(r.status).toBe(200);
    expect(d).toMatchObject({ ok: true, push: true, push_olindi: 1, push_yozildi: 1, push_yuborildi: 1 });
    expect(natijaYuki).toEqual([{ p_natijalar: [{ id: 9, holat: 'yuborildi' }], p_max_urinish: 3 }]);
    expect(JSON.stringify(d)).not.toContain(QT);
    expect(f.mock.calls.some((c) => String(c[0]).includes('/rpc/t2_bildirishnoma_tg_navbat_v1'))).toBe(false);
  });
});

describe('baza turtkisi: bir martalik chipta', () => {
  const CHIPTA = 'ab'.repeat(32);
  const chiptaBilan = (chipta: string, e = env()) =>
    onRequestPost({ request: new Request('https://t/api/bildirishnoma-yetkaz', { method: 'POST', headers: { 'X-Yetkaz-Chipta': chipta } }), env: e } as never);
  const baza = (chiptaOk: boolean) => vi.fn(async (u: string) => {
    if (String(u).endsWith('/rpc/t2_bildirishnoma_chipta_ol_v1')) return json({ ok: chiptaOk });
    if (String(u).endsWith('/rpc/t2_bildirishnoma_tg_navbat_v1')) return json({ ok: true, navbatga: 0, qatorlar: [] });
    return json({ ok: false });
  });
  it('yaroqli chipta: navbat ishlanadi, GitHub siri sozlanmagan bo‘lsa ham', async () => {
    for (const e of [env(), env({ BILDIRISHNOMA_CRON_KALIT: undefined })]) {
      const f = baza(true); vi.stubGlobal('fetch', f);
      const r = await chiptaBilan(CHIPTA, e);
      expect(r.status).toBe(200);
      expect(f.mock.calls.map((c) => String(c[0]).split('/').pop())).toEqual(['t2_bildirishnoma_chipta_ol_v1', 't2_bildirishnoma_tg_navbat_v1']);
    }
  });
  it('baza rad etgan (ishlatilgan, eskirgan) chipta: 403, navbatga tegilmaydi', async () => {
    const f = baza(false); vi.stubGlobal('fetch', f);
    expect((await chiptaBilan(CHIPTA)).status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('shakli noto‘g‘ri chipta: 403, bazaga ham borilmaydi', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    for (const c of ['x', 'AB'.repeat(32), 'ab'.repeat(33)]) expect((await chiptaBilan(c)).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });
});
