import { describe, expect, it, vi } from 'vitest';
import { shartnomaTuzishManbaOl, tomonSaqlashMumkin, type TuzishBogliq } from './t2-shartnoma-tuzish';

const SH = { id: 3, loyiha_id: 1, raqam: 'T-3', nom: 'Тест', turi: 'Subpudrat', asosiy: false, holat: 'faol', summa_bez_nds: null, nds: null, jami_nds_bilan: null, izoh: null, versiya: 1, tomonlar: [], obyektlar: [] };

function d(p: Partial<Record<keyof TuzishBogliq, unknown>>): TuzishBogliq {
  return {
    liniya: vi.fn(async () => p.liniya ?? { ok: true, natija: { shartnomalar: [SH] } }),
    profil: vi.fn(async () => p.profil ?? null),
    kontragentlar: vi.fn(async () => p.kontragentlar ?? null),
    hujjatlar: vi.fn(async () => p.hujjatlar ?? { ok: false, error: 'x' }),
  } as unknown as TuzishBogliq;
}

describe('shartnomaTuzishManbaOl — chegarada tekshiruv', () => {
  it('{ ok: true } faqat (natija yo‘q) — oddiy xato, yiqilmaydi', async () => {
    const r = await shartnomaTuzishManbaOl(1, 3, d({ liniya: { ok: true } }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/to‘liq emas/);
  });
  it('shartnomalar massiv emas — xato', async () => {
    const r = await shartnomaTuzishManbaOl(1, 3, d({ liniya: { ok: true, natija: { shartnomalar: {} } } }));
    expect(r.ok).toBe(false);
  });
  it('tomonlar massiv emas — xato', async () => {
    const r = await shartnomaTuzishManbaOl(1, 3, d({ liniya: { ok: true, natija: { shartnomalar: [{ ...SH, tomonlar: null }] } } }));
    expect(r.ok).toBe(false);
  });
  it('ixtiyoriy manbalar { ok: true } yoki buzuq — bo‘sh deb olinadi', async () => {
    const r = await shartnomaTuzishManbaOl(1, 3, d({ hujjatlar: { ok: true }, kontragentlar: { ok: true } }));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.natija.ds).toEqual([]); expect(r.natija.kontragentlar).toBeNull(); expect(r.natija.sana).toBeNull(); }
  });
  it('shartnoma topilmasa — xato; topilsa sana va DS olinadi', async () => {
    expect((await shartnomaTuzishManbaOl(1, 99, d({}))).ok).toBe(false);
    const r = await shartnomaTuzishManbaOl(1, 3, d({ hujjatlar: { ok: true, natija: { shartnoma: { sana: '2026-02-01' }, ds: [{ id: 1, raqam: '1', sana: '2026-03-01', jami_nds_bilan: 10, izoh: null, versiya: 1 }] } } }));
    expect(r.ok && r.natija.sana).toBe('2026-02-01');
    expect(r.ok && r.natija.ds.length).toBe(1);
  });
  it('imzolangan shartnoma yozuvi o‘zgartirilmaydi', () => {
    expect(tomonSaqlashMumkin('faol')).toBe(true);
    expect(tomonSaqlashMumkin('qoralama')).toBe(true);
    for (const h of ['imzolashda', 'imzolangan', 'yopilgan', 'bekor']) expect(tomonSaqlashMumkin(h)).toBe(false);
  });
});
