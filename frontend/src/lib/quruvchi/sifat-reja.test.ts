/** PPR qoplashi, sifat rejasi andozasi va server javobi chegarasi. Faqat sintetik ma'lumot; kutilgan qiymatlar qo'lda hisoblangan. */
import { describe, expect, it } from 'vitest';
import { ishBoyicha, pprAmalda, pprIshHolatlari, rejaIshlari, rejaRoyxatOqi, rejaXulosa, shablonNuqtalar, type NuqtaYozuv, type PprYozuv } from './sifat-reja';

const BUGUN = '2027-03-10';
const ppr = (o: Partial<PprYozuv>): PprYozuv => ({ id: 1, tur: 'ppr', nom: 'Sintetik', raqam: 'P-1', reviziya: null, holat: 'tasdiqlangan', tasdiqladi: 'X', tasdiqSana: '2027-01-01', amalBoshi: '2027-01-01',
  amalTugash: null, oldingiId: null, documentId: null, fayl: null, izoh: null, versiya: 1, ishlar: [10], eskiIshlar: 0, ...o });

describe('PPR amal qilishi', () => {
  it('chegaralar: boshlanish kuni amalda, tugash kuni emas; qoralama hech qachon', () => {
    expect(pprAmalda(ppr({ amalBoshi: BUGUN }), BUGUN)).toBe(true);
    expect(pprAmalda(ppr({ amalBoshi: '2027-03-11' }), BUGUN)).toBe(false);
    expect(pprAmalda(ppr({ holat: 'almashtirilgan', amalTugash: '2027-03-11' }), BUGUN)).toBe(true);
    expect(pprAmalda(ppr({ holat: 'almashtirilgan', amalTugash: BUGUN }), BUGUN)).toBe(false);
    expect(pprAmalda(ppr({ holat: 'almashtirilgan', amalTugash: null }), BUGUN)).toBe(false);
    expect(pprAmalda(ppr({ holat: 'qoralama', amalBoshi: null }), BUGUN)).toBe(false);
  });
  it('ish holati: yangi reviziya kelajakda kuchga kirsa, eskisi hali qoplaydi; eng yaxshi holat olinadi', () => {
    const h = pprIshHolatlari([
      ppr({ id: 1, holat: 'almashtirilgan', amalTugash: '2027-03-20', ishlar: [10] }), ppr({ id: 2, amalBoshi: '2027-03-20', ishlar: [10, 11] }),
      ppr({ id: 3, holat: 'qoralama', amalBoshi: null, ishlar: [11, 12] }), ppr({ id: 4, holat: 'almashtirilgan', amalTugash: '2027-02-01', ishlar: [13] }),
    ], BUGUN);
    expect(Object.fromEntries(h)).toEqual({ 10: 'amalda', 11: 'kelgusi', 12: 'qoralama' }); // 13: muddati tugagan eski reviziya — hujjatsiz
  });
});

const META = [
  { id: 1, ota_id: null, tartib: 1, tur: 'rz', nom: 'Razdel 1' }, { id: 2, ota_id: null, tartib: 2, tur: 'rz', nom: 'Razdel 2' },
  { id: 20, ota_id: 2, tartib: 1, tur: 'bl', nom: 'Окраска стен' },
  { id: 11, ota_id: 1, tartib: 5, tur: 'bl', nom: 'Устройство бетонной подготовки' }, { id: 111, ota_id: 11, tartib: 1, tur: 'mat', nom: 'Бетон' },
  { id: 12, ota_id: 1, tartib: 3, tur: 'bl', nom: 'Перевозка' }, { id: 121, ota_id: 12, tartib: 1, tur: 'rs', nom: 'Затраты труда' },
];
describe('andoza', () => {
  const ishlar = rejaIshlari(META);
  it('ishlar smeta tartibida, materiali bori belgilangan', () => {
    expect(ishlar.map((i) => [i.id, i.razdel, i.material])).toEqual([[12, 'Razdel 1', false], [11, 'Razdel 1', true], [20, 'Razdel 2', false]]);
  });
  it('faqat tizim biladigan dalil turlari; norma va davriylik taklif qilinmaydi', () => {
    const r = shablonNuqtalar({ ishlar, mavjud: [] });
    expect(r.map((x) => [x.qator_id, x.tur, x.dalil])).toEqual([[11, 'kirish', 'sertifikat'], [11, 'qabul', 'aosr'], [11, 'geodeziya', 'sxema'], [11, 'laboratoriya', 'lab']]);
    expect(r[3].nima).toBe('Laboratoriya protokoli: бетон');
    for (const x of r) expect([x.talab, x.davriylik, x.masul, x.manba]).toEqual([undefined, undefined, undefined, 'shablon']);
  });
  it('server belgisi ish nomidan ustun; rejada bor dalil turi qayta taklif qilinmaydi', () => {
    const r = shablonNuqtalar({ ishlar, yashirin: new Map([[11, false], [20, true]]), mavjud: [{ qatorId: 11, dalil: 'lab' }, { qatorId: 20, dalil: 'aosr' }, { qatorId: 20, dalil: null }] });
    expect(r.map((x) => [x.qator_id, x.dalil])).toEqual([[11, 'sertifikat'], [20, 'sxema']]);
  });
});

describe('server javobi', () => {
  const n = { id: 5, qator_id: 11, ish_kod: 'E1', ish_nom: 'Ish', ish_faol: true, tur: 'qabul', nima: 'Akt', masul: null, dalil: 'aosr', talab: null, davriylik: null, versiya: 1, bajarilish: 'ochiq', dalil_soni: 0, dalil_raqamlar: null, belgi_fio: null, belgi_sana: null };
  const p = { id: 1, tur: 'ppr', nom: 'A', raqam: '1', reviziya: null, holat: 'tasdiqlangan', versiya: 2, amal_boshi: '2027-01-01', ishlar: [{ qator_id: 11, ish_faol: true }, { qator_id: 9, ish_faol: false }] };
  it('eski versiya bog‘i joriy ishlardan ajratiladi; buzuq qatorlar sanaladi', () => {
    const r = rejaRoyxatOqi({ ok: true, pprlar: [p, { ...p, id: 2, holat: 'x' }], nuqtalar: [n, { ...n, id: 6, dalil: 'mish-mish' }, { ...n, id: 7, bajarilish: null }] })!;
    expect([r.pprlar.length, r.nuqtalar.length, r.tashlandi]).toEqual([1, 1, 3]);
    expect([r.pprlar[0].ishlar, r.pprlar[0].eskiIshlar]).toEqual([[11], 1]);
  });
  it('kutilmagan shakl — null (0 emas)', () => {
    for (const x of [null, [], { ok: false }, { ok: true, pprlar: [] }]) expect(rejaRoyxatOqi(x)).toBeNull();
  });
  it('xulosa: eski versiyadagi nuqta joriy songa kirmaydi, oxirida turadi', () => {
    const y = (id: number, qatorId: number, ishFaol: boolean, bajarilish: NuqtaYozuv['bajarilish']) => ({ ...rejaRoyxatOqi({ ok: true, pprlar: [], nuqtalar: [n] })!.nuqtalar[0], id, qatorId, ishFaol, bajarilish });
    const l = [y(1, 5, false, 'bajarildi'), y(2, 11, true, 'muammo'), y(3, 11, true, 'ochiq'), y(4, 12, true, 'bajarildi')];
    expect(rejaXulosa(l)).toEqual({ bajarildi: 1, kutilmoqda: 0, muammo: 1, ochiq: 1, jami: 3, eski: 1 });
    expect(ishBoyicha(l).map((g) => [g.qatorId, g.nuqtalar.length])).toEqual([[11, 2], [12, 1], [5, 1]]);
  });
});
