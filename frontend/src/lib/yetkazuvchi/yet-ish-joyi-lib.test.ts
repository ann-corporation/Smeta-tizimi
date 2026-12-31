import { describe, expect, it } from 'vitest';
import type { PraysQator, QabulQarzi } from '../../api/t2-yetkazuvchi';
import { birinchiQadamlar } from './birinchi-qadamlar';
import { izohTozasi, jonatmaIzohi, jonatmaOqi, miqdorMatni } from './jonatma';
import { elonTop, praysAjrat, praysdanTop, sonOqi } from './prays';
import { qabulSummasi, solishtirmalar } from './solishtirma';
import type { XaridorQarzi } from './qarz';

describe('prays: raqam o‘qish', () => {
  it.each<[string | undefined, unknown]>([
    ['1 150 000,50', 1150000.5], ['1.150.000', 1150000], ['1,150,000', 1150000], ['1,150,000.5', 1150000.5], ['1.150.000,5', 1150000.5], ['1150', 1150], ['0,125', 0.125], ['12%', 12], ['', null], [undefined, null],
    ['1,150', 'noaniq'], ['985.000', 'noaniq'], ['1 150,250', 1150.25], ['-5', -5],
  ])('%s', (s, kutilgan) => expect(sonOqi(s)).toBe(kutilgan));
  it.each(['12x', '1.2.3', '1,15,000', '1.150,000.5', '--5'])('raqam emas: %s', (s) => expect(sonOqi(s)).toBeNaN());
});

describe('prays: qo‘yish', () => {
  it('Excel katagidagi qo‘shtirnoq va qator uzilishi bitta mahsulot; dyuym belgisi buzilmaydi', () => {
    const s = praysAjrat('"Truba ""PN16""\nd50"\tм\t100\n½" kran\tшт\t200');
    expect(s.map((x) => x.qator?.nom)).toEqual(['Truba "PN16" d50', '½" kran']);
    expect(s[1].satr).toBe(3);
  });
  it('takror, noaniq raqam va birliksiz qator — xato; saqlanadigan qator bermaydi', () => {
    const s = praysAjrat('Qum\tм3\t100\nQUM\tм3\t120\nSement\tт\t1,150\nArmatura\t\t5');
    expect(s[1]).toMatchObject({ qator: null, xato: 'Takror: shu mahsulot {n}-qatorda bor', n: 1 });
    expect(s[2].xato).toContain('Raqam noaniq');
    expect(s[3].xato).toBe('Birligi yozilmagan');
  });
  it('500 dan ortiq qator kesib tashlanmaydi — hammasi qaytadi (ekran sababini aytadi)', () => {
    expect(praysAjrat(Array.from({ length: 501 }, (_, i) => `Mahsulot ${i}\tшт\t1`).join('\n'))).toHaveLength(501);
  });
});

const p = (id: number, nom: string, birlik: string, narx: number | null): PraysQator => ({ id, nom, birlik, narx, qqs_foiz: 12, zaxira: null, yetkazish: null });
describe('prays-listdan narx', () => {
  it('lotin/kirill va birlik yozuvi farqsiz topiladi', () => expect(praysdanTop([p(1, 'Цемент М400', 'т', 900)], 'Sement M-400', 'тн')?.narx).toBe(900));
  it('ikki mos mahsulot, narxsiz yoki 0 narx — taklif qilinmaydi', () => {
    expect(praysdanTop([p(1, 'Sement M400', 'т', 900), p(2, 'Цемент М400', 'т', 950)], 'Sement M400', 'т')).toBeNull();
    expect(praysdanTop([p(1, 'Sement M400', 'т', null)], 'Sement M400', 'т')).toBeNull();
    expect(praysdanTop([p(1, 'Sement M400', 'т', 0)], 'Sement M400', 'т')).toBeNull();
    expect(praysdanTop([p(1, 'Sement M400', 'т', 900)], 'Sement M500', 'т')).toBeNull();
  });
  it('o‘z e’loni: faol afzal, xizmat e’loni olinmaydi', () => {
    const e = (id: number, holat: string, tur = 'tovar') => ({ id, sarlavha: 'Beton M300', birlik: 'м3', holat, tur });
    expect(elonTop([e(1, 'toxtatilgan'), e(2, 'faol'), e(9, 'faol', 'xizmat')], 'beton m300', 'м3')?.id).toBe(2);
    expect(elonTop([e(1, 'faol')], 'Beton M350', 'м3')).toBeNull();
  });
});

describe('jo‘natma yozuvi', () => {
  const qator = [{ nom: 'Beton M300', birlik: 'м3' }, { nom: 'Qum; yuvilgan', birlik: 'т' }];
  it('yozilgani aynan qayta o‘qiladi; ajratgich belgilari yozuvni buzmaydi', () => {
    const miqdor = miqdorMatni([{ ...qator[0], miqdor: '172,5' }, { ...qator[1], miqdor: '0' }])!;
    const izoh = jonatmaIzohi('Eshik oldiga', { raqam: '15', sana: '2026-12-28', miqdor, transport: '01 A 123 · BC', haydovchi: 'Sinov\nHaydovchi' });
    expect(jonatmaOqi(izoh, qator)).toEqual({ raqam: '15', sana: '2026-12-28', transport: '01 A 123 BC', haydovchi: 'Sinov Haydovchi', miqdorlar: [172.5, 0] });
    expect(izohTozasi(izoh)).toBe('Eshik oldiga');
  });
  it('oxirgi yozuv olinadi; transport yozilmagan — null; yozuv yo‘q — null', () => {
    const bir = jonatmaIzohi(null, { raqam: '1', sana: '2026-12-01', miqdor: '1) Beton M300: 1 м3' });
    expect(jonatmaOqi(jonatmaIzohi(bir, { raqam: '2', sana: '2026-12-02', miqdor: '1) Beton M300: 2 м3' }), [qator[0]])).toMatchObject({ raqam: '2', transport: null, haydovchi: null, miqdorlar: [2] });
    expect(jonatmaOqi('Eshik oldiga', qator)).toBeNull();
  });
  it('eski raqamsiz yozuv o‘qiladi; buyurtmaga mos kelmagan miqdor taxmin qilinmaydi', () => {
    expect(jonatmaOqi('Yuk xati № 15 · 05.01.2026 · Beton M300: 10 м3', [qator[0]])?.miqdorlar).toEqual([10]);
    expect(jonatmaOqi('Yuk xati № 15 · 05.01.2026 · ikki mashina', qator)?.miqdorlar).toEqual([null, null]);
  });
  it('uzun buyurtma: nomsiz qisqa shakl ham to‘liq o‘qiladi; sig‘masa null (yarmi yozilmaydi)', () => {
    const kop = Array.from({ length: 60 }, (_, i) => ({ nom: `Juda uzun nomli mahsulot ${i}`, birlik: 'шт', miqdor: String(i + 1) }));
    const m = miqdorMatni(kop)!;
    expect(m.length).toBeLessThanOrEqual(1500);
    expect(jonatmaOqi(jonatmaIzohi(null, { raqam: '3', sana: '2026-12-03', miqdor: m }), kop)?.miqdorlar).toEqual(kop.map((_, i) => i + 1));
    expect(miqdorMatni(Array.from({ length: 400 }, () => kop[0]))).toBeNull();
  });
});

describe('solishtirma', () => {
  const x = (o: Partial<QabulQarzi>): QabulQarzi => ({ buyurtma_id: 1, xaridor_kompaniya_id: 2, xaridor_nom: 'Xaridor', holat: 'qabul_qilindi_yakuniy', yaratildi: '2026-12-01T00:00:00Z', qqs_foiz: 12, yetkazish_narx: null, valyuta: 'UZS', tolov_sharti: null, qabul_yozilgan: true, qabul: [{ miqdor: 10, narx: 100 }], ...o });
  const tl = (o: Partial<XaridorQarzi> = {}): XaridorQarzi => ({ xaridorId: 2, nom: 'Xaridor', buyurtmalar: 1, qabul: 1120, tolangan: 1000, qarz: 120, sabab: null, ...o });
  it('noma’lum narx yoki yozilmagan qabul — null; hammasi shikast — 0 (qarz yo‘q)', () => {
    expect(qabulSummasi(x({}))).toBe(1120);
    expect(qabulSummasi(x({ qabul: [{ miqdor: 10, narx: null }] }))).toBeNull();
    expect(qabulSummasi(x({ qabul_yozilgan: false, qabul: [] }))).toBeNull();
    expect(qabulSummasi(x({ qabul: [] }))).toBe(0);
  });
  it('qoldiq faqat to‘langan ma’lum bo‘lsa', () => {
    expect(solishtirmalar([x({})], true, [tl()])[0]).toMatchObject({ jami: 1120, tolangan: 1000, qoldiq: 120, sabab: null, xaridorQarzi: null });
    expect(solishtirmalar([x({})], true, [tl({ tolangan: null, qarz: null, sabab: 'Xaridor to‘lov holatini sizga ochmagan' })])[0]).toMatchObject({ jami: 1120, tolangan: null, qoldiq: null, sabab: 'Xaridor to‘lov holatini sizga ochmagan' });
    expect(solishtirmalar([x({})], true, null)[0]).toMatchObject({ qoldiq: null, sabab: 'To‘lov holati o‘qilmadi' });
  });
  it('to‘liq bo‘lmagan ro‘yxat, noma’lum summa va valyutada qoldiq chiqarilmaydi', () => {
    expect(solishtirmalar([x({})], false, [tl()])[0].qoldiq).toBeNull();
    expect(solishtirmalar([x({}), x({ buyurtma_id: 2, qabul: [{ miqdor: 1, narx: null }] })], true, [tl()])[0]).toMatchObject({ jami: null, qoldiq: null });
    const g = solishtirmalar([x({}), x({ buyurtma_id: 2, valyuta: 'USD' })], true, [tl()]);
    expect(g.map((s) => [s.valyuta, s.qoldiq])).toEqual([['UZS', null], ['USD', null]]);
  });
  it('QQS stavkasi yozilmagan buyurtma: QQSsiz summa ko‘rinadi, 12% taxmin qilinmaydi', () => {
    expect(solishtirmalar([x({ qqs_foiz: null })], true, [tl()])[0]).toMatchObject({ jami: null, jamiQqssiz: 1000, qoldiq: null, sabab: expect.stringContaining('QQS stavkasi') });
  });
  it('xaridor qarzi boshqacha bo‘lsa alohida ko‘rsatiladi', () => expect(solishtirmalar([x({})], true, [tl({ qarz: 500 })])[0]).toMatchObject({ qoldiq: 120, xaridorQarzi: 500 }));
});

describe('birinchi qadamlar', () => {
  it('o‘qilmagan manba «bajarilmagan» emas — null; belgi haqiqiy ma’lumotdan', () => {
    expect(birinchiQadamlar({ profil: null, praysSoni: null, taklifSoni: null, holatlar: null }).map((q) => q.bajarildi)).toEqual([null, null, null, null, null]);
    expect(birinchiQadamlar({ profil: { inn: '300000001', bank: 'B', hisob_raqam: ' ' }, praysSoni: 0, taklifSoni: 1, holatlar: ['topshirildi'] }).map((q) => q.bajarildi)).toEqual([false, false, true, true, false]);
  });
});
