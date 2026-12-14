/** F6 botlar fon ishi: kalit, partiya, suhbatga/Telegramga yetkazish, idempotent klient_id. Haqiqiy tarmoq/Telegram YO'Q: fetch va SUHBAT soxta. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BOT_KATALOG, botDmId, botIdmi, botKlientId, botProfillari } from '../../_shared/bot-katalog';
import { BOT_PARTIYA, onRequestPost, suhbatgaYubor } from './botlar';

const KALIT = 'k'.repeat(32);
const BAZA = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key', BILDIRISHNOMA_CRON_KALIT: KALIT, TELEGRAM_BOT_TOKEN: '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdef', TELEGRAM_SAYT_URL: 'https://qurai.test' };

type Yuk = Record<string, unknown>;
function qur(rpcs: Record<string, unknown | ((b: Yuk) => unknown)>) {
  const chaqiruvlar: { nom: string; body: Yuk }[] = []; const telegram: Yuk[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('api.telegram.org')) { telegram.push(JSON.parse(String(init?.body))); return Response.json({ ok: true }); }
    const nom = u.split('/rpc/')[1];
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    chaqiruvlar.push({ nom, body });
    if (!(nom in rpcs)) throw new Error('kutilmagan rpc ' + nom);
    const v = rpcs[nom];
    return Response.json(typeof v === 'function' ? (v as (b: Yuk) => unknown)(body) : v);
  }));
  return { chaqiruvlar, telegram };
}
function suhbatMock(javob: (r: Request) => { status?: number; body: unknown } = () => ({ body: { ok: true } })) {
  const kelgan: { url: string; u: string | null; body: Yuk | null }[] = [];
  return { kelgan, SUHBAT: { fetch: vi.fn(async (r: Request) => {
    kelgan.push({ url: new URL(r.url).pathname, u: r.headers.get('x-suhbat-u'), body: r.method === 'POST' ? await r.clone().json() : null });
    const j = javob(r); return Response.json(j.body, { status: j.status ?? 200 });
  }) } };
}
const post = (env: object, body: unknown = {}, kalit: string | null = KALIT) => onRequestPost({ request: new Request('https://x/api/telegram/botlar', { method: 'POST', headers: kalit ? { 'X-Cron-Kalit': kalit } : {}, body: JSON.stringify(body) }), env } as never);
const KARTA = { id: 42, bot_id: 9000000001, bot_nom: 'Kutilmoqda boti', sarlavha: 'Kutilmoqda: 3 ta', matn: 'Sizdan kutilmoqda: 3 ta', yol: '/q/bosh', suhbatga: true, telegram: { yuborish: false } };

afterEach(() => vi.unstubAllGlobals());

describe('/api/telegram/botlar', () => {
  it('kalit: sozlanmagan 503, noto‘g‘ri 403, yo‘q 403; bazaga tegmaydi', async () => {
    const f = qur({});
    expect((await post({ ...BAZA, BILDIRISHNOMA_CRON_KALIT: undefined })).status).toBe(503);
    expect((await post(BAZA, {}, 'x'.repeat(32))).status).toBe(403);
    expect((await post(BAZA, {}, null)).status).toBe(403);
    expect(f.chaqiruvlar).toHaveLength(0);
  });

  it('karta suhbatga BOT aktor sifatida yetkaziladi (DM + xabar, deterministik klient_id) va yuborildi belgilanadi', async () => {
    const f = qur({
      t2_bot_navbat_v1: { ok: true, royxat: [{ foydalanuvchi_id: 7, bot_kod: 'kutilmoqda' }], keyingi: null },
      t2_bot_ish_v1: { ok: true, xabar: KARTA },
      t2_bot_yuborildi_v1: { ok: true },
    });
    const s = suhbatMock();
    const r = await post({ ...BAZA, SUHBAT: s.SUHBAT });
    expect(await r.json()).toMatchObject({ ok: true, karta: 1, suhbatga: 1, telegramga: 0, xato: 0, keyingi: null });
    expect(s.kelgan.map((k) => [k.url, k.u])).toEqual([['/v1/dm', '9000000001'], ['/v1/suhbat/dm-7-9000000001/xabar', '9000000001']]);
    expect(s.kelgan[0].body).toEqual({ hamroh: 7 });
    expect(s.kelgan[1].body).toMatchObject({ klient_id: '00000000-0000-4000-8000-00000000002a' });
    expect(String(s.kelgan[1].body?.matn)).toContain('https://qurai.test/q/bosh');
    expect(f.chaqiruvlar.find((c) => c.nom === 't2_bot_yuborildi_v1')?.body).toEqual({ p_xabar_id: 42, p_suhbat: true, p_telegram: false });
    expect(f.telegram).toHaveLength(0);
  });

  it('Telegram faqat bog‘langan va rozi bo‘lsa; ikkala kanal alohida belgilanadi', async () => {
    const f = qur({
      t2_bot_navbat_v1: { ok: true, royxat: [{ foydalanuvchi_id: 7, bot_kod: 'kutilmoqda' }], keyingi: null },
      t2_bot_ish_v1: { ok: true, xabar: { ...KARTA, telegram: { yuborish: true, chat_id: 555, til: 'uz' } } },
      t2_bot_yuborildi_v1: { ok: true },
    });
    const s = suhbatMock();
    const r = await (await post({ ...BAZA, SUHBAT: s.SUHBAT })).json() as Record<string, number>;
    expect(r).toMatchObject({ suhbatga: 1, telegramga: 1, xato: 0 });
    expect(f.telegram[0]).toMatchObject({ chat_id: 555 });
    expect(String(f.telegram[0].text)).toContain('Kutilmoqda boti');
    expect(f.chaqiruvlar.find((c) => c.nom === 't2_bot_yuborildi_v1')?.body).toEqual({ p_xabar_id: 42, p_suhbat: true, p_telegram: true });
  });

  it('Worker xato qaytarsa karta yuborilmagan qoladi (navbatda qayta uriniladi), xato sanaladi', async () => {
    const f = qur({
      t2_bot_navbat_v1: { ok: true, royxat: [{ foydalanuvchi_id: 7, bot_kod: 'ombor' }], keyingi: 5 },
      t2_bot_ish_v1: { ok: true, xabar: { ...KARTA, bot_id: 9000000003 } },
      t2_bot_yuborildi_v1: { ok: true },
    });
    const s = suhbatMock(() => ({ status: 500, body: { ok: false, code: 'ICHKI_XATO' } }));
    const r = await (await post({ ...BAZA, SUHBAT: s.SUHBAT }, { keyin_id: 3 })).json() as Record<string, number>;
    expect(r).toMatchObject({ karta: 1, suhbatga: 0, xato: 1, keyingi: 5 });
    expect(f.chaqiruvlar.find((c) => c.nom === 't2_bot_navbat_v1')?.body).toEqual({ p_limit: BOT_PARTIYA, p_keyin_id: 3 });
    expect(f.chaqiruvlar.some((c) => c.nom === 't2_bot_yuborildi_v1')).toBe(false);
  });

  it('karta yo‘q (bo‘sh/o‘zgarmagan) — hech narsa yuborilmaydi; SUHBAT binding yo‘q — xato, yiqilmaydi', async () => {
    qur({ t2_bot_navbat_v1: { ok: true, royxat: [{ foydalanuvchi_id: 7, bot_kod: 'kutilmoqda' }], keyingi: null }, t2_bot_ish_v1: { ok: true, xabar: null, sabab: 'YANGI_YOQ' } });
    const s = suhbatMock();
    expect(await (await post({ ...BAZA, SUHBAT: s.SUHBAT })).json()).toMatchObject({ karta: 0, suhbatga: 0, xato: 0 });
    expect(s.kelgan).toHaveLength(0);
    qur({ t2_bot_navbat_v1: { ok: true, royxat: [{ foydalanuvchi_id: 7, bot_kod: 'kutilmoqda' }], keyingi: null }, t2_bot_ish_v1: { ok: true, xabar: KARTA } });
    expect(await (await post(BAZA)).json()).toMatchObject({ karta: 1, suhbatga: 0, xato: 1 });
  });

  it('navbat xatosi 502; partiya chegarasi BOT_PARTIYA dan oshmaydi; yaroqsiz element o‘tkaziladi', async () => {
    qur({ t2_bot_navbat_v1: { ok: false } });
    expect((await post(BAZA)).status).toBe(502);
    const f = qur({
      t2_bot_navbat_v1: { ok: true, royxat: [{ foydalanuvchi_id: -1, bot_kod: 'x' }, ...Array.from({ length: 9 }, (_, i) => ({ foydalanuvchi_id: i + 1, bot_kod: 'ombor' }))], keyingi: null },
      t2_bot_ish_v1: { ok: true, xabar: null },
    });
    const r = await (await post(BAZA)).json() as Record<string, number>;
    expect(r.xato).toBe(1);
    expect(f.chaqiruvlar.filter((c) => c.nom === 't2_bot_ish_v1')).toHaveLength(BOT_PARTIYA - 1);
  });

  it('suhbatgaYubor: DM ochilmasa xabar yozilmaydi', async () => {
    const s = suhbatMock((r) => (new URL(r.url).pathname === '/v1/dm' ? { body: { ok: false } } : { body: { ok: true } }));
    expect(await suhbatgaYubor({ SUHBAT: s.SUHBAT }, KARTA, 7, 'm')).toBe(false);
    expect(s.kelgan).toHaveLength(1);
  });
});

describe('bot katalogi', () => {
  it('id lar >= 9e9, yagona; profil shakli; DM id kontrakt bo‘yicha (kichik id oldin); klient_id UUID shaklida', () => {
    const idlar = Object.values(BOT_KATALOG).map((b) => b.id);
    expect(new Set(idlar).size).toBe(3);
    expect(idlar.every((i) => i >= 9_000_000_000 && botIdmi(i))).toBe(true);
    expect(botIdmi(7)).toBe(false);
    expect(botProfillari([7, 9000000002])).toEqual({ '9000000002': { id: 9000000002, ism: 'F-2 tayyorlik boti', username: null, avatar_rang: '#2563eb' } });
    expect(botDmId(9000000001, 7)).toBe('dm-7-9000000001');
    expect(botKlientId(42)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });
});
