/** Syomkadan hajm va cho'kish: ekrandagi hisob server bilan bir xil, jadval o'qish jimgina yo'qotmaydi, rasmiy ko'rinish. Sintetik otmetkalar. */
import { hajmMatni, hajmSoni } from '../usta/birlik';
import { describe, expect, it } from 'vitest';
import namuna from './geodezist-hajm.namuna.json';
import { boshKiritma, davomKiritma, hajmHisobla, hajmRoyxatOqi, ishHajmi, ishMosmi, jadvalQatorlari, kiritmaImport, kiritmaOqi, kiritmaYuki, piketMatni, piketOqi, setkaKataklari, sonOqi, type HajmUsul, type HajmYozuv, type Kiritma } from './geodezist-hajm';
import { chokishOqi, chokishXulosa, otmetkaImport, yozishFarqi } from './geodezist-chokish';
import { chokishHujjat, hajmHujjat } from './geodezist-hujjat';

const setka = (a: string, b: string, q: (number | 'x')[][]): Extract<Kiritma, { usul: 'setka' }> => ({ usul: 'setka', a, b, ustun: q[0].length, qator: q.length, tugunlar: q.flat().map((h) => (h === 'x' ? { z1: '', z2: '', tashqi: true } : { z1: '100', z2: String(100 + h) })) });
const son = (k: Kiritma) => { const r = hajmHisobla(k); return r.ok ? [r.n.kesish, r.n.tokish, r.n.maydon] : r.xato; };

describe('hisob: ekran = server', () => {
  it.each(namuna.map((x, i) => [i, x.usul, x] as const))('namuna %i (%s)', (_i, usul, x) => {
    const k = kiritmaOqi(usul as HajmUsul, x.kiritma)!; const r = hajmHisobla(k); expect(r.ok).toBe(x.server.xato === null); if (!r.ok) return;
    for (const m of ['kesish', 'tokish', 'maydon'] as const) { if (x.server[m] == null) continue; expect(Math.abs((r.n[m] ?? NaN) - x.server[m]!), m).toBeLessThanOrEqual(0.0011); }
    if (x.server.ortacha_mm != null) expect(Math.abs(r.n.ortachaMm! - x.server.ortacha_mm)).toBeLessThanOrEqual(0.11);
  });
  it('qo‘lda tekshirilgan shakllar', () => {
    expect(son(setka('10', '20', [[-1, -1, -1], [-1, -1, -1]]))).toEqual([400, 0, 400]); expect(son(setka('10', '10', [[-1, 1], [-1, 1]]))).toEqual([25, 25, 100]);
    expect(son(setka('6', '10', [[3, 3], [3, 'x']]))).toEqual([0, 90, 30]);
    expect(son({ usul: 'qatlam', uzunlik: '100', eni: '7,5', maydon: '', loyiha_mm: '', nuqtalar: [{ nom: '1', z1: '10', z2: '10,19', h_mm: '' }, { nom: '2', z1: '', z2: '', h_mm: '210' }] })).toEqual([null, 150, 750]);
  });
  it('yozilmagan otmetka 0 emas: hisob to‘xtaydi va joyi aytiladi; yozilmagan tomon noma’lum', () => {
    const k = setka('10', '10', [[1, 1], [1, 1]]); k.tugunlar[2] = { z1: '100', z2: '' };
    expect(hajmHisobla(k)).toEqual({ ok: false, xato: 'Otmetka yozilmagan', joy: '2-1' });
    expect(son({ usul: 'dastur', dastur: 'Boshqa dastur', kesish: '1234,5', tokish: '', maydon: '' })).toEqual([1234.5, null, null]);
    for (const u of ['setka', 'kesim', 'qatlam', 'dastur'] as const) expect(hajmHisobla(boshKiritma(u)).ok).toBe(false);
    expect(hajmHisobla({ usul: 'kesim', kesimlar: [{ pk: '0', f_kesish: '1', f_tokish: '', nuqtalar: [] }, { pk: '10', f_kesish: '1', f_tokish: '0', nuqtalar: [] }] })).toMatchObject({ ok: false, joy: 'ПК 0+00' });
  });
  it('raqam va piket yozuvi', () => {
    expect([sonOqi('1,5'), sonOqi('+2.25'), sonOqi('-0,4'), sonOqi(' ')]).toEqual([1.5, 2.25, -0.4, null]); expect(sonOqi('1e3')).toBeNaN(); expect(sonOqi('1.234,5')).toBeNaN();
    expect(['ПК 1+50', 'PK2+05,5', '150', 'пк 3'].map(piketOqi)).toEqual([150, 205.5, 150, 3]); expect(piketOqi('abc')).toBeNull(); expect([150, 3.5, 205.25, 100].map(piketMatni)).toEqual(['ПК 1+50', 'ПК 0+03,5', 'ПК 2+05,25', 'ПК 1+00']);
  });
  it('saqlangan kiritma qaytib o‘qiladi, keyingi syomkada H2 yangi H1 bo‘ladi', () => {
    const k = setka('10', '10', [[1, 2], [3, 'x']]); expect(kiritmaOqi('setka', kiritmaYuki(k))).toEqual(k);
    const d = davomKiritma(k) as typeof k; expect(d.tugunlar.map((x) => [x.z1, x.z2])).toEqual([['101', ''], ['102', ''], ['103', ''], ['', '']]);
  });
});

describe('jadvaldan o‘qish', () => {
  it('Excel (tab), nuqta-vergul, CSV va probel; o‘nlik vergul buzilmaydi', () => {
    expect(jadvalQatorlari('1\t10,5\t11')).toEqual([['1', '10,5', '11']]); expect(jadvalQatorlari('1;10,5;11')).toEqual([['1', '10,5', '11']]);
    expect(jadvalQatorlari('T1,0,0,100.5,101.2')).toEqual([['T1', '0', '0', '100.5', '101.2']]); expect(jadvalQatorlari('T1  10,5  11,2')).toEqual([['T1', '10,5', '11,2']]);
  });
  it('setka: qadam o‘zi topiladi, sarlavha tashlanadi, yo‘q tugun va siljish aytiladi', () => {
    const r = kiritmaImport('setka', 'Nom;X;Y;H1;H2\nA;0;0;100;101\nB;10,02;0;100;101\nC;0;10;100;101\nD;10,02;20;100;101\nE;0;20;100;101'); expect(r.ok).toBe(true); if (!r.ok || r.kiritma.usul !== 'setka') return;
    expect([r.kiritma.ustun, r.kiritma.qator, r.n]).toEqual([2, 3, 5]); expect(r.ogoh).toEqual(['bosh:1']); expect(r.kiritma.tugunlar[3]).toEqual({ z1: '', z2: '' });
    expect(kiritmaImport('setka', '0 0 1 2\n10,1 0 1 2\n0 10 1 2\n10 10 1 2', { a: '10', b: '10' })).toMatchObject({ ok: true, ogoh: ['siljish:0.1'] });
    expect(kiritmaImport('setka', '0 0 1 2\n1 0 1 2\n0 10 1 2\n10 10 1 2', { a: '10', b: '10' })).toEqual({ ok: false, xato: 'Ikki nuqta bitta tugunga tushdi: setka qadamini tekshiring' });
  });
  it('buzuq qator jimgina tashlanmaydi: raqami aytiladi', () => {
    expect(kiritmaImport('qatlam', '1;10;10,2\n2;10;yo‘q\n3;10;10,2')).toEqual({ ok: false, xato: 'Qator 2' }); expect(kiritmaImport('kesim', 'salom')).toEqual({ ok: false, xato: 'Jadvalda o‘qiladigan qator topilmadi' });
  });
  it('kesim: piketlar bo‘yicha yig‘iladi va tartiblanadi; qatlam: qalinlik yoki ikki otmetka', () => {
    const r = kiritmaImport('kesim', 'ПК 0+50;2;10;8\nПК 0+50;-2;10;8\n0;-2;10;8\n0;2;10;8'); expect(r.ok && hajmHisobla(r.kiritma)).toMatchObject({ ok: true, n: { kesish: 400, tokish: 0 } });
    expect(kiritmaImport('qatlam', 'sh-1 205\nsh-2 198')).toMatchObject({ ok: true, n: 2, kiritma: { nuqtalar: [{ nom: 'sh-1', h_mm: '205' }, { nom: 'sh-2', h_mm: '198' }] } });
  });
});

const YOZUV = { id: 4, raqam: 'H-4', sana: '2027-03-01', oldingi_sana: null, joy: 'Kotlovan', usul: 'setka', sirt_1: 'haqiqiy', sirt_2: 'haqiqiy', kesish: '400.000', tokish: 0, maydon: 400, hisob: {}, asbob_nom: 'Nivelir', asbob_raqam: '5', asbob_tekshiruv_sana: '2027-01-01', asbob_amal_gacha: '2027-12-31',
  bajardi_fio: 'Sinov', izoh: null, holat: 'faol', bekor_sabab: null, meniki: true, fayl: null, document_id: null, boglar: [{ id: 1, qator_id: 9, kod: 'E1', nom: 'Grunt', birlik: '1000 м3', olchov: 'kesish', qism: 400, olchov_hajm: 0.4, fakt_hajm: 0.1, taklif_hajm: 0.3, holat: 'qoralama', qaror_izoh: null }] };
describe('server javobi va smeta ishi', () => {
  it('kutilmagan shakl - null (bo‘sh ro‘yxat emas)', () => {
    expect(hajmRoyxatOqi({ ok: true, yozuvlar: [YOZUV], ishlar: [] })!.yozuvlar[0]).toMatchObject({ kesish: 400, tokish: 0, boglar: [{ taklifHajm: 0.3, holat: 'qoralama' }] });
    for (const x of [null, {}, { ok: true, yozuvlar: [] }, { ok: true, yozuvlar: [{ ...YOZUV, usul: 'boshqa' }], ishlar: [] }, { ok: true, yozuvlar: [{ ...YOZUV, boglar: [{}] }], ishlar: [] }, { ok: true, yozuvlar: [], ishlar: [{ qator_id: 1, asos: 'm', koef: 1 }] }]) expect(hajmRoyxatOqi(x)).toBeNull();
  });
  it('birlik: 1000 м³ ga bo‘linadi, tonna zichliksiz hisoblanmaydi', () => {
    expect(ishHajmi({ asos: 'm3', koef: 1000 }, 400, null)).toBeCloseTo(0.4); expect(ishHajmi({ asos: 't', koef: 1 }, 10, null)).toBeNull(); expect(ishHajmi({ asos: 't', koef: 1 }, 10, 2.4)).toBeCloseTo(24);
    expect([ishMosmi({ asos: 'm2' }, 'maydon'), ishMosmi({ asos: 'm3' }, 'maydon'), ishMosmi({ asos: 't' }, 'tokish')]).toEqual([true, false, true]);
  });
});

const MARKA = (id: number, nom: string, q: [string, number, number][], z: Record<string, unknown> = {}) => ({ id, nom, joy: null, chegara_mm: null, chegara_manba: null, holat: 'faol', holat_sana: null, holat_sabab: null, soni: q.length, birinchi_sana: q[0]?.[0] ?? null, birinchi_h: q[0]?.[1] ?? null, oldingi_sana: q.at(-2)?.[0] ?? null,
  oxirgi_sana: q.at(-1)?.[0] ?? null, oxirgi_h: q.at(-1)?.[1] ?? null, chokish_mm: q.length > 1 ? q.at(-1)![2] : null, oxirgi_farq_mm: null, eng_kop_mm: null, chegara_oshdi: null, qatorlar: q.map(([sana, h, mm]) => ({ sana, h, mm })), ...z });
const SIKL = (id: number, sana: string, z: Record<string, unknown> = {}) => ({ id, sana, reper: 'Rp-1', yuklama: null, olchovlar: [], asbob_nom: 'Nivelir', asbob_raqam: '5', asbob_tekshiruv_sana: '2027-01-01', asbob_amal_gacha: '2027-12-31', bajardi_fio: 'Sinov', izoh: null, holat: 'faol', bekor_sabab: null, meniki: true, fayl: null, ...z });
const J = { ok: true, markalar: [MARKA(1, 'M1', [['2027-01-10', 100, 0], ['2027-02-10', 99.988, 12]], { chegara_mm: 10, chegara_manba: 'KJ-3', chegara_oshdi: true }), MARKA(2, 'M2', [['2027-01-10', 100, 0], ['2027-02-10', 99.997, 3]]), MARKA(3, 'M3', [['2027-01-10', 100, 0], ['2027-01-20', 99.9, 100]]), MARKA(4, 'M4', [['2027-02-10', 100, 0]])],
  sikllar: [SIKL(1, '2027-01-10'), SIKL(2, '2027-01-20'), SIKL(3, '2027-02-10', { yuklama: '3-qavat' }), SIKL(4, '2027-02-20', { holat: 'bekor', bekor_sabab: 'xato' })] };
describe('cho‘kish', () => {
  it('farq va o‘rtacha faqat oxirgi siklda o‘lchangan markalardan; bitta o‘lchov hisobga kirmaydi', () => {
    const x = chokishXulosa(chokishOqi(J)!); expect([x.sikl, x.olchangan, x.engKop?.nom, x.notekis, x.ortacha, x.oshgan.map((m) => m.nom), x.chegarasiz]).toEqual([3, 2, 'M1', 9, 7.5, ['M1'], 3]);
    expect(chokishOqi({ ok: true, markalar: [{}], sikllar: [] })).toBeNull(); expect(chokishXulosa(chokishOqi({ ok: true, markalar: [], sikllar: [] })!)).toMatchObject({ sikl: 0, engKop: null, ortacha: null });
  });
  it('yozayotganda farq: birinchisidan va oldingisidan; keyingi sanadagi o‘lchov aralashmaydi', () => {
    const m = chokishOqi(J)!.markalar[0]; expect(yozishFarqi(m, '99,985', '2027-03-01')).toEqual({ birinchi: 15, oldingi: 3 }); expect(yozishFarqi(m, '100,002', '2027-01-15')).toEqual({ birinchi: -2, oldingi: -2 }); expect(yozishFarqi(m, '', '2027-03-01')).toBeNull(); expect(yozishFarqi(m, '1', '2027-01-10')).toBeNull();
  });
  it('jadvaldan otmetka: topilmagan marka va buzuq qator aytiladi', () => {
    const r = otmetkaImport('Marka;H\nm1;99,98\nM9;1\nM2;xato', chokishOqi(J)!.markalar); expect([[...r.olchov], r.topilmadi, r.buzuq]).toEqual([[[1, '99,98']], ['M9'], 1]);
  });
});

describe('rasmiy ko‘rinish (ruscha, pulsiz)', () => {
  const h = (q: Partial<HajmYozuv> = {}): HajmYozuv => ({ ...hajmRoyxatOqi({ ok: true, yozuvlar: [YOZUV], ishlar: [] })!.yozuvlar[0], ...q });
  it('kvadratlar yig‘indisi server jamiga teng', () => {
    const k = setka('10', '20', [[-1, -1, -1], [-1, -1, -1]]); const j = hajmHujjat({ obyekt: 'Sinov bino', h: h(), kiritma: k }); expect(j.sarlavha).toContain('№ H-4'); expect(j.qatorlar).toHaveLength(3); expect(j.qatorlar.at(-1)).toEqual(['Итого', '', '', '400', '0']);
    expect(setkaKataklari(k).reduce((s, x) => s + (x?.kesish ?? 0), 0)).toBeCloseTo(400); expect(JSON.stringify(j)).not.toMatch(/сум|цена|undefined|NaN/i);
  });
  it('yozilmagan hajm «—», 0 emas', () => expect(hajmHujjat({ obyekt: 'X', h: h({ usul: 'dastur', tokish: null }), kiritma: { usul: 'dastur', dastur: 'Boshqa', kesish: '400', tokish: '', maydon: '' } }).qatorlar[1][1]).toBe('—'));
  it('cho‘kish vedomosti: bekor sikl kirmaydi, o‘lchanmagani «—», chegara manbasi bilan', () => {
    const j = chokishHujjat({ obyekt: 'X', c: chokishOqi(J)! }); expect(j.ustunlar).toHaveLength(2 + 3 * 2 + 1); expect(j.qatorlar[0]).toEqual(['M1', '—', '100', '0', '—', '—', '99,988', '12', '10 (KJ-3)']); expect(j.qatorlar[3].at(-1)).toBe('—');
  });
});

describe('smeta birligidagi hajm ekranda yaxlitlanib boshqa songa aylanmaydi', () => {
  it('«1000 m3» birlikda 37,5 m³ = 0,0375 (0,038 emas); noma’lum 0 emas', () => {
    expect(hajmMatni(0.0375, '1000 m3')).toBe('0,0375 × 1000 m³ = 37,5 m³'); expect(hajmSoni(0.0375)).toBe('0,0375'); expect(hajmSoni(9)).toBe('9'); expect(hajmSoni(null)).toBe('—');
  });
});
