import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ yozAmali: vi.fn() }));
vi.mock('./supabase', async (asl) => ({ ...(await asl<typeof import('./supabase')>()), yozAmali: m.yozAmali }));

import { PARTIYA, sverkaImportYoz, type SverkaImportQator } from './t2-sverka-import';

const qator = (i: number): SverkaImportQator => ({ tur: 'tolov', shartnoma_id: 1, sana: '2026-11-01', summa: 10, raqam: null, izoh: null, operation_id: `00000000-0000-0000-0000-${String(i).padStart(12, '0')}` });
const OSHIQ = { oshiq: { asos: 'shartnoma', jami_qqs_bilan: 10, oldingi_tolangan: 10, yangi: 10, qoldiq_oldin: 0, ortiqcha: 10, xabar: 'x' } };

beforeEach(() => m.yozAmali.mockReset());

describe('sverkaImportYoz: ogohlantirish yig\'masi', () => {
  it('`{ ok: true }` (eski server, kalit yo\'q) - xatosiz, yig\'ma yo\'q', async () => {
    m.yozAmali.mockResolvedValue({ ok: true });
    const r = await sverkaImportYoz(5, [qator(1)]);
    expect(r.ok).toBe(true); expect(r.ogohlantirish).toBeUndefined();
  });
  it('noto\'g\'ri shakl (massiv emas) - jim o\'tkaziladi, yozuv xato emas', async () => {
    m.yozAmali.mockResolvedValue({ ok: true, yangi: 1, natija: [{ i: 1, tur: 'tolov', holat: 'yangi', id: 3 }], ogohlantirish: { soni: 2, qatorlar: 'x' } });
    const r = await sverkaImportYoz(5, [qator(1)]);
    expect(r.ok).toBe(true); expect(r.yangi).toBe(1); expect(r.ogohlantirish).toBeUndefined();
  });
  it('ikki partiya: sonlar qo\'shiladi, qator raqami partiya siljishi bilan, ko\'pi bilan 5 qator', async () => {
    const qatorlar = Array.from({ length: PARTIYA + 3 }, (_, i) => qator(i + 1));
    m.yozAmali.mockResolvedValueOnce({ ok: true, yangi: PARTIYA, natija: [], ogohlantirish: { soni: 4, qatorlar: [2, 3, 4, 5].map((i) => ({ i, id: i, ogohlantirish: OSHIQ })), solishtirib_bolmadi: 1 } });
    m.yozAmali.mockResolvedValueOnce({ ok: true, yangi: 3, natija: [], ogohlantirish: { soni: 2, qatorlar: [{ i: 1, id: 99, ogohlantirish: OSHIQ }, { i: 2, id: 100, ogohlantirish: OSHIQ }], solishtirib_bolmadi: 2 } });
    const r = await sverkaImportYoz(5, qatorlar);
    expect(r.ogohlantirish!.soni).toBe(6); expect(r.ogohlantirish!.solishtirib_bolmadi).toBe(3);
    expect(r.ogohlantirish!.qatorlar).toHaveLength(5); expect(r.ogohlantirish!.qatorlar[4].i).toBe(PARTIYA + 1);
  });
  it('faqat "solishtirib bo\'lmadi" - soni 0, ekranda jim bo\'lishi uchun yig\'ma saqlanadi', async () => {
    m.yozAmali.mockResolvedValue({ ok: true, yangi: 1, natija: [], ogohlantirish: { soni: 0, qatorlar: [], solishtirib_bolmadi: 1 } });
    const r = await sverkaImportYoz(5, [qator(1)]);
    expect(r.ogohlantirish).toEqual({ soni: 0, qatorlar: [], solishtirib_bolmadi: 1 });
  });
});
