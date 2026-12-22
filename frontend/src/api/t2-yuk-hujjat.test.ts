// Qoida 16: har yangi server chaqiruvi `{ ok: true }` YOLG'IZ javobda oddiy xato (yoki xavfsiz bo'sh natija) beradi — yiqilmaydi.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({ yangiOperationId: () => '123e4567-e89b-42d3-a456-426614174000' }));
import { serverYoq, yhBitimBogla, yhLenta, yhOl, yhQabul, yhSaqla, yhSverka } from './t2-yuk-hujjat';

const javob = (body: unknown, status = 200) => vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }));
afterEach(() => vi.restoreAllMocks());

describe('t2-yuk-hujjat: { ok: true } yolg\'iz javob', () => {
  it('gateway natijasiz { ok: true } — JAVOB_NOTOGRI', async () => {
    javob({ ok: true });
    expect(await yhOl(1)).toEqual({ ok: false, code: 'JAVOB_NOTOGRI' });
  });
  it('RPC natijasi { ok: true } — har chaqiruv', async () => {
    javob({ ok: true, natija: { ok: true } });
    expect(await yhOl(1)).toEqual({ ok: false, code: 'JAVOB_NOTOGRI' });
    javob({ ok: true, natija: { ok: true } });
    expect(await yhSaqla({ tur: 'reys', bron_id: 1, sxema: 'ikki_firma' })).toEqual({ ok: true, natija: { takror: false } });
    javob({ ok: true, natija: { ok: true } });
    expect(await yhBitimBogla(1)).toEqual({ ok: false, code: 'JAVOB_NOTOGRI' });
    javob({ ok: true, natija: { ok: true } });
    expect(await yhSverka({ tashuvchi_id: 1, dan: '2026-12-01', gacha: '2026-12-31' })).toEqual({ ok: false, code: 'JAVOB_NOTOGRI' });
    javob({ ok: true, natija: { ok: true } });
    expect(await yhLenta()).toEqual({ ok: false, code: 'JAVOB_NOTOGRI' });
    javob({ ok: true, natija: { ok: true } });
    expect(await yhQabul({ id: 5, narx_taklif_qqs_siz: 100 }, 9, 4, null)).toEqual({ ok: true, natija: { harakat: 'bron' } });
  });
  it('massiv natija va RPC xatosi', async () => {
    javob({ ok: true, natija: [] });
    expect(await yhOl(1)).toEqual({ ok: false, code: 'JAVOB_NOTOGRI' });
    javob({ ok: true, natija: { ok: false, code: 'YOPILGAN' } });
    expect(await yhSaqla({ tur: 'reys', bron_id: 1 })).toEqual({ ok: false, code: 'YOPILGAN' });
    javob({ ok: false, code: 'SERVER_YANGILANMAGAN' }, 503);
    const r = await yhLenta();
    expect(r).toEqual({ ok: false, code: 'SERVER_YANGILANMAGAN' });
    expect(serverYoq('SERVER_YANGILANMAGAN')).toBe(true);
  });
  it('narxsiz yukda taklif narxi bilan yuboriladi', async () => {
    const f = javob({ ok: true, natija: { ok: true, bron_id: 3 } });
    await yhQabul({ id: 5, narx_taklif_qqs_siz: null }, 9, 4, 700000);
    const body = JSON.parse(String((f.mock.calls[0][1] as RequestInit).body));
    expect(body).toEqual({ amal: 'qabul', operation_id: '123e4567-e89b-42d3-a456-426614174000', data: { yuk_id: 5, harakat: 'taklif', tashuvchi_id: 9, mashina_id: 4, narx_qqs_siz: 700000 } });
  });
});
