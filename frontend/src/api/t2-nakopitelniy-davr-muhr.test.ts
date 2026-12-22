import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { nakopitelniyQaytaKutish, t2NakopitelniyToliq, type NakopitelniyDavr } from './t2-nakopitelniy';

// Q-N1 (prod tasdig'i 22.12): t2_akt.davr_muhr bazada boolean; mijoz turi avval string | null edi.
afterEach(() => vi.unstubAllGlobals());

const davr = (akt_id: number, davr_muhr: boolean | null): NakopitelniyDavr => ({
  oy: '2026-09-01', akt_id, raqam: String(akt_id), holat: 'tasdiqlangan', hujjat_jami: null,
  davr_muhr, revision_id: null, joriy: akt_id === 3, oldingi: akt_id !== 3, certified: true,
});

describe('NakopitelniyDavr.davr_muhr — boolean | null', () => {
  it('tur: boolean | null (string emas)', () => {
    expectTypeOf<NakopitelniyDavr['davr_muhr']>().toEqualTypeOf<boolean | null>();
  });

  it('server javobidagi true / false / null o‘zgarishsiz o‘tadi (null — belgi yo‘q, false emas)', async () => {
    nakopitelniyQaytaKutish.ms = 0;
    const davrlar = [davr(1, true), davr(2, false), davr(3, null)];
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({
      ok: true, generated_at: '', obyekt: { id: 84, nom: 'X', kompaniya_id: 1, loyiha_id: null }, davr: '2026-09',
      joriy_revision_id: null, qatorlar: [{ qator_id: 1 }], qatorlar_jami: 1, qatorlar_korsatildi: 1, offset: 0, limit: 5000,
      keyingi_offset: null, truncated: false, jami: { smeta_summa: 1 }, davrlar,
    }) }) as unknown as Response));
    const r = await t2NakopitelniyToliq(84, '2026-09');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.davrlar.map((d) => d.davr_muhr)).toEqual([true, false, null]);
    expect(r.davrlar.filter((d) => d.davr_muhr === true).map((d) => d.akt_id)).toEqual([1]);
  });
});
