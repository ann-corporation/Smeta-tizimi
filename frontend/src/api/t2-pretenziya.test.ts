import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ oqi: vi.fn(), yoz: vi.fn() }));
vi.mock('./vaqtli-fetch', () => ({ vaqtliOqish: m.oqi }));
vi.mock('./supabase', () => ({ yozAmali: m.yoz }));
import { aktTolovlariOl, pretenziyaDalil, pretenziyaHolat, pretenziyaManbaOl, pretenziyaOl, pretenziyaSumma, pretenziyaTuzat, pretenziyaYarat, pretenziyalarOl } from './t2-pretenziya';

const javob = (x: unknown) => m.oqi.mockResolvedValue({ json: async () => x });
const R = { ok: true, bugun: '2026-12-30', soni: 0, summa_korinadi: false, qatorlar: [], jami: [] };
beforeEach(() => { m.oqi.mockReset(); m.yoz.mockReset().mockResolvedValue({ ok: true }); });
const tana = () => JSON.parse(m.oqi.mock.calls[0][1].body);

describe('t2-pretenziya klienti', () => {
  it('ro‘yxat: shartnoma bo‘yicha va kompaniya bo‘yicha (null)', async () => {
    javob({ ok: true, natija: R }); expect(await pretenziyalarOl(1, 9)).toMatchObject({ ok: true, data: { summaKorinadi: false, soni: 0 } });
    expect(tana()).toEqual({ soro: 'shartnoma_pretenziya_royxat_v1', kompaniya_id: 1, shartnoma_id: 9 });
    await pretenziyalarOl(1, null); expect(JSON.parse(m.oqi.mock.calls[1][1].body).shartnoma_id).toBeNull();
  });
  it('manba va akt to‘lovi so‘rovlari', async () => {
    javob({ ok: true, natija: { ok: true, shartnomalar: [] } }); expect((await pretenziyaManbaOl(1, { obyektId: 5 })).ok).toBe(true); expect(tana()).toEqual({ soro: 'shartnoma_pretenziya_manba_v1', kompaniya_id: 1, shartnoma_id: null, obyekt_id: 5 });
    m.oqi.mockClear(); javob({ ok: true, natija: { ok: true, yuqori: [], quyi: [] } }); expect((await aktTolovlariOl(1, 9)).ok).toBe(true); expect(tana()).toMatchObject({ soro: 'tolov_zanjir_v1', shartnoma_id: 9 });
  });
  it('xatolar bo‘sh ro‘yxatga aylanmaydi: shlyuz, funksiya, shakl, tarmoq', async () => {
    javob({ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' }); expect(await pretenziyalarOl(1, 9)).toMatchObject({ ok: false, code: 'FUNKSIYA_YOQ' });
    javob({ ok: true, natija: { ok: false, code: 'PRETENZIYA_NOT_FOUND' } }); expect(await pretenziyaOl(1, 7)).toMatchObject({ ok: false, code: 'PRETENZIYA_NOT_FOUND' });
    javob({ ok: true, natija: { ok: true } }); expect(await pretenziyaOl(1, 7)).toMatchObject({ ok: false, code: 'SHAKL' });
    javob(null); expect((await pretenziyaOl(1, 7)).ok).toBe(false);
    m.oqi.mockRejectedValue(new Error('uzildi')); expect(await pretenziyaOl(1, 7)).toEqual({ ok: false, code: 'TARMOQ', error: 'uzildi' });
  });
  it('yozish yuklari: versiya, operation_id; holat amali alohida maydonda; noma‘lum summa — null', async () => {
    await pretenziyaYarat({ kompaniyaId: 1, shartnomaId: 9, malumot: { a: 1 }, operationId: 'op1' }); await pretenziyaTuzat({ kompaniyaId: 1, id: 7, versiya: 2, malumot: {}, sabab: 's', operationId: 'op2' });
    await pretenziyaHolat({ kompaniyaId: 1, id: 7, versiya: 2, amal: 'topshir', malumot: { sana: '2026-12-10' }, sabab: null, operationId: 'op3' }); await pretenziyaDalil({ kompaniyaId: 1, id: 7, qosh: [{ tur: 'prostoy', id: 4 }], operationId: 'op4' });
    await pretenziyaSumma({ kompaniyaId: 1, id: 7, versiya: 2, tur: 'talab', summa: null, qqs: null, asos: null, sabab: 'x', operationId: 'op5' }); await pretenziyaSumma({ kompaniyaId: 1, id: 7, versiya: 3, tur: 'qabul', summa: 5, qqs: 'bilan', asos: 'a', sabab: null, operationId: 'op6' });
    expect(m.yoz.mock.calls.map((c) => c[0])).toEqual([
      { amal: 'shartnoma_pretenziya_saqla_v1', kompaniya_id: 1, shartnoma_id: 9, malumot: { a: 1 }, dalillar: null, operation_id: 'op1' },
      { amal: 'shartnoma_pretenziya_saqla_v1', kompaniya_id: 1, id: 7, kutilgan_versiya: 2, malumot: {}, sabab: 's', operation_id: 'op2' },
      { amal: 'shartnoma_pretenziya_holat_v1', kompaniya_id: 1, id: 7, kutilgan_versiya: 2, holat_amal: 'topshir', malumot: { sana: '2026-12-10' }, sabab: null, operation_id: 'op3' },
      { amal: 'shartnoma_pretenziya_dalil_v1', kompaniya_id: 1, id: 7, qosh: [{ tur: 'prostoy', id: 4 }], olish: null, sabab: null, operation_id: 'op4' },
      { amal: 'shartnoma_pretenziya_summa_v1', kompaniya_id: 1, id: 7, kutilgan_versiya: 2, tur: 'talab', summa: null, qqs: null, asos: null, sabab: 'x', operation_id: 'op5' },
      { amal: 'shartnoma_pretenziya_summa_v1', kompaniya_id: 1, id: 7, kutilgan_versiya: 3, tur: 'qabul', summa: 5, qqs: 'bilan', asos: 'a', sabab: null, operation_id: 'op6' }]);
  });
});
