import { afterEach, describe, expect, it, vi } from 'vitest';
import { haqiqiyVositaApi } from './haqiqiy';

/* Jarvis «slichitelniy» vositasi /api/sb ro'yxatidagi nom bilan so'raydi (oldin t2_ prefiksi bilan rad etilardi). */
describe('haqiqiyVositaApi.slichitelniy', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('aosr_slichitelniy_v1 nomi bilan so‘raydi va tayyorlik matnini qaytaradi', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, natija: {
      ok: true, yetishmaydi: [], yetishmaydi_jami: 0,
      tayyorlik: { farqli: 3, ortiq: 2, kam: 1, asosli: 3, tasdiqlagan: 3, kutilmoqda: 0, tuzatish: 0, qoralama: 0, ichki_nazorat: 0, hajm_yetmaydi: 0, asossiz: 0 },
    } }), { status: 200 }));
    vi.stubGlobal('fetch', f);
    const r = await haqiqiyVositaApi(7).slichitelniy!(11);
    const body = JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body).toMatchObject({ soro: 'aosr_slichitelniy_v1', kompaniya_id: 7, obyekt_id: 11 });
    expect(r?.matn).toContain('farqli ish qatorlari 3');
  });

  it('gateway rad etsa null (halol «o‘qilmadi»)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, error: 'ruxsat yo‘q' }), { status: 403 })));
    expect(await haqiqiyVositaApi(7).slichitelniy!(11)).toBeNull();
  });
});
