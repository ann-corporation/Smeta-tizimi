import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import {
  aktVaraqJuftligi, aosrReestrTekshir, aosrTekshir, faqatIshlar, nomXilmaXilligi, normativIboralar, raqamUslubiFarqi,
  sanadagiImzochi, sertifikatsizMaterial, topilmaXulosa, xonaBelgilari, xonaSolishtir, type TekshiruvAkt,
} from './aosr-tekshiruv';
import { aosrKitobExcel, type AosrKirish } from './aosr-export';

const BUGUN = '2026-12-22';
const toliq = (o: Partial<TekshiruvAkt> = {}): TekshiruvAkt => ({
  id: 1, tur: 'aosr', raqam: 'A-0001', sana: '2026-12-10', boshlanish_sana: '2026-12-01', tugash_sana: '2026-12-09', holat: 'yangi',
  ish_nomi: 'Устройство бетонной подготовки', ish_tavsifi: 'Выполнена бетонная подготовка — 12,5 м3 в помещении 141',
  materiallar: 'Бетон В7,5 (сертификат № 5)', chetlanishlar: 'Нет', keyingi_ishlar: 'Армирование',
  komissiya: [{ rol: 'smo', fio: 'Test Bir', lavozim: 'Прораб' }, { rol: 'texnadzor', fio: 'Test Ikki', lavozim: 'Технадзор' }],
  boglangan_ish_soni: 1, pdf_url: 'x.pdf', generator_akt_id: 'g1', ...o,
});
const kodlar = (a: TekshiruvAkt, k = {}) => aosrTekshir(a, { bugun: BUGUN, ...k }).map((x) => x.kod);

describe('A-02 sanalar', () => {
  it('toliq akt toza', () => expect(kodlar(toliq())).toEqual([]));
  it('sanasiz, teskari, kelajak, tugash aktdan keyin', () => {
    expect(kodlar(toliq({ sana: null }))).toContain('sana_yoq');
    expect(kodlar(toliq({ boshlanish_sana: '2026-12-09', tugash_sana: '2026-12-01' }))).toContain('sana_teskari');
    expect(kodlar(toliq({ sana: '2027-01-05' }))).toContain('sana_kelajak');
    const t = aosrTekshir(toliq({ tugash_sana: '2026-12-15' }), { bugun: BUGUN });
    expect(t.find((x) => x.kod === 'tugash_aktdan_keyin')?.daraja).toBe('ogoh');
  });
});

describe('A-01 ish smetada va faktda', () => {
  it('bog‘lanmagan, smetada yo‘q, faktda yo‘q; kontekst yo‘q — jim', () => {
    expect(kodlar(toliq({ boglangan_ish_soni: 0 }))).toContain('ish_boglanmagan');
    const ctx = { bogQatorlar: new Map([[1, [10, 11, 12]]]), smetaQatorlar: new Set([10, 11]), faktHajm: new Map<number, number | null>([[10, 5], [11, null]]) };
    const t = aosrTekshir(toliq(), { bugun: BUGUN, ...ctx });
    expect(t.find((x) => x.kod === 'ish_smetada_yoq')?.son).toBe(1);
    expect(t.find((x) => x.kod === 'ish_faktda_yoq')?.son).toBe(1); // 12 xaritada yo'q - noma'lum, jim
    expect(kodlar(toliq({ boglangan_ish_soni: undefined }))).not.toContain('ish_boglanmagan');
  });
});

describe('A-03 imzochilar', () => {
  it('komissiyasiz, FIO yo‘q, lavozim yo‘q', () => {
    expect(kodlar(toliq({ komissiya: [] }))).toContain('komissiya_yoq');
    expect(kodlar(toliq({ komissiya: [{ rol: 'smo', fio: '' }] }))).toContain('komissiya_yoq');
    const t = aosrTekshir(toliq({ komissiya: [{ rol: 'smo', fio: 'A B' }, { rol: 'texnadzor', fio: '' }] }), { bugun: BUGUN });
    expect(t.map((x) => x.kod)).toEqual(expect.arrayContaining(['imzochi_fio_yoq', 'imzochi_lavozim_yoq']));
  });
  it('akt sanasidagi imzochi: almashgan kishi', () => {
    const davr = [
      { rol: 'texnadzor', fio: 'Eski Kishi', dan: '2026-01-01', gacha: '2026-11-30' },
      { rol: 'texnadzor', fio: 'Test Ikki', dan: '2026-12-01', gacha: null },
      { rol: 'texnadzor', fio: 'Razdel Kishi', razdel_id: 5, dan: '2026-01-01', gacha: null },
    ];
    expect(sanadagiImzochi(davr, 'texnadzor', '2026-06-01')?.fio).toBe('Eski Kishi');
    expect(sanadagiImzochi(davr, 'texnadzor', '2026-12-10')?.fio).toBe('Test Ikki');
    expect(sanadagiImzochi(davr, 'texnadzor', '2026-12-10', 5)?.fio).toBe('Razdel Kishi');
    expect(sanadagiImzochi(davr, 'texnadzor', null)).toBeNull();
    expect(kodlar(toliq(), { imzochiDavrlari: davr })).toEqual([]);
    expect(kodlar(toliq({ sana: '2026-06-01', boshlanish_sana: '2026-05-01', tugash_sana: '2026-05-20' }), { imzochiDavrlari: davr })).toContain('imzochi_davr_mos_emas');
  });
});

describe('material, protokol, PDF, kalit', () => {
  it('sertifikatsiz material va protokol', () => {
    expect(sertifikatsizMaterial('Бетон (серт. № 5); Арматура А500')).toEqual(['Арматура А500']);
    const t = aosrTekshir(toliq({ materiallar: 'Арматура А500' }), { bugun: BUGUN, labYetishmaydi: new Map([[1, ['beton']]]) });
    expect(t.map((x) => x.kod)).toEqual(expect.arrayContaining(['material_sertifikat_yoq', 'protokol_yoq']));
    expect(kodlar(toliq({ materiallar: '' }))).toContain('material_yoq');
  });
  it('PDF va generator kaliti — faqat ma’lumot', () => {
    const t = aosrTekshir(toliq({ pdf_url: null, generator_akt_id: null }), { bugun: BUGUN });
    expect(t.filter((x) => x.daraja === 'malumot').map((x) => x.kod)).toEqual(['pdf_yoq', 'generator_kalit_yoq']);
    expect(topilmaXulosa(t)).toEqual({ xato: 0, ogoh: 0, malumot: 2 });
  });
});

describe('A-08 matn', () => {
  it('uchala ibora ogohlantiriladi', () => {
    expect(normativIboralar('толщина не менее 100 мм, следует уложить, будет выполнено')).toEqual(expect.arrayContaining(['не менее', 'следует', 'будет / будут']));
    const t = aosrTekshir(toliq({ ish_tavsifi: 'Бетонирование выполняется слоями, не менее 10 см, будет принято' }), { bugun: BUGUN });
    const m = t.find((x) => x.kod === 'matn_normativ');
    expect(m?.tafsilot).toContain('не менее'); expect(m?.tafsilot).toContain('будет');
    expect(t.map((x) => x.kod)).toContain('matn_zamon');
  });
  it('o‘lchamsiz tavsif', () => {
    expect(kodlar(toliq({ ish_tavsifi: 'Выполнена кладка стен' }))).toContain('matn_olcham_yoq');
    expect(kodlar(toliq({ ish_tavsifi: 'Выполнена кладка стен — 40 м3' }))).not.toContain('matn_olcham_yoq');
    // Smeta birligi lotincha yozilgan bo'lsa ham o'lcham bor.
    for (const b of ['m3', 'm2', 'tn', 'sht']) expect(kodlar(toliq({ ish_tavsifi: `Beton quyish — 8 ${b}` }))).not.toContain('matn_olcham_yoq');
  });
});

describe('A-09 xona', () => {
  it('xona, o‘q, belgi ajratiladi va solishtiriladi', () => {
    expect(xonaBelgilari('в помещении 141, в осях А-Б/1-3, отм. +3,600').map((x) => `${x.tur}:${x.qiymat}`)).toEqual(['xona:141', 'oq:а-б/1-3', 'belgi:+3.600']);
    const f = xonaSolishtir('Устройство пола в пом. 141', [{ nom: 'Чертеж АР-3', matn: 'пом. 142 план' }, { nom: 'ИС-1', matn: 'пом. 141' }, { nom: 'Bo‘sh', matn: '' }]);
    expect(f).toEqual([{ tur: 'xona', qiymat: '141', yoqManba: 'Чертеж АР-3' }]);
    const t = aosrTekshir(toliq(), { bugun: BUGUN, chizmaMatnlari: [{ nom: 'АР-3', matn: 'план 1 этажа' }] });
    expect(t.find((x) => x.kod === 'xona_mos_emas')?.tafsilot).toContain('141');
  });
});

describe('A-06 ИС varaq ikki tomonlama', () => {
  it('aktsiz varaq va varaqsiz akt', () => {
    const akt = [toliq({ id: 1 }), toliq({ id: 2, raqam: 'A-0002' }), toliq({ id: 3, holat: 'bekor' })];
    const v = [{ id: 10, aosr_ids: [1] }, { id: 11, aosr_ids: [] }];
    expect(aktVaraqJuftligi(akt, v)).toEqual({ aktVaraqsiz: [2], varaqAktsiz: [11] });
    expect(kodlar(toliq({ id: 2 }), { isVaraqlar: v })).toContain('is_varaq_yoq');
    expect(kodlar(toliq({ id: 1 }), { isVaraqlar: v })).not.toContain('is_varaq_yoq');
  });
});

describe('raqam va nom uslubi', () => {
  it('uslub farqi va nom xilma-xilligi', () => {
    const r = raqamUslubiFarqi([{ id: 1, raqam: 'A-0001' }, { id: 2, raqam: 'A-0002' }, { id: 3, raqam: '3' }, { id: 4, raqam: '' }, { id: 5, raqam: 'A-9', holat: 'bekor' }]);
    expect(r).toEqual({ raqamsiz: [4], farqli: [3], asosiyUslub: 'A-#' });
    expect(nomXilmaXilligi([{ id: 1, ish_nomi: 'Устройство пола' }, { id: 2, ish_nomi: 'устройство  пола.' }, { id: 3, ish_nomi: 'Другое' }])).toEqual([[1, 2]]);
  });
});

describe('A-12 faqat ishlar', () => {
  it('resurs qatorlari sanalmaydi', () => {
    const c = [{ kat: 'МАТ' }, { kat: 'ob' }, { kat: null }, { kat: 'МАШ' }];
    expect(faqatIshlar(c)).toHaveLength(2);
  });
});

describe('reestr ko‘rsatkichlari (qabul)', () => {
  it('bog‘lanmagan %, sanasiz, komissiyasiz; `{ok:true}`-ga o‘xshash bo‘sh kirish yiqilmaydi', () => {
    const akt = [toliq({ id: 1 }), toliq({ id: 2, boglangan_ish_soni: 0, sana: null, komissiya: [] }), toliq({ id: 3, holat: 'bekor', boglangan_ish_soni: 0 })];
    const r = aosrReestrTekshir(akt, { bugun: BUGUN });
    expect(r.korsatkich).toMatchObject({ jami: 2, boglanmagan: 1, boglanmaganUlush: 0.5, sanasiz: 1, komissiyasiz: 1, xatoli: 1, pdfli: 2, kalitli: 2 });
    expect(aosrReestrTekshir([]).korsatkich.boglanmaganUlush).toBeNull();
  });
});

describe('62 aktli sinov (sintetik): yaratiladi, qayta o‘qiladi, tekshiruv bilan mos', () => {
  const TURLAR: Array<NonNullable<AosrKirish['tur']>> = ['aosr', 'ustanovka', 'sinov', 'oraliq_qabul'];
  const sintetik = Array.from({ length: 62 }, (_, i): AosrKirish => ({
    tur: TURLAR[i % 4], raqam: String(i + 1), sana: '2026-12-10', ishNomi: `Работа синтетическая ${i + 1}`, obyektNomi: 'Синтетический объект',
    ishTavsifi: `Выполнено ${i + 1} м3`, materiallar: `Материал ${i + 1} (серт. № ${i + 1})`, boshlanishSana: '2026-12-01', tugashSana: '2026-12-09',
    komissiya: [{ rol: 'smo', fio: `Тест ${i + 1}`, lavozim: 'Прораб' }],
  }));
  it('kitob 62 varaq; har varaqda raqam, sana va FIO; tekshiruv toza', async () => {
    const bytes = await aosrKitobExcel(sintetik);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    const asosiy = wb.worksheets.filter((w) => { let bor = false; w.eachRow((r) => r.eachCell((c) => { if (typeof c.value === 'string' && /^АКТ /.test(c.value)) bor = true; })); return bor; });
    expect(asosiy).toHaveLength(62);
    asosiy.forEach((w, i) => {
      const m: string[] = [];
      w.eachRow((r) => r.eachCell((c) => { if (typeof c.value === 'string') m.push(c.value); }));
      expect(m.some((x) => /^АКТ .*№ ?/.test(x) && x.includes(`№ ${i + 1}`))).toBe(true);
      expect(m).toContain(`Работа синтетическая ${i + 1}`);
      expect(m).toContain('«10» декабря 2026 г.');
      expect(m.some((x) => x.includes(`Тест ${i + 1}`))).toBe(true);
    });
    const akt = sintetik.map((s, i) => toliq({ id: i + 1, raqam: String(i + 1), ish_nomi: s.ishNomi, ish_tavsifi: s.ishTavsifi, materiallar: s.materiallar, komissiya: [...s.komissiya] }));
    const r = aosrReestrTekshir(akt, { bugun: BUGUN });
    expect(r.korsatkich).toMatchObject({ jami: 62, xatoli: 0, sanasiz: 0, komissiyasiz: 0 });
    expect(r.raqam).toEqual({ raqamsiz: [], farqli: [], asosiyUslub: '#' });
  });
});
