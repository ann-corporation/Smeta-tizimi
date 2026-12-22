import { describe, expect, it } from 'vitest';
import { anomaliyaJavobi, birKodIkkiNarx, kodKaliti, narxChetlanishi, type NarxQatori } from './narx-anomaliya';

const q = (key: string, kod: string | null, birlik: string | null, narx: number | null, nom = 'Test'): NarxQatori => ({ key, kod, nom, birlik, narx });

describe('narx-anomaliya (sintetik)', () => {
  it('N-08: kod kaliti bosh nollarni tushiradi', () => {
    expect(kodKaliti('003456')).toBe('3456'); expect(kodKaliti('3456')).toBe('3456'); expect(kodKaliti(' e3-1 ')).toBe('E3-1'); expect(kodKaliti('')).toBeNull();
  });
  it('N-01: bir kod (nol bilan va nolsiz) ikki narx; nol/nomalum narx hisobga olinmaydi', () => {
    const r = birKodIkkiNarx([q('a', '003456', 'M3', 100), q('b', '3456', 'M3', 100), q('c', '3456', 'M3', 120.5), q('d', '3456', 'M3', 0), q('e', '3456', 'M3', null), q('f', '999', 'M3', 5)]);
    expect(r).toHaveLength(1); expect(r[0].kod).toBe('3456'); expect(r[0].narxlar).toEqual([{ narx: 100, soni: 2 }, { narx: 120.5, soni: 1 }]);
    expect(birKodIkkiNarx([q('a', '1', 'M3', 5), q('b', '1', 'KG', 6)])).toEqual([]);
  });
  it('N-07: obyekt ichida bir nom ikki narx (kodlar farqli)', () => {
    const r = birKodIkkiNarx([q('a', 'P1', 'M2', 200, 'Panel'), q('b', 'P2', 'M2', 260, 'panel')], 'nom');
    expect(r).toHaveLength(1); expect(r[0].narxlar.map((x) => x.narx)).toEqual([200, 260]);
  });
  it('N-02: kg birlikda tonna narxi — masshtab; N-03: oddiy chetlanish; 3 dan kam qator hukm qilinmaydi', () => {
    const kg = [10, 10.5, 9.5].map((p, i) => q(`k${i}`, '032721', 'KG', p)).concat(q('x', '032721', 'KG', 10000));
    const r = narxChetlanishi(kg); expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ key: 'x', sabab: 'masshtab_1000' });
    const t = narxChetlanishi([...kg.slice(0, 3), q('t', '032721', 'T', 10000)]); expect(t).toEqual([]); // 10000/t = 10/kg: normal
    const o = narxChetlanishi([50, 51, 49].map((p, i) => q(`m${i}`, 'K-9', 'M', p)).concat(q('y', 'K-9', 'M', 900)));
    expect(o).toHaveLength(1); expect(o[0].sabab).toBe('median_nisbat');
    expect(narxChetlanishi([q('a', 'Z', 'M', 1), q('b', 'Z', 'M', 1000)])).toEqual([]);
  });
  it('chegara: server javobi tekshiriladi, {ok:true} yiqitmaydi', () => {
    expect(() => anomaliyaJavobi({ ok: true })).toThrow(/jami/);
    expect(() => anomaliyaJavobi({ ok: true, jami: {}, bir_kod_ikki_narx: {} })).toThrow(/ro'yxat emas/);
    expect(() => anomaliyaJavobi(null)).toThrow(/rad etdi/);
    expect(() => anomaliyaJavobi({ ok: false, code: 'TOPILMADI' })).toThrow(/TOPILMADI/);
    const ok = anomaliyaJavobi({ ok: true, jami: { bir_kod_ikki_narx: 0 }, bir_kod_ikki_narx: [], birlik_masshtab: [], shubhali_narx: { chetlangan: [], bir_xil_narx_turli_kod: [] },
      obyekt_ichida_ikki_narx: [], norma_narxsiz: [], norma_xatolari: { takror_resurs: [], mashina_soat_katta: [], mehnat_farqi: [] } });
    expect(ok.normaXatolari.mehnatFarqi).toEqual([]);
    expect(() => anomaliyaJavobi({ ok: true, jami: {}, bir_kod_ikki_narx: [], birlik_masshtab: [], obyekt_ichida_ikki_narx: [], norma_narxsiz: [] })).toThrow(/ro'yxat emas/);
  });
});
