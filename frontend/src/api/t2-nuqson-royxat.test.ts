import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { kamchiliklarKeshdan, kamchiliklarOl, kamchilikKeshiniTozala } from './t2-nuqson-royxat';

type Javob = { ok?: boolean; error?: string; code?: string } & Record<string, unknown>;
const eslatma = { id: 1, turi: 'remark', sarlavha: 'Z1', matn: null, muhimlik: 'oddiy', muddat: null, holat: 'ochiq', raund: 1, obyekt_id: 9, joy: null, qator_id: null, aosr_id: null, manba: null, menga: true, kechikkan: false, qator_kod: null, qator_nom: null, foto_soni: 0, javob_matn: null, yopish_izoh: null, yaratildi: '2026-12-01' };
const nuqson = { id: 5, sarlavha: 'N1', tavsif: null, joy: null, muddat: '2026-12-10', masul_tomon: 'ijrochi', masul_nom: null, bildirgan_tomon: 'buyurtmachi', bildirgan_nom: 'X', holat: 'ochiq', izoh: null, versiya: 1, yaratildi: '2026-12-01', kechikkan: true, bitim_id: 4 };
const boshqaBitimNuqson = { ...nuqson, id: 6, bitim_id: 99 };
const bitim = { id: 4, mening_rolim: 'ijrochi', obyektlar: [{ id: 9, nom: 'A' }] };

/** URL bo'yicha javob beruvchi soxta fetch. */
function fetchOrnat(j: { tomon?: Javob; bitimlar?: Javob; nuqsonlar?: Javob; kafolat?: Javob }) {
  const f = vi.fn(async (url: string) => {
    const u = String(url);
    const d = u.startsWith('/api/tomon') ? j.tomon : u.includes('kafolat_nuqson=1') ? j.kafolat ?? { ok: false, code: 'FUNKSIYA_YOQ', error: 'yoqilmagan' } : u.includes('nuqsonlar=1') ? j.nuqsonlar : j.bitimlar;
    return { status: 200, text: async () => JSON.stringify(d ?? { ok: false, error: 'yoq' }), json: async () => d ?? { ok: false, error: 'yoq' } } as unknown as Response;
  });
  vi.stubGlobal('fetch', f);
  return f;
}
beforeEach(() => kamchilikKeshiniTozala());
afterEach(() => vi.unstubAllGlobals());

describe('kamchiliklarOl', () => {
  it('uch manba bitta shaklga keladi; boshqa obyekt bitimi nuqsoni tushadi', async () => {
    fetchOrnat({ tomon: { ok: true, natija: { eslatmalar: [eslatma] } }, bitimlar: { ok: true, bitimlar: [bitim] }, nuqsonlar: { ok: true, nuqsonlar: [nuqson, boshqaBitimNuqson] } });
    const r = await kamchiliklarOl(3, 9);
    expect(r.yetishmaydi).toEqual([]);
    expect(r.royxat.map((k) => k.kalit).sort()).toEqual(['bitim_nuqson:5', 'murojaat:1']);
    expect(r.royxat.find((k) => k.kalit === 'bitim_nuqson:5')?.menga).toBe(true);
  });

  it('ruxsat yo‘q manba: qolgani ko‘rinadi, yetishmagan manba aytiladi (bo‘sh ro‘yxat emas)', async () => {
    fetchOrnat({ tomon: { ok: false, error: 'Ruxsat yo‘q', code: 'RUXSAT_YOQ' }, bitimlar: { ok: true, bitimlar: [bitim] }, nuqsonlar: { ok: true, nuqsonlar: [nuqson] } });
    const r = await kamchiliklarOl(3, 9);
    expect(r.royxat).toHaveLength(1);
    expect(r.yetishmaydi).toHaveLength(1);
    expect(r.yetishmaydi[0].manba).toBe('eslatmalar');
  });

  it('bitim manbasi o‘qilmasa nuqsonlar yetishmagan deb belgilanadi', async () => {
    fetchOrnat({ tomon: { ok: true, natija: { eslatmalar: [eslatma] } }, bitimlar: { ok: false, error: 'xato' }, nuqsonlar: { ok: true, nuqsonlar: [nuqson] } });
    const r = await kamchiliklarOl(3, 9);
    expect(r.royxat.map((k) => k.kalit)).toEqual(['murojaat:1']);
    expect(r.yetishmaydi.map((y) => y.manba)).toEqual(['nuqsonlar']);
  });

  it('faqat { ok: true } javoblari: sahifa yiqilmaydi, «kamchilik yo‘q» ham chiqmaydi (xato ko‘tariladi)', async () => {
    fetchOrnat({ tomon: { ok: true }, bitimlar: { ok: true }, nuqsonlar: { ok: true } });
    await expect(kamchiliklarOl(3, 9)).rejects.toThrow();
  });

  it('bitta manba { ok: true } bo‘lsa — shu manba yetishmaydi, qolgani ishlaydi', async () => {
    fetchOrnat({ tomon: { ok: true }, bitimlar: { ok: true, bitimlar: [bitim] }, nuqsonlar: { ok: true, nuqsonlar: [nuqson] } });
    const r = await kamchiliklarOl(3, 9);
    expect(r.yetishmaydi.map((y) => y.manba)).toEqual(['eslatmalar']);
    expect(r.royxat).toHaveLength(1);
  });

  it('shartnoma kafolat nuqsoni yagona ro‘yxatga tushadi; o‘qilmasa aytiladi, serverda yoqilmagan bo‘lsa jim', async () => {
    const asos = { tomon: { ok: true, natija: { eslatmalar: [eslatma] } }, bitimlar: { ok: true, bitimlar: [bitim] }, nuqsonlar: { ok: true, nuqsonlar: [nuqson] } };
    const kaf = { id: 70, shartnoma_id: 12, yonalish: 'debitor', obyekt_id: 9, sarlavha: 'Tom oqadi', aniqlangan_sana: '2026-12-01', muddat: '2026-12-05', holat: 'jarayonda', versiya: 2, bildirgan_nom: 'DUK', kechikkan: true };
    fetchOrnat({ ...asos, kafolat: { ok: true, nuqsonlar: [kaf] } });
    expect((await kamchiliklarOl(3, 9)).royxat.find((k) => k.manba === 'kafolat')).toMatchObject({ kalit: 'bitim_nuqson:70', holat: 'ochiq', menga: true, havola: '/admin/shartnoma-liniya?shartnoma=12&kafolat=1' });
    fetchOrnat({ ...asos, kafolat: { ok: true, nuqsonlar: [{ ...kaf, holat: 'boshqa' }] } });
    expect((await kamchiliklarOl(3, 9)).yetishmaydi.map((y) => y.manba)).toEqual(['kafolat']); // buzuq qator jimgina tushib qolmaydi
    fetchOrnat(asos); expect((await kamchiliklarOl(3, 9)).yetishmaydi).toEqual([]);
  });

  it('hamma manba ruxsatsiz: HTTP_403 kodli xato', async () => {
    fetchOrnat({ tomon: { ok: false, error: 'ruxsat yo‘q' }, bitimlar: { ok: false, error: 'ruxsat yo‘q' }, nuqsonlar: { ok: false, error: 'ruxsat' } });
    await expect(kamchiliklarOl(3, 9)).rejects.toMatchObject({ code: 'HTTP_403' });
  });

  it('server chegarasiga yetsa «to‘liq emas» belgisi', async () => {
    fetchOrnat({ tomon: { ok: true, natija: { eslatmalar: Array.from({ length: 200 }, (_, i) => ({ ...eslatma, id: i + 1 })) } }, bitimlar: { ok: true, bitimlar: [] }, nuqsonlar: { ok: true, nuqsonlar: [] } });
    expect((await kamchiliklarOl(3, 9)).toliqEmas).toBe(true);
  });
});

describe('kesh', () => {
  it('bir obyekt uchun manbalar BIR marta o‘qiladi (60 s ichida), xato keshlanmaydi', async () => {
    const f = fetchOrnat({ tomon: { ok: true, natija: { eslatmalar: [eslatma] } }, bitimlar: { ok: true, bitimlar: [bitim] }, nuqsonlar: { ok: true, nuqsonlar: [nuqson] } });
    await Promise.all([kamchiliklarKeshdan(3, 9, 1000), kamchiliklarKeshdan(3, 9, 2000)]);
    await kamchiliklarKeshdan(3, 9, 30_000);
    expect(f).toHaveBeenCalledTimes(4); // eslatmalar, bitimlar, bitim nuqsonlari, kafolat nuqsonlari
    await kamchiliklarKeshdan(3, 9, 70_000);
    expect(f).toHaveBeenCalledTimes(8);
    kamchilikKeshiniTozala();
    fetchOrnat({ tomon: { ok: true }, bitimlar: { ok: true }, nuqsonlar: { ok: true } });
    await expect(kamchiliklarKeshdan(3, 10, 1)).rejects.toThrow();
    const g = fetchOrnat({ tomon: { ok: true, natija: { eslatmalar: [] } }, bitimlar: { ok: true, bitimlar: [] }, nuqsonlar: { ok: true, nuqsonlar: [] } });
    await kamchiliklarKeshdan(3, 10, 2);
    expect(g).toHaveBeenCalledTimes(4);
  });
});
