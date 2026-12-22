import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiXotiraOchir, aiXotiraRoyxat, aiXotiraYoz } from './ai-xotira';

const javob = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
afterEach(() => vi.unstubAllGlobals());

describe('mijoz: «Nimani eslab qoldim»', () => {
  it('{ ok: true } yolg‘iz — oddiy xato holati, sahifa yiqilmaydi', async () => {
    vi.stubGlobal('fetch', javob({ ok: true }));
    expect((await aiXotiraRoyxat(1)).holat).toBe('xato');
  });
  it('FUNKSIYA_YOQ — eski ekran uchun «yoq»', async () => {
    vi.stubGlobal('fetch', javob({ ok: false, code: 'FUNKSIYA_YOQ' }));
    expect(await aiXotiraRoyxat(1)).toEqual({ holat: 'yoq' });
  });
  it('to‘g‘ri ro‘yxat', async () => {
    vi.stubGlobal('fetch', javob({ ok: true, yozuvlar: [{ id: 1, doira: 'foydalanuvchi', kompaniya_id: 1, foydalanuvchi_id: 10, mazmun: 'qisqa javob', manba: 'qolda', muallif_ozi: true, tahrir_mumkin: true }] }));
    const r = await aiXotiraRoyxat(1);
    expect(r).toMatchObject({ holat: 'ok', yozuvlar: [{ id: 1, muallif_ozi: true, tahrir_mumkin: true }] });
  });
  it('yozish/o‘chirish: { ok: true } yolg‘iz qabul qilinadi, havola rad sababi uzatiladi', async () => {
    vi.stubGlobal('fetch', javob({ ok: true }));
    expect(await aiXotiraYoz(1, { doira: 'foydalanuvchi', tur: 'afzallik', mazmun: 'qisqa javob' }, 'op-12345678')).toEqual({ ok: true, id: null });
    expect(await aiXotiraOchir(1, 5, 'op-12345678')).toBe(true);
    vi.stubGlobal('fetch', javob({ ok: false, code: 'BIR_MARTA_KIRITISH', havola: { joy: 'Kompaniya rekvizitlari', yol: '/admin/kompaniya', izoh: 'x' } }));
    expect(await aiXotiraYoz(1, { doira: 'kompaniya', tur: 'afzallik', mazmun: 'STIR 301234567' })).toMatchObject({ ok: false, havola: { yol: '/admin/kompaniya' } });
  });
});
