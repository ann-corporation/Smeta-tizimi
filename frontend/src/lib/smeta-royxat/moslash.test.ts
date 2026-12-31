import { describe, expect, it } from 'vitest';
import type { NormWork } from '../catalog-extraction/norm-catalog';
import { dispatch, undo, type History } from '../smeta-studio/commands';
import { emptyDoc } from '../smeta-studio/model';
import { sourceMeasureBasis } from '../smeta-studio/source-measure-basis';
import { calcDoc } from '../smeta-studio/calc';
import { avtoTanlov, type AiKatalog } from '../smeta-ai/worker';
import { royxatMatndan } from './oqish';
import { birgaTasdiqlanadimi, hajmQoy, normaTanla, qatorHolati, royxatMosla, royxatQoshish, type Moslovchi, hajmSavolMatni, ichidaSavoli, normaSavoli } from './moslash';
import type { RoyxatIshi } from './turlar';

// Shifrlar ataylab yo'q bo'lim raqamlari (90+) bilan: sintetik katalog, haqiqiy smeta yoki narx emas.
const REV = '66bb1a23bd18c63006d447b5';
const N = (kod: string, name: string, unitCode: string): NormWork => ({ id: `norm-library:${REV}:${kod}`, code: kod, name, unitCode, collection: kod.split('-')[0], section: null, subsection: null, tableCode: kod.split('-').slice(0, 3).join('-') });
const WORKS = [
  N('Е11-90-1-1', 'УСТРОЙСТВО СТЯЖЕК ЦЕМЕНТНЫХ ТОЛЩИНОЙ 20 ММ', '100 м2'),
  N('Е11-90-1-2', 'УСТРОЙСТВО СТЯЖЕК ЦЕМЕНТНЫХ НА КАЖДЫЕ 5 ММ ИЗМЕНЕНИЯ ТОЛЩИНЫ СТЯЖКИ ДОБАВЛЯТЬ ИЛИ ИСКЛЮЧАТЬ К НОРМЕ 11-90-001-01', '100 м2'),
  N('Е11-90-1-3', 'УСТРОЙСТВО СТЯЖЕК БЕТОННЫХ ТОЛЩИНОЙ 20 ММ', '100 м2'),
  N('Е11-90-1-4', 'УСТРОЙСТВО СТЯЖЕК БЕТОННЫХ НА КАЖДЫЕ 5 ММ ИЗМЕНЕНИЯ ТОЛЩИНЫ СТЯЖКИ ДОБАВЛЯТЬ ИЛИ ИСКЛЮЧАТЬ К НОРМЕ 11-90-001-03', '100 м2'),
  N('Е27-91-1-1', 'УСТРОЙСТВО ОСНОВАНИЙ ИЗ ЩЕБНЯ ТОЛЩИНОЙ 15 СМ', '1000 м2'),
  N('Е27-91-1-2', 'НА КАЖДЫЙ 1 СМ ИЗМЕНЕНИЯ ТОЛЩИНЫ СЛОЯ ДОБАВЛЯТЬ ИЛИ ИСКЛЮЧАТЬ К НОРМЕ 27-91-001-01', '1000 м2'),
  N('Е22-92-1-3', 'УКЛАДКА ТРУБОПРОВОДОВ ИЗ ПОЛИЭТИЛЕНОВЫХ ТРУБ ДИАМЕТРОМ 110 ММ', 'км'),
  N('Е22-92-1-5', 'УКЛАДКА ТРУБОПРОВОДОВ ИЗ ПОЛИЭТИЛЕНОВЫХ ТРУБ ДИАМЕТРОМ 200 ММ', 'км'),
  N('Е15-93-1-1', 'ШТУКАТУРКА ПОВЕРХНОСТЕЙ СТЕН ЦЕМЕНТНО-ИЗВЕСТКОВЫМ РАСТВОРОМ УЛУЧШЕННАЯ', '100 м2'),
  N('Е46-94-1-1', 'РАЗБОРКА ОБЛИЦОВКИ СТЕН ИЗ КЕРАМИЧЕСКИХ ГЛАЗУРОВАННЫХ ПЛИТОК', '100 м2'),
  N('Е15-93-2-1', 'ОБЛИЦОВКА СТЕН ИЗ КЕРАМИЧЕСКИХ ГЛАЗУРОВАННЫХ ПЛИТОК', '100 м2'),
  N('Е15-96-1-1', 'ВЫРАВНИВАНИЕ ПОТОЛКОВ ГИПСОВЫМИ СМЕСЯМИ ТОЛЩИНОЙ ДО 10 ММ', '100 м2'),
  N('Е15-96-1-2', 'НА КАЖДЫЙ ММ ИЗМЕНЕНИЯ ТОЛЩИНЫ ДОБАВЛЯЕТСЯ ИЛИ ИСКЛЮЧАЕТСЯ К НОРМЕ 15-96-001-01', '100 м2'),
  N('Е17-95-1-1', 'УСТАНОВКА УНИТАЗОВ С БАЧКОМ', '10 компл'),
];
const katalog = { manifest: { revision: REV }, allWorks: () => WORKS, search: () => ({ rows: [], total: 0 }), unit: () => null, load: async () => {}, tableLabel: () => null, sourceBasis: (c: string | null) => sourceMeasureBasis(c, REV),
  detail: (id: string) => ({ work: WORKS.find(w => w.id === id)!, workCodeAmbiguous: false, recipeCount: 1, recipes: [{ id: 'r', workCode: 'x', resourceCode: null, resourceIdCode: '000001', norm: '2', resourceStatus: 'EXACT',
    candidates: [{ id: 'res', code: null, resourceIdCode: '000001', name: 'ЗАТРАТЫ ТРУДА', unitCode: '001', type: 'R' }], candidateCount: 1, prices: [], priceCount: 0 }] }) } as unknown as AiKatalog;
const m: Moslovchi = { mosla: async (ishlar, qoshni, xotira) => ishlar.map(i => avtoTanlov(katalog, i, qoshni, 20, xotira)) };
let nn = 0;
const ish = (nom: string, hajm: string | null, birlik: string | null, over: Partial<RoyxatIshi> = {}): RoyxatIshi => ({ id: `i${++nn}`, raqam: null, bolim: 'Pol', nom, birlik, hajm, kod: null, izoh: null, manba: { fayl: 'sinov', tur: 'matn', qator: nn }, ogoh: [], ...over });
const mosla = (...x: RoyxatIshi[]) => royxatMosla(x, katalog, m, null);
const tasdiqla = (q: Awaited<ReturnType<typeof mosla>>[number]) => ({ ...q, hajmTasdiq: true as const, niyat: { ...q.niyat, tasdiqlandi: true } });
const kod = (q: Awaited<ReturnType<typeof mosla>>[number]) => q.niyat.tanlangan?.kod ?? null;
const qosh = async (qatorlar: Awaited<ReturnType<typeof mosla>>) => { let i = 0; return royxatQoshish(emptyDoc('d'), qatorlar.map(q => ({ ...q, hajmTasdiq: true as const })), katalog, () => `id${++i}`); };

describe('royxatMosla — hujjat qatori -> norma', () => {
  it('birlik masshtabi hajmga ko‘paytiriladi, hajm yo‘qligi 0 bo‘lmaydi', async () => {
    const [a, b] = await mosla(ish('Устройство стяжек цементных толщиной 20 мм', '1.44', '100 м2'), ish('Устройство стяжек цементных толщиной 20 мм', null, 'м2'));
    expect(a.niyat.hajm?.qiymat).toBe('144');
    expect(kod(a)).toBe('Е11-90-1-1');
    expect(b.niyat.hajm).toBeNull();
    expect(qatorHolati(b)).toBe('HAJM_YOQ');
  });
  it('qalinlik farqi normaning o‘z qo‘shimchasi bilan: 50 mm = 20 mm + 6 marta 5 mm; yupqasi ayiriladi', async () => {
    const [a, b] = await mosla(ish('Polga 5 sm sement styajka quyish', '100', 'м2'), ish('Устройство стяжек цементных толщиной 15 мм', '100', 'м2'));
    expect(kod(a)).toBe('Е11-90-1-1');
    expect(a.qoshimchalar).toMatchObject([{ tanlangan: { kod: 'Е11-90-1-2' }, minus: false, koeffitsientlar: [{ qiymat: '6', qollanish: 'ALL' }] }]);
    expect(b.qoshimchalar).toMatchObject([{ minus: true, koeffitsientlar: [{ qiymat: '1' }] }]);
  });
  it('santimetrli qadam ham to‘g‘ri; qalinlik teng bo‘lsa qo‘shimcha yo‘q', async () => {
    const [a, b] = await mosla(ish('Устройство оснований из щебня толщиной 20 см', '500', 'м2'), ish('Устройство оснований из щебня толщиной 150 мм', '500', 'м2'));
    expect(a.qoshimchalar[0]?.koeffitsientlar?.[0].qiymat).toBe('5');
    expect(b.qoshimchalar).toEqual([]);
  });
  it('hujjatda qo‘shimcha alohida qator bo‘lsa, ikkinchi marta qo‘shilmaydi', async () => {
    const r = await mosla(ish('Устройство стяжек цементных толщиной 50 мм', '100', 'м2'), ish('Устройство стяжек цементных на каждые 5 мм изменения толщины добавлять', '600', 'м2'));
    expect(r[0].qoshimchalar).toEqual([]);
    expect(qatorHolati(r[1])).toBe('TASDIQ');
  });
  it('buzish va qurish aralashmaydi, o‘zbekcha ham', async () => {
    const r = await mosla(ish('Eski kafelni devordan sokib olib tashlash', '40', 'kv.m'), ish('Девор кафел ётқизиш', '40', 'м²'), ish('Демонтаж плитки со стен', '40', 'м2'));
    expect(r.map(kod)).toEqual(['Е46-94-1-1', 'Е15-93-2-1', 'Е46-94-1-1']);
  });
  it('metrda yozilgan quvur kilometrli normani topadi, diametr to‘g‘ri', async () => {
    const [a] = await mosla(ish('Труба ПЭ 110 укладка в траншею', '350', 'м', { bolim: 'Suv' }));
    expect(kod(a)).toBe('Е22-92-1-3');
    expect(a.niyat.birlikOtkazish).toEqual({ norma: 'КМ', koef: '0.001' });
    const r = await qosh([tasdiqla(a)]);
    expect(r.commands.find(c => c.type === 'ADD_OCCURRENCE')).toMatchObject({ quantity: '0.35' });
  });
  it('шт va компл bir xil deb jim olinmaydi, birligi yo‘q qator ham tasdiq so‘raydi', async () => {
    const [a, b] = await mosla(ish('Установка унитазов с бачком', '4', 'шт'), ish('Штукатурка стен улучшенная', '4', null, { ogoh: ['BIRLIK_YOQ'] }));
    expect(kod(a)).toBe('Е17-95-1-1');
    expect(qatorHolati(a)).toBe('TASDIQ');
    expect(a.niyat.taxmin).toContain('компл');
    expect(qatorHolati(tasdiqla(a))).toBe('TAYYOR');
    // Birligi noma'lum qatorda hajm hisoblanmaydi: tasdiq bosish bilan ham o'tib ketmaydi.
    expect([qatorHolati(b), qatorHolati(tasdiqla(b)), b.birlikNomalum]).toEqual(['HAJM_YOQ', 'HAJM_YOQ', true]);
    expect(qatorHolati(hajmQoy(b, '55', katalog))).toBe('HAJM_YOQ');
  });
  it('tanilmagan birlik «шт» ga aylanmaydi, «тыс.» va «ming» ko‘paytuvchisi yo‘qolmaydi', async () => {
    for (const x of ['пара', 'га', 'рулон', 'т·км', 'чел.-ч']) expect((await mosla(ish('Установка унитазов с бачком', '10', x)))[0].niyat.hajm, x).toBeNull();
    for (const [x, h] of [['тыс. м2', '2500'], ['ming m2', '2500'], ['1 тыс. м²', '2500'], ['м ²', '2.5']]) expect((await mosla(ish('Штукатурка стен улучшенная', '2.5', x)))[0].niyat.hajm?.qiymat, x).toBe(h);
  });
  it('birlik almashtirilsa hujjat masshtabi saqlanadi', async () => {
    const a = ish('Штукатурка стен улучшенная', '1.44', '100 м2');
    const [m1, m2] = await mosla({ ...a, birlikTanlangan: 'м' }, { ...a, birlikTanlangan: 'м2' });
    expect([m1.niyat.birlik, m1.niyat.hajm?.qiymat, m2.niyat.hajm?.qiymat, m2.ish.birlik]).toEqual(['м', '144', '144', '100 м2']);
  });
  it('boshqa qatlam qalinligi, oraliq va bir nechta qiymat jim olinmaydi', async () => {
    const r = await mosla(ish('Устройство стяжек цементных 50 мм по плитам толщиной 220 мм', '100', 'м2'), ish('Устройство стяжек цементных по плитам толщиной 220 мм', '100', 'м2'),
      ish('Устройство стяжек цементных толщиной 40-60 мм', '100', 'м2'), ish('Устройство стяжек цементных', '100', 'м2'));
    expect(r[0].qoshimchalar[0].koeffitsientlar?.[0].qiymat).toBe('6');
    expect(r.slice(1).map(q => [q.qoshimchalar.length, qatorHolati(q)])).toEqual([[0, 'TASDIQ'], [0, 'TASDIQ'], [0, 'TASDIQ']]);
  });
  it('«до 10 мм» norma: kam qalinlik avtomatik ayirilmaydi, ko‘pi qo‘shiladi', async () => {
    const [a, b] = await mosla(ish('Выравнивание потолков гипсовыми смесями толщиной 8 мм', '10', 'м2'), ish('Выравнивание потолков гипсовыми смесями толщиной 13 мм', '10', 'м2'));
    expect([a.qoshimchalar.length, qatorHolati(a)]).toEqual([0, 'TASDIQ']);
    expect(b.qoshimchalar[0]).toMatchObject({ minus: false, koeffitsientlar: [{ qiymat: '3' }] });
  });
  it('boshqa ishning qo‘shimchasi bu ishnikini to‘xtatmaydi, uzoqdagisi ham taniladi', async () => {
    const r = await mosla(ish('Устройство стяжек цементных толщиной 50 мм', '100', 'м2'), ish('Устройство оснований из щебня толщиной 20 см', '500', 'м2'), ish('Установка унитазов с бачком', '1', 'компл'),
      ish('На каждый 1 см изменения толщины слоя щебня добавлять', '500', 'м2'));
    expect(r[0].qoshimchalar).toHaveLength(1);
    expect([r[1].qoshimchalar.length, r[1].ish.qoshimchaHujjatda, qatorHolati(r[1])]).toEqual([0, true, 'TASDIQ']);
    expect((await mosla(r[1].ish))[0].qoshimchalar).toEqual([]);
  });
  it('buzishning boshqa so‘zlari ham qurish normasini tanlamaydi', async () => {
    for (const x of ['Снять облицовку стен из плиток', 'Сбивка плиток со стен', 'Kafelni ko‘chirish devordan']) expect(kod((await mosla(ish(x, '10', 'м2')))[0]), x).toBe('Е46-94-1-1');
  });
  it('hujjatdagi shifr olinadi, lekin nomi boshqa ish bo‘lsa tasdiq kutadi', async () => {
    const [a, b] = await mosla(ish('Устройство стяжек цементных толщиной 20 мм', '1', 'м2', { kod: 'Е11-90-001-01' }), ish('Разборка облицовки стен из плиток', '1', 'м2', { kod: '15-93-001-01' }));
    expect([kod(a), qatorHolati(a)]).toEqual(['Е11-90-1-1', 'TAYYOR']);
    expect([kod(b), qatorHolati(b)]).toEqual(['Е15-93-1-1', 'TASDIQ']);
  });
});

describe('hajm va norma shubhasi birga tasdiqlanmaydi', () => {
  it('sarlavhadagi ko‘paytma va jami/qism: norma aniq bo‘lsa ham so‘raladi, sababida koeffitsient bor', async () => {
    const x = (over: Partial<RoyxatIshi>) => ish('Устройство стяжек цементных толщиной 20 мм', '1.5', 'м2', over);
    const [a, b, c] = await mosla(x({}), x({ ogoh: ['KOPAYTMA'], kopaytma: { matn: 'Кол-во, 100 м2', koef: 100 } }), x({ ogoh: ['ICHIDA'] }));
    expect([a, b, c].map(qatorHolati)).toEqual(['TAYYOR', 'TASDIQ', 'TASDIQ']);
    expect([a, b, c].map(normaSavoli)).toEqual([false, false, false]);
    expect([a, b, c].map(ichidaSavoli)).toEqual([false, false, true]);
    expect([hajmSavolMatni(a), hajmSavolMatni({ ...b, hajmTasdiq: true })]).toEqual([null, null]);
    expect(hajmSavolMatni(b)).toContain('Кол-во, 100 м2');
    expect(b.niyat.hajm?.qiymat).toBe('1.5');
  });
  it('eng yaqin variant alohida tasdiqlanadi, foydalanuvchi tanlagani esa yo‘q', async () => {
    const [a] = await mosla(ish('Устройство стяжек из пескобетона', '10', 'м2'));
    expect([qatorHolati(a), birgaTasdiqlanadimi(a)]).toEqual(['TASDIQ', false]);
    expect(birgaTasdiqlanadimi(normaTanla(a, a.niyat.nomzodlar[0].id, katalog))).toBe(true);
  });
});

describe('tuzatish va smetaga qo‘shish', () => {
  it('normani almashtirish qalinlik qo‘shimchasini qayta quradi, tasdiq eskirsa o‘chadi', async () => {
    const [a] = await mosla(ish('Устройство стяжек цементных толщиной 50 мм', '100', 'м2'));
    const b = WORKS.find(w => w.code === 'Е11-90-1-3')!;
    const q = normaTanla({ ...tasdiqla(a), niyat: { ...tasdiqla(a).niyat, nomzodlar: [...a.niyat.nomzodlar.filter(x => x.id !== b.id), { id: b.id, kod: b.code, nom: b.name!, birlik: b.unitCode }] } }, b.id, katalog);
    expect(q.niyat.tanlangan).toMatchObject({ kod: 'Е11-90-1-3', qolda: true });
    expect(q.niyat.tasdiqlandi).toBeUndefined();
    expect(q.qoshimchalar[0].tanlangan?.kod).toBe('Е11-90-1-4');
    expect(qatorHolati(normaTanla(q, null, katalog))).toBe('NORMA_YOQ');
    const h = hajmQoy(q, '12*4,5', katalog);
    expect([h.niyat.hajm?.qiymat, h.qoshimchalar[0].hajm?.qiymat, h.niyat.hajmIfoda]).toEqual(['54', '54', '12*4,5']);
    expect(qatorHolati(hajmQoy(q, '12*', katalog))).toBe('HAJM_YOQ');
  });
  it('matn -> normalar -> bitta BATCH -> bitta «orqaga» hammasini qaytaradi', async () => {
    const o = royxatMatndan('Pol ishlari\n1. Polga 5 sm sement styajka quyish — 120 m2\n2. Devorlarni suvash — 340 m2\nSuv\n3. Труба ПЭ 110 укладка — 350 м');
    expect(o.ishlar).toHaveLength(3);
    const q = (await royxatMosla(o.ishlar, katalog, m, null)).map(tasdiqla);
    const r = await qosh(q);
    expect(r.otkazildi).toEqual([]);
    expect(r.qoshildi).toHaveLength(4);
    const h0: History = { past: [], present: emptyDoc('d'), future: [] };
    const h1 = dispatch(h0, { type: 'BATCH', label: 'Ro‘yxat', commands: r.commands });
    const occ = Object.values(h1.present.occurrences);
    expect(occ).toHaveLength(4);
    const ust = occ.find(x => x.source.code === 'Е11-90-1-2')!;
    // 120 м2 / 100 x 2 чел.-ч x 6 qatlam = 14.4
    expect(Number(calcDoc(h1.present).occurrences[ust.id].lines[0].quantity)).toBeCloseTo(14.4, 6);
    expect(Object.keys(undo(h1).present.occurrences)).toHaveLength(0);
  });
  it('chiqarilgan va tasdiqlanmagan qatorlar qo‘shilmaydi', async () => {
    const [a, b] = await mosla(ish('Устройство стяжек цементных толщиной 20 мм', '10', 'м2'), ish('Установка унитазов с бачком', '4', 'шт'));
    expect((await qosh([{ ...a, chiqarilgan: true }, b])).commands).toEqual([]);
  });
});
