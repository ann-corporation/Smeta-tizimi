import { afterEach, describe, expect, it, vi } from 'vitest';
import { tolovSorovlarXabar, tolovXabarMatni } from './tolov-xabar';

const ENV = { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_KEY: 's', TELEGRAM_BOT_TOKEN: '123456:' + 'a'.repeat(30), MONITOR_EGASI_ID: '1' };
const SOROV = { id: 12, summa_som: 100000, token: 1100, usul: 'otkazma', kompaniya_id: 7, kompaniya: 'Fast Food' };
afterEach(() => vi.unstubAllGlobals());

function mock(opts: { sorovlar?: unknown[]; chat?: Record<number, number>; tgOk?: boolean } = {}) {
  const chat = opts.chat ?? { 30: 555, 1: 777 };
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.includes('t2_tolov_sorov_xabar_navbat_v1')) return Response.json({ ok: true, sorovlar: opts.sorovlar ?? [SOROV], superadminlar: [30, 30] });
    if (url.includes('t2_telegram_manzil_v1')) { const c = chat[body.p_foydalanuvchi_id]; return Response.json(c ? { ok: true, yuborish: true, chat_id: c } : { ok: true, yuborish: false }); }
    if (url.includes('t2_tolov_sorov_xabar_natija_v1')) return Response.json({ ok: true });
    if (url.includes('sendMessage')) return Response.json({ ok: opts.tgOk !== false, result: {} });
    return Response.json({ ok: true });
  });
  vi.stubGlobal('fetch', f); return f;
}
const chaqiruv = (f: ReturnType<typeof mock>, nom: string) => f.mock.calls.filter((c) => String(c[0]).includes(nom));

describe('tolov-xabar', () => {
  it('matn: summa, kompaniya va usul bor; karta/chek ma\'lumoti yo\'q', () => {
    const t = tolovXabarMatni(SOROV, 'https://qurai.uz');
    expect(t).toContain('#12'); expect(t).toContain('100 000 so‘m'); expect(t).toContain('1 100 token'); expect(t).toContain('Fast Food'); expect(t).toContain('bank o‘tkazmasi');
    expect(t).toContain('https://qurai.uz/admin/boshqaruv');
    expect(tolovXabarMatni({ ...SOROV, kompaniya: null, usul: 'click' }, 'https://x')).toContain('Kompaniya: #7');
  });

  it('superadmin va egasiga yuboriladi (takrorsiz), natija "yuborildi"', async () => {
    const f = mock();
    expect(await tolovSorovlarXabar(ENV)).toEqual({ navbat: 1, yuborildi: 1, xato: 0 });
    const tg = chaqiruv(f, 'sendMessage');
    expect(tg.map((c) => JSON.parse(String(c[1]?.body)).chat_id).sort()).toEqual([555, 777]);
    expect(JSON.parse(String(tg[0][1]?.body)).text).toContain('100 000 so‘m');
    expect(JSON.parse(String(chaqiruv(f, 'xabar_natija')[0][1]?.body))).toEqual({ p_idlar: [12], p_yuborildi: true });
  });

  it('hech kimga yetmasa (ulanmagan / Telegram xatosi) - navbatga qaytadi (yuborildi=false)', async () => {
    const f = mock({ chat: {} });
    expect(await tolovSorovlarXabar(ENV)).toEqual({ navbat: 1, yuborildi: 0, xato: 1 });
    expect(chaqiruv(f, 'sendMessage')).toHaveLength(0);
    expect(JSON.parse(String(chaqiruv(f, 'xabar_natija')[0][1]?.body))).toEqual({ p_idlar: [12], p_yuborildi: false });
    const g = mock({ tgOk: false });
    expect((await tolovSorovlarXabar(ENV)).xato).toBe(1);
    expect(JSON.parse(String(chaqiruv(g, 'xabar_natija')[0][1]?.body)).p_yuborildi).toBe(false);
  });

  it('navbat bo\'sh / token yo\'q / sozlama yo\'q - hech narsa yuborilmaydi va xato tashlamaydi', async () => {
    const f = mock({ sorovlar: [] });
    expect(await tolovSorovlarXabar(ENV)).toEqual({ navbat: 0, yuborildi: 0, xato: 0 });
    expect(chaqiruv(f, 'sendMessage')).toHaveLength(0);
    f.mockClear();
    expect((await tolovSorovlarXabar({ ...ENV, TELEGRAM_BOT_TOKEN: '' })).navbat).toBe(0);
    expect(f).not.toHaveBeenCalled();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('tarmoq'); }));
    expect(await tolovSorovlarXabar(ENV)).toEqual({ navbat: 0, yuborildi: 0, xato: 0 });
  });
});
