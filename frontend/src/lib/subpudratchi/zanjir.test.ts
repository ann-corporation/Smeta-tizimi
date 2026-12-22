import { afterEach, describe, expect, it, vi } from 'vitest';
import { farqHolati, hajmMatn, zanjirTekshir } from './zanjir';
import { subZanjirOl } from '../../api/t2-sub';

const tugun = { qator_id: 1, obyekt_id: 2, obyekt_nom: 'O', kod: 'E1', nom: 'Beton', birlik: 'm3', men_daraja: 1, ildiz: false, yuqori_yopiq: false, yuqori: null, pastki: [],
  hisob: { berilgan: 100, pastga: 60, ozimda: 40, yuqoriga_qabul: 30, yuqoriga_manba: 'sub_akt', pastdan_qabul: 20.35, pastda_kutilmoqda: 0, farq: 9.65 } };

describe('subpudrat zanjiri: javob chegarasi va yorliqlar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('{ ok: true } yolg‘iz kelsa oddiy xato (sahifa yiqilmaydi)', () => {
    expect(() => zanjirTekshir({ ok: true })).toThrow(/tugunlar/);
    expect(() => zanjirTekshir(null)).toThrow();
    expect(() => zanjirTekshir({ ok: true, tugunlar: [{ qator_id: 1 }] })).toThrow(/tugun shakli/);
    expect(zanjirTekshir({ ok: true, aloqa_id: 5, max_daraja: 4, tugunlar: [tugun] }).tugunlar).toHaveLength(1);
  });

  it('klient: server { ok: true } qaytarsa — ok:false, istisno yo‘q', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })));
    const r = await subZanjirOl(7, 5);
    expect(r.ok).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, aloqa_id: 5, max_daraja: 4, tugunlar: [tugun] }), { status: 200 })));
    const r2 = await subZanjirOl(7, 5);
    expect(r2.ok && r2.natija.tugunlar[0].hisob.farq).toBe(9.65);
  });

  it('klient: so‘rov bolim=sub_zanjir va aloqa_id bilan', async () => {
    const f = vi.fn(async (_u: string) => new Response(JSON.stringify({ ok: false, code: 'TOPILMADI', error: 'Aloqa topilmadi' }), { status: 200 }));
    vi.stubGlobal('fetch', f);
    const r = await subZanjirOl(7, 5);
    expect(r.ok).toBe(false);
    const url = String(f.mock.calls[0][0]);
    expect(url).toContain('bolim=sub_zanjir'); expect(url).toContain('aloqa_id=5'); expect(url).toContain('kompaniya_id=7');
  });

  it('farq holati: NULL noma‘lum (0 emas), ishorasi bo‘yicha', () => {
    expect(farqHolati(null)).toBe('nomalum');
    expect(farqHolati(undefined)).toBe('nomalum');
    expect(farqHolati(0)).toBe('teng');
    expect(farqHolati(9.65)).toBe('yuqori_kop');
    expect(farqHolati(-5)).toBe('past_kop');
  });

  it('hajm yaxlitlanmaydi (6 xonagacha), NULL — chiziqcha', () => {
    expect(hajmMatn(20.35).replace(/\s/g, '')).toBe('20,35');
    expect(hajmMatn(40.000001).replace(/\s/g, '')).toBe('40,000001');
    expect(hajmMatn(null)).toBe('—');
  });
});
