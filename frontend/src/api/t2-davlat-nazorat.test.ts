import { afterEach, describe, expect, it, vi } from 'vitest';
import { davlatKartaOl, davlatPasportOl } from './t2-davlat-nazorat';
import { labNatijalarOl, labStolOl, sorovlarOl } from './t2-lab-sorov';
import { pulKalitlari } from '../lib/nazorat/davlat-nazorat';

type Javob = unknown;
/** URL (bolim) bo'yicha javob beruvchi soxta fetch. */
function soxta(xarita: Record<string, Javob>) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = new URL(url, 'http://x');
    const kalit = `${u.pathname.replace('/api/', '')}:${u.searchParams.get('bolim')}`;
    const j = kalit in xarita ? xarita[kalit] : { ok: true };
    return { status: 200, text: async () => JSON.stringify(j) } as Response;
  }));
}
afterEach(() => vi.unstubAllGlobals());

const aloqa = (id: number, rol: string, holat = 'faol') => ({ id, holat, qarshi_rol: rol, men_rol: 'pudratchi', qarshi_nom: 'GASN' });

describe('davlatKartaOl', () => {
  it('inspeksiya aloqasi yo‘q: ulanmagan', async () => {
    soxta({ 'tomon:aloqalar': [aloqa(1, 'zakazchik')] });
    const r = await davlatKartaOl(1, 5);
    expect(r).toEqual({ ok: true, natija: { ulangan: false, predpisaniyalar: [] } });
  });
  it('faqat inspeksiya predpisaniyalari, shu obyektga', async () => {
    soxta({
      'tomon:aloqalar': [aloqa(1, 'inspeksiya'), aloqa(2, 'texnadzor')],
      'tomon:murojaatlar': [{ id: 10, turi: 'predpisaniya' }, { id: 11, turi: 'savol' }],
      'tomon:eslatmalar': { eslatmalar: [{ id: 10, sarlavha: 'a', holat: 'ochiq', yaratildi: '2026-12-01' }, { id: 12, sarlavha: 'texnadzor', holat: 'ochiq', yaratildi: '2026-12-01' }, { id: 11, sarlavha: 'savol', holat: 'ochiq', yaratildi: '2026-12-01' }] },
    });
    const r = await davlatKartaOl(1, 5);
    expect(r.ok && r.natija.predpisaniyalar.map((x) => x.id)).toEqual([10]);
  });
  it('{ ok: true } faqat: yiqilmaydi, oddiy xato', async () => {
    soxta({ 'tomon:aloqalar': [aloqa(1, 'inspeksiya')] }); // qolgan hamma bo'lim = { ok: true }
    const r = await davlatKartaOl(1, 5);
    expect(r.ok).toBe(false);
    soxta({});
    const r2 = await davlatKartaOl(1, 5);
    expect(r2.ok).toBe(false);
  });
});

describe('davlatPasportOl', () => {
  it('{ ok: true } faqat: sahifa yiqilmaydi, har bo‘lim xato matni bilan', async () => {
    soxta({});
    const p = await davlatPasportOl(1, 5);
    expect(p.obyekt).toBeNull();
    expect(p.hujjat).toBeNull();
    expect(p.lab).toEqual([]);
    expect(Object.keys(p.xatolar).sort()).toEqual(['aosr', 'lab', 'obyekt', 'predpisaniya', 'tashrif']);
  });
  it('pul serverdan kelsa ham pasportga o‘tmaydi', async () => {
    soxta({
      'tomon:obyektlar': [{ aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'P', qarshi_rol: 'pudratchi', obyekt_id: 5, obyekt_nom: 'Maktab', kutayotgan_taqdim: 0, shartnoma: { summa_bez_nds: 1e9 }, f2: { jami: 5e8 } }],
      'tomon:nazorat_aosr_stol': { qatorlar: [{ holat: 'qabul', ochiq_remark: 0, lab_soni: 1 }] },
      'laboratoriya:natija_royxat': [{ id: 1, sinov_nom: 'Beton', natija: 'mos', obyekt_id: 5, summa: 777, invoys_raqam: 'X' }],
      'tomon:eslatmalar': { eslatmalar: [{ id: 3, turi: 'predpisaniya', sarlavha: 's', holat: 'ochiq', yaratildi: '2026-12-01', summa: 5 }] },
      'tomon:tekshiruvlar': [],
    });
    const p = await davlatPasportOl(1, 5);
    expect(p.xatolar).toEqual({});
    expect(p.obyekt?.obyekt_nom).toBe('Maktab');
    expect(pulKalitlari({ o: p.obyekt, h: p.hujjat, l: p.lab })).toEqual([]);
    expect(JSON.stringify(p.lab)).not.toContain('777');
  });
});

describe('laboratoriya API chegarasi (qoida 16)', () => {
  it('{ ok: true } faqat: ro‘yxatlar xato qaytaradi, massiv emas', async () => {
    soxta({});
    expect((await sorovlarOl(1, { yonalish: 'kelgan' })).ok).toBe(false);
    expect((await labNatijalarOl(1)).ok).toBe(false);
    expect((await labStolOl(1)).ok).toBe(false);
  });
  it('to‘g‘ri javob o‘tadi', async () => {
    soxta({ 'laboratoriya:royxat': [{ id: 1 }], 'laboratoriya:stol': { qatorlar: [], jami: { hammasi: 0 } } });
    expect((await sorovlarOl(1, { yonalish: 'kelgan' })).ok).toBe(true);
    expect((await labStolOl(1)).ok).toBe(true);
  });
});
