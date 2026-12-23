import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bahoKeyin, bahoNazoratTekshir, bahoSoraladimi, bahoTekshir, BAHO_SABAB, reytingSon, sababShart } from './baho';
import { daromad, holatQadamlari } from './holat-qatori';
import { joyEslab, joySaqla, raqamTozala, raqamYaroqli, takliflarimTekshir, taxminiyDaqiqa, tonnaOl, yukEgalariTekshir } from './yuk-topish';
import { ytBahoNazorat, ytBahoOl, ytTakliflarim, ytYukEgalari } from '../../api/t2-yuk-tashish';

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('mashina kiritish', () => {
  it('sig‘im: vergul ham, nuqta ham; 0, manfiy, matn va 100 dan katta — null', () => {
    expect([tonnaOl('1,5'), tonnaOl('20')]).toEqual([1.5, 20]);
    expect(['', '0', '-3', 'abc', '101'].map(tonnaOl)).toEqual([null, null, null, null, null]);
  });
  it('davlat raqami bitta ko‘rinishga keladi', () => {
    expect(raqamTozala('01 a 123-bc')).toBe('01A123BC');
    expect([raqamYaroqli('01 A 123 BC'), raqamYaroqli('abc'), raqamYaroqli('KAMAZ')]).toEqual([true, false, false]);
  });
  it('noma’lum masofa — vaqt ham noma’lum; joy xotirasi buzuq bo‘lsa — null', () => {
    expect([taxminiyDaqiqa(null), taxminiyDaqiqa(-1)]).toEqual([null, null]);
    expect(taxminiyDaqiqa(40)).toBe(60);
    joySaqla({ nom: 'Navoiy', p: { lat: 40.1, lng: 65.3 }, manba: 'nom' }); expect(joyEslab()?.nom).toBe('Navoiy');
    localStorage.setItem('haydovchi:qidiruv-joyi', '{"nom":5}'); expect(joyEslab()).toBeNull();
  });
});

describe('server javobi chegarada tekshiriladi', () => {
  it('faqat {ok:true} kelgan javob — JAVOB_NOTOGRI, sahifa yiqilmaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija: { ok: true } }))));
    for (const f of [() => ytYukEgalari([1]), ytTakliflarim, ytBahoOl, ytBahoNazorat]) expect(await f()).toEqual({ ok: false, code: 'JAVOB_NOTOGRI' });
  });
  it('noma’lum narx va baho — null, 0 emas', () => {
    expect(takliflarimTekshir({ takliflar: [{ id: 1, yuk_id: 2, natija: 'qarshi' }] })[0]).toMatchObject({ narx_qqs_siz: null, mening_narxim: null, yuk: '—' });
    expect(yukEgalariTekshir({ egalar: [{ yuk_id: 2 }] })[0]).toMatchObject({ nom: null, reyting: null, stir_tasdiqlangan: false });
    expect(() => takliflarimTekshir({ takliflar: [{ id: 1, yuk_id: 2, natija: 'boshqa_narsa' }] })).toThrow();
  });
});

describe('holat qatori', () => {
  const v = { qabul: '2026-12-23T08:00:00Z', keldi: '2026-12-23T09:00:00Z', yuklandi: '2026-12-23T09:30:00Z', yetkazildi: null };
  const joriy = (h: string | undefined, q: string | null) => holatQadamlari(h, q, v).find((x) => x.holat === 'joriy')?.kalit;
  it('har reys qadami bitta oddiy qadamga tushadi', () => {
    expect([joriy('elon', null), joriy('bron', 'bron'), joriy('bron', 'keldi'), joriy('bron', 'yuklandi'), joriy('yolda', 'yolda')]).toEqual(['elon', 'topildi', 'yuklash', 'yuklash', 'yolda']);
  });
  it('yetkazilganda hammasi o‘tgan; kelmagan qadamda vaqt yo‘q', () => {
    expect(holatQadamlari('yetkazildi', 'yetkazdi', v).every((x) => x.holat === 'otdi')).toBe(true);
    expect(holatQadamlari('bron', 'bron', v).filter((x) => x.holat === 'kutilmoqda').every((x) => x.vaqt === null)).toBe(true);
  });
});

describe('daromad', () => {
  it('Toshkent kuni va dushanbadan hafta; narxi yo‘q reys 0 bo‘lib qo‘shilmaydi', () => {
    // 2026-12-23 chorshanba, Toshkentda 00:30
    const d = daromad([
      { yetkazildi_vaqt: '2026-12-22T19:10:00Z', narx_qqs_siz: 100 }, { yetkazildi_vaqt: '2026-12-22T18:00:00Z', narx_qqs_siz: 200 },
      { yetkazildi_vaqt: '2026-12-20T18:00:00Z', narx_qqs_siz: 400 }, { yetkazildi_vaqt: '2026-12-22T19:20:00Z', narx_qqs_siz: null }, { yetkazildi_vaqt: null, narx_qqs_siz: 800 },
    ], '2026-12-22T19:30:00Z');
    expect(d).toEqual({ bugun: { soni: 2, summa: 100, narxsiz: 1 }, hafta: { soni: 3, summa: 300, narxsiz: 1 } });
  });
});

describe('baho', () => {
  it('1–3 yulduzga sabab shart; bahosizga son yo‘q', () => {
    expect([1, 3, 4, 5].map(sababShart)).toEqual([true, true, false, false]);
    expect([reytingSon(null), reytingSon('4.83')]).toEqual([null, '4,8']);
    for (const s of Object.values(BAHO_SABAB)) expect(s.some((x) => x.yaxshi) && s.some((x) => !x.yaxshi)).toBe(true);
  });
  it('keyinroq: bir marta, ertasiga eslatiladi, ikkinchi martadan keyin so‘ralmaydi', () => {
    const t0 = 1_800_000_000_000, kun = 86_400_000;
    expect(bahoSoraladimi(7, t0)).toBe(true); bahoKeyin(7, t0);
    expect([bahoSoraladimi(7, t0 + 1000), bahoSoraladimi(7, t0 + kun)]).toEqual([false, true]);
    bahoKeyin(7, t0 + kun); expect(bahoSoraladimi(7, t0 + 3 * kun)).toBe(false);
  });
  it('javob: tomoni noma’lum yozuv rad; nazorat ro‘yxati o‘qiladi', () => {
    expect(() => bahoTekshir({ kutilmoqda: [{ bron_id: 1, tomon: 'x' }] })).toThrow();
    expect(bahoTekshir({ kutilmoqda: [], mening: null })).toEqual({ kutilmoqda: [], mening: null });
    expect(bahoNazoratTekshir({ baholar: [{ id: 1, bron_id: 2, tomon: 'ega', ball: 1, sabablar: ['kech_keldi'], bekor_vaqt: null }] })[0]).toMatchObject({ ball: 1, bekor: false, kompaniya: null });
  });
});
