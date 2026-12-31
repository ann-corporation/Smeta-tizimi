import { afterEach, describe, expect, it, vi } from 'vitest';
import { navbatJavobi, smetaNavbatOl, studioQoralamalarOl } from './t2-smeta-navbat';

const TOLIQ = { ok: true, sana: '2026-12-30', ozgarish: { narxsiz: 0, asossiz: 0, obyekt_soni: 0, obyektlar: [] }, versiya: { soni: 0, royxat: [] }, yuklash: { soni: 0, royxat: [] }, topshiriq: { soni: 0, royxat: [] } };
const javob = (x: unknown) => { const f = vi.fn(async (_u: string, _i?: RequestInit) => new Response(JSON.stringify(x))); vi.stubGlobal('fetch', f); return f; };
afterEach(() => vi.unstubAllGlobals());

describe('smetachi navbati klienti', () => {
  it('so‘rovda faqat kompaniya; aktor yuborilmaydi (server sessiyadan oladi)', async () => {
    const f = javob({ ok: true, natija: TOLIQ }); expect(await smetaNavbatOl(7)).toMatchObject({ ok: true });
    expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toEqual({ soro: 'smeta_navbat_v1', kompaniya_id: 7 });
  });
  it('chala javob xato: «hech narsa kutmayapti» emas', async () => {
    expect(navbatJavobi({ ...TOLIQ, versiya: undefined })).toBeNull(); expect(navbatJavobi({ ...TOLIQ, topshiriq: { soni: null, royxat: [] } })).toBeNull(); expect(navbatJavobi([])).toBeNull();
    javob({ ok: true, natija: { ok: true } }); expect(await smetaNavbatOl(7)).toMatchObject({ ok: false, yoqilmagan: false });
  });
  it('migratsiya qo‘llanmagan va tarmoq xatosi ajraladi', async () => {
    javob({ ok: false, code: 'FUNKSIYA_YOQ' }); expect(await smetaNavbatOl(7)).toMatchObject({ ok: false, yoqilmagan: true });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('x'); })); expect(await smetaNavbatOl(7)).toMatchObject({ ok: false, yoqilmagan: false }); expect(await studioQoralamalarOl(7)).toMatchObject({ ok: false });
  });
});
