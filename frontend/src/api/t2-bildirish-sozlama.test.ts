import { afterEach, describe, expect, it, vi } from 'vitest';
import { bildirishSozlamaOl, bildirishSozlamaYoz } from './t2-bildirish-sozlama';

const javob = (b: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(b), { status }));
afterEach(() => vi.unstubAllGlobals());

describe('bildirishnoma sozlamasi klienti', () => {
  it('{ ok: true } (kutilgan maydonlarsiz) — oddiy xato, tashlamaydi', async () => {
    vi.stubGlobal('fetch', javob({ ok: true }));
    expect(await bildirishSozlamaOl()).toEqual({ ok: false, xato: 'JAVOB_NOTOGRI' });
  });
  it('to‘g‘ri javob o‘qiladi', async () => {
    vi.stubGlobal('fetch', javob({ ok: true, mavjud: true, guruhlar: { hujjat: { push: false } }, tinch: { yoqilgan: true, boshi: '22:00', oxiri: '07:00' } }));
    expect(await bildirishSozlamaOl()).toEqual({ ok: true, mavjud: true, sozlama: { guruhlar: { hujjat: { push: false } }, tinch: { yoqilgan: true, boshi: '22:00', oxiri: '07:00' } } });
  });
  it('server yangilanmagan (404 / SERVER_YANGILANMAGAN) — yangilanmagan belgisi', async () => {
    vi.stubGlobal('fetch', javob({ ok: false, code: 'SERVER_YANGILANMAGAN' }, 404));
    expect(await bildirishSozlamaOl()).toMatchObject({ ok: false, yangilanmagan: true });
  });
  it('tarmoq xatosi va yaroqsiz JSON — tashlamaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('x'); }));
    expect(await bildirishSozlamaOl()).toMatchObject({ ok: false });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('html', { status: 502 })));
    expect(await bildirishSozlamaOl()).toMatchObject({ ok: false });
  });
  it('yozish: faqat sessiyadan actor (tanada foydalanuvchi id yo‘q), o‘chiq tinch soat vaqtlari saqlanadi', async () => {
    const f = javob({ ok: true, guruhlar: {}, tinch: { yoqilgan: false, boshi: '23:00', oxiri: '06:00' } });
    vi.stubGlobal('fetch', f);
    await bildirishSozlamaYoz({ guruhlar: { narx: { telegram: false } }, tinch: null }, { boshi: '23:00', oxiri: '06:00' });
    const body = JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body.amal).toBe('bildirish_sozlama_yoz');
    expect(body.guruhlar).toEqual({ narx: { telegram: false } });
    expect(body.tinch).toEqual({ yoqilgan: false, boshi: '23:00', oxiri: '06:00' });
    expect(Object.keys(body).some((k) => /foydalanuvchi|actor/i.test(k))).toBe(false);
    expect(typeof body.operation_id).toBe('string');
  });
});
