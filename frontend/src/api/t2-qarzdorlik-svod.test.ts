import { describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ oqish: vi.fn() }));
vi.mock('./vaqtli-fetch', () => ({ vaqtliOqish: m.oqish }));
import { qarzSvodOl } from './t2-qarzdorlik';

const javob = (j: unknown) => m.oqish.mockResolvedValue({ json: async () => j });
const qator = (o: Record<string, unknown>) => ({
  shartnoma_id: 1, raqam: 'A-1', nom: null, yonalish: 'debitor', kontragent: 'B', shartnoma_summa: null, f3_sotuv: 1680, tolangan: 1440,
  f2_nakrutkasiz: null, qarz: 240, oxirgi_tolov_sana: null, obyektlar: [], ...o,
});

describe('qarzSvodOl chegara tekshiruvi', () => {
  it('{ ok: true } — faqat shu: oddiy xato, yiqilmaydi', async () => {
    javob({ ok: true });
    expect((await qarzSvodOl(1)).ok).toBe(false);
  });
  it('natija { ok: true } (qatorlar yo‘q) — oddiy xato', async () => {
    javob({ ok: true, natija: { ok: true } });
    expect((await qarzSvodOl(1)).ok).toBe(false);
  });
  it('qatorlar massiv emas — oddiy xato', async () => {
    javob({ ok: true, natija: { ok: true, qatorlar: { a: 1 } } });
    expect(await qarzSvodOl(1)).toEqual({ ok: false, error: 'Buyurtmachi qarzi javobi noto‘g‘ri (ro‘yxat emas).' });
  });
  it('eski server: F-3 sotuvi yo‘q qatorda manfiy qarz -> NULL + F3_YOQ; F-3 bor qator o‘zgarmaydi', async () => {
    javob({ ok: true, natija: { ok: true, qatorlar: [qator({}), qator({ shartnoma_id: 2, f3_sotuv: 0, tolangan: 500, qarz: -500 })] } });
    const r = await qarzSvodOl(1);
    if (!r.ok) throw new Error('ok kutilgan');
    expect(r.qatorlar.map((x) => [x.shartnoma_id, x.qarz, x.qarz_sabab ?? null, x.tolangan])).toEqual([[1, 240, null, 1440], [2, null, 'F3_YOQ', 500]]);
  });
  it('yangi server: NULL + sabab o‘tadi', async () => {
    javob({ ok: true, natija: { ok: true, qatorlar: [qator({ shartnoma_id: 3, f3_sotuv: 0, tolangan: 70, qarz: null, qarz_sabab: 'F3_YOQ' })] } });
    const r = await qarzSvodOl(1);
    if (!r.ok) throw new Error('ok kutilgan');
    expect([r.qatorlar[0].qarz, r.qatorlar[0].qarz_sabab, r.qatorlar[0].tolangan]).toEqual([null, 'F3_YOQ', 70]);
  });
});
