import { describe, expect, it } from 'vitest';
import { lugatKalit } from '../ombor-moslash/lugat';
import { davrOrtachasi, eslangan, hujjatQatorlari, kirimJuftla, manbaGuruh, narxTaqsimla, sinonimXaritasi } from './bir-c';
import type { Kirim } from './hisob';
import { excelNarxOqi } from './narx-kiritish';
import { bittaNds, kuzatuvlarga, narxBiriktir, type Kuzatuv } from './kuzatuv';
import { realNarxTopuvchi, tortNarx, tortXulosa, yopishTahlili } from './solishtirma';

/* Sintetik ma'lumot: 1C ombor hisoboti, to'rt narx va F-2 da arzon yopish. Hamma kutilgan son qo'lda hisoblangan. */
const K = (id: number, sana: string, nomi: string, birligi: string, narx: number | null, taminotchi: string | null): Kirim => ({ id, sana, nomi, birligi, miqdor: 10, narx, taminotchi, obyektId: null, hujjat: null });
// 1C shakli: ikki qavatli sarlavha, kk.oo.yy sana, qatorlarning bir qismida sana va ta'minotchi yo'q, oxirida narxsiz jami.
const VARAQ = [
  [null, null, 'Hisobot'], [],
  ['№', 'Код', 'Наименование', 'Ед. изм.', 'Дата', 'Цена', 'Остаток', null, 'Приход', null, 'Расход', null, 'Поставщик', 'Склад'],
  [null, null, null, null, null, null, 'Коли- чество', 'Сумма', 'Коли- чество', 'Сумма', 'Коли- чество', 'Сумма', null, null],
  [1, 11, 'Цемент М400', 'т', '05.03.26', 1_000_000, null, null, 10, 10_000_000, null, null, 'ООО Альфа', 'A'],
  [2, 11, 'Цемент М400', 'т', '20.03.26', 1_100_000, null, null, 10, 11_000_000, null, null, 'ООО Альфа', 'A'],
  [3, 12, 'Труба полиэтиленовая напорная 110', 'м', null, 50_000, null, null, 5, 250_000, null, null, null, 'A'],
  [4, 13, 'Кабель медный ВВГ 3х2.5', 'м', null, 9_000, null, null, 5, 45_000, null, null, null, 'A'],
  [5, 13, 'Кабель медный ВВГ 3х2.5', 'м', null, 12_000, null, null, 5, 60_000, null, null, null, 'A'],
  [6, 14, 'Краска белая', 'кг', null, null, null, null, null, null, 5, 100, null, 'A'],
];
const KIRIM = [
  K(1, '2026-03-06', 'Цемент М400', 'тн', null, 'Альфа'), K(2, '2026-03-22', 'Цемент М400', 'тн', null, 'Альфа'),
  K(3, '2026-06-22', 'Цемент М400', 'тн', null, 'Альфа'), K(4, '2026-03-06', 'Цемент М400', 'тн', null, 'Бета'), K(5, '2026-03-06', 'Цемент М400', 'тн', 990_000, 'Альфа'),
  K(6, '2026-04-01', 'Труба полиэтилен напорн. 110', 'м', null, null), K(7, '2026-04-01', 'Труба полиэтилен напорн. 160', 'м', null, null),
  K(8, '2026-04-01', 'Кабель медный ВВГ 3х2.5', 'м', null, null),
];

describe('1C hisoboti: o\'qish va moslash', () => {
  const o = excelNarxOqi(VARAQ);
  it('ikki qavatli sarlavha, ikki xonali yil; tartib raqami hujjat raqami emas', () => {
    expect(o.qatorlar[0]).toEqual({ qator: 5, kod: '11', nomi: 'Цемент М400', birligi: 'т', sana: '2026-03-05', taminotchi: 'ООО Альфа', narx: 1_000_000, hujjat: null });
    expect(o.qatorlar).toHaveLength(5); expect(o.xatolar).toEqual([{ qator: 10, kod: 'NARX_YOQ' }]);
  });
  const g = manbaGuruh(o.qatorlar), j = kirimJuftla(KIRIM, g), bol = (nomi: string) => j.find((x) => x.nomi === nomi)!;
  const TR = 'Труба полиэтилен напорн. 110';
  it('kirim nomidan 1C ga: aniq nom o\'zi bog\'lanadi; boshqacha yozilgani faqat taklif; boshqa diametrga taklif yo\'q; ko\'p kirimlisi birinchi', () => {
    expect(j.map((x) => [x.nomi, x.holat, x.kirimlar.length])).toEqual([['Цемент М400', 'aniq', 4], [TR, 'taklif', 1], ['Труба полиэтилен напорн. 160', 'yoq', 1], ['Кабель медный ВВГ 3х2.5', 'aniq', 1]]);
    expect(bol(TR).tanlangan).toBeNull(); expect(bol(TR).nomzodlar.map((x) => x.nomi)).toEqual(['Труба полиэтиленовая напорная 110']);
  });
  it('narx: yaqin sana; uzoq sana, boshqa ta\'minotchi va ikki xil narx yozilmaydi; bor narxga tegilmaydi', () => {
    // 1 -> 05.03 (1 kun), 2 -> 20.03 (2 kun), 3 -> 94 kun: uzoq, 4 -> Beta: boshqa ta'minotchi, 8 -> sanasiz 9 000 va 12 000: ziddiyat. 6 tasdiqlanmagan.
    expect(narxTaqsimla(j, g)).toEqual({ yozuvlar: [{ harakat_id: 1, narx: 1_000_000, moslik: 'aniq', qator: 5, asl_nom: null }, { harakat_id: 2, narx: 1_100_000, moslik: 'aniq', qator: 6, asl_nom: null }], ziddiyat: 1, sanaUzoq: 1, taminotchiBoshqa: 1 });
  });
  it('sanaga qaramaslik (davr o\'rtachasi): uzoq sana va boshqa ta\'minotchi ham narx oladi, hammasi taxminiy; ikki xil narx baribir yozilmaydi', () => {
    // 3 (22.06): eng yaqini 20.03 -> 1 100 000; 4 (Beta, 06.03): eng yaqini 05.03 -> 1 000 000.
    const r = narxTaqsimla(j, g, true);
    expect(r.yozuvlar.map((x) => [x.harakat_id, x.narx, x.moslik])).toEqual([[1, 1_000_000, 'oyna'], [2, 1_100_000, 'oyna'], [3, 1_100_000, 'oyna'], [4, 1_000_000, 'oyna']]);
    expect(r).toMatchObject({ ziddiyat: 1, sanaUzoq: 0, taminotchiBoshqa: 0 });
    // 5 qatordan 3 tasi sanasiz -> davr o'rtachasi; teng bo'lsa — yo'q.
    expect([davrOrtachasi(o.qatorlar), davrOrtachasi(o.qatorlar.slice(0, 4)), davrOrtachasi([])]).toEqual([true, false, false]);
  });
  it('tasdiqlangan juft: narx va 1C dagi asl nomi yoziladi; keyingi safar kuzatuvdan eslab o\'zi bog\'lanadi', () => {
    const t = j.map((x) => (x.nomi === TR ? { ...x, tanlangan: x.nomzodlar[0].kalit } : x));
    expect(narxTaqsimla(t, g).yozuvlar).toContainEqual({ harakat_id: 6, narx: 50_000, moslik: 'oyna', qator: 7, asl_nom: 'Труба полиэтиленовая напорная 110' });
    const kuz = kuzatuvlarga([{ id: 1, manba_tur: 'prixod', manba_id: 6, narx: 50_000, nds_holati: 'nds_siz', ishonch: 'taxminiy', sana: '2026-04-01', nom_key: null, birlik_key: null, manba_snapshot: { nom: TR, birlik: 'м', asl_nom: 'Труба полиэтиленовая напорная 110' } }]);
    expect(kirimJuftla([K(60, '2026-07-01', TR, 'м', null, null)], g, eslangan(kuz))[0]).toMatchObject({ holat: 'eslab', tanlangan: bol(TR).nomzodlar[0].kalit });
  });
  it('bitta 1C pozitsiyasiga ko\'p kirim nomi tushadi; odam tasdiqlagan va sanasi yaqini — tasdiqlangan', () => {
    const m = manbaGuruh([{ qator: 1, kod: null, nomi: 'Цемент М400', birligi: 'т', sana: '2026-03-05', taminotchi: null, narx: 100, hujjat: null }]), kalit = [...m.keys()][0];
    const x = kirimJuftla([K(1, '2026-03-06', 'Цемент портланд М400', 'т', null, null), K(2, '2026-03-07', 'Цемент марки М400', 'т', null, null)], m).map((y) => ({ ...y, tanlangan: kalit }));
    expect(narxTaqsimla(x, m).yozuvlar.map((y) => [y.harakat_id, y.moslik])).toEqual([[1, 'tasdiqlangan'], [2, 'tasdiqlangan']]);
  });
  it('qisqartma ishonchli taklif (>= 0,75), boshqa material esa emas — ommaviy tasdiqqa tushmaydi', () => {
    const ball = (a: string, b: string) => kirimJuftla([K(1, '2026-03-06', a, 'шт', null, null)], manbaGuruh([{ qator: 1, kod: null, nomi: b, birligi: 'шт', sana: null, taminotchi: null, narx: 1, hujjat: null }]))[0].nomzodlar[0]?.ball ?? 0;
    for (const [a, b] of [['Кабель медн. ВВГ 3х2.5', 'Кабель медный ВВГ 3х2.5'], ['Труба полиэтилен напорн. 110', 'Труба полиэтиленовая напорная 110'], ['Краска фасад. белая', 'Краска фасадная белая']]) expect(ball(a, b), a).toBeGreaterThanOrEqual(0.75);
    for (const [a, b] of [['Краска фасадная красная', 'Краска фасадная белая'], ['Кран шаровый 25 латунный', 'Кран шаровый 25 стальной'], ['Отвод стальной 90 57', 'Отвод стальной оцинкованный 90 57'], ['Болт М12 оцинк.', 'Гайка М12 оцинк.']]) expect(ball(a, b), a).toBeLessThan(0.75);
  });
  it('ombor lug\'ati: smetadagi yozilish kirimdagi materialga keladi (F-2 signali)', () => {
    expect(sinonimXaritasi([{ ibora_kalit: lugatKalit('Труба ПЭ 110'), kanonik: TR, birlik: 'м' }])('Труба ПЭ 110', 'м')).toBe(bol(TR).kalit);
  });
});

const F = (narx: number, sana: string, kalit = 'cement m 400|tn', o: Partial<Kuzatuv> = {}): Kuzatuv => ({ id: 1, manba: 'faktura', harakatId: null, nomi: 'x', birligi: 'т', kalit, narx, sana, taminotchi: null, nds: 'siz', ishonch: 'kuzatilgan', hujjat: null, ...o });
describe('bitta material — to\'rt narx', () => {
  const kat = [{ nomi: 'Цемент М400', birligi: 'т', narx: 900_000, chorak: '2025-Q4' }, { nomi: 'Цемент М400', birligi: 'т', narx: 1_050_000, chorak: '2026-Q1' }, { nomi: 'Цемент М400', birligi: 'т', narx: 1_150_000, chorak: '2026-Q1' }];
  const kirim = [K(1, '2026-03-06', 'Цемент М400', 'т', 1_200_000, 'Альфа'), K(2, '2026-01-06', 'Цемент М400', 'т', 1_000_000, 'Альфа'), K(3, '2026-05-06', 'Цемент М400', 'т', null, 'Альфа')];
  it('kirim fakturadan yuqori, smeta va katalog past', () => {
    const n = tortNarx('cement m 400|tn', { smeta: 800_000, kirimlar: kirim, kuzatuvlar: [F(1_000_000, '2026-03-05'), F(1, '2026-03-05', 'boshqa|tn')], katalog: kat });
    // Oxirgi narxli kirim 1 200 000; katalog oxirgi chorak medianasi (1 050 000 + 1 150 000)/2 = 1 100 000.
    expect(n).toEqual({ smeta: 800_000, katalog: { narx: 1_100_000, chorak: '2026-Q1', soni: 2 }, faktura: { narx: 1_000_000, sana: '2026-03-05', taminotchi: null }, kirim: { narx: 1_200_000, sana: '2026-03-06', taminotchi: 'Альфа' } });
    // Kirim fakturadan +20%; smeta -33,3%; katalog -8,3%.
    expect(tortXulosa(n).map((x) => [x.kod, Math.round(x.foiz! * 10) / 10])).toEqual([['KIRIM_YUQORI', 20], ['SMETA_PAST', 33.3], ['KATALOG_PAST', 8.3]]);
  });
  it('kirim narxi yo\'q — faktura asos; ikkalasi yo\'q — noma\'lum; uzoq faktura solishtirilmaydi', () => {
    const b = { smeta: 1_000_000, katalog: [] };
    expect(tortXulosa(tortNarx('cement m 400|tn', { ...b, kirimlar: [], kuzatuvlar: [F(1_000_000, '2026-01-01')] }))).toEqual([{ kod: 'MOS' }]);
    expect(tortXulosa(tortNarx('cement m 400|tn', { ...b, kirimlar: [], kuzatuvlar: [] }))).toEqual([{ kod: 'NARX_YOQ' }]);
    expect(tortXulosa(tortNarx('cement m 400|tn', { ...b, smeta: null, kirimlar: kirim, kuzatuvlar: [F(500_000, '2025-03-05')] }))).toEqual([{ kod: 'MOS' }]);
  });
});

describe('F-2: arzon yopish', () => {
  const real = realNarxTopuvchi([F(1_200_000, '2026-03-06', undefined, { manba: 'kirim' }), F(2_000_000, '2026-06-01', undefined, { manba: 'kirim' }), F(5, '2026-03-20'), F(900, '2024-01-01', 'kirpich|dona', { manba: 'kirim' }), F(100_000, '2026-02-01', 'pesok|m3')]);
  const q = (ref: number, nomi: string, birligi: string, hajm: number, narx: number | null, x = {}) => ({ ref, nomi, birligi, hajm, narx, gacha: '2026-03-31', ...x });
  it('zarar, foyda va noma\'lum; keyingi oy kirimi hisobga olinmaydi', () => {
    const r = yopishTahlili([q(1, 'Цемент М400', 'т', 10, 900_000), q(2, 'Песок', 'м3', 20, 110_000), q(3, 'Кирпич', 'шт', 100, 800), q(4, 'Цемент М400', 'т', 5, null), q(5, 'Цемент М400', 'т', 1, 1_180_000)], real);
    // Sement: (1 200 000 - 900 000) x 10 = 3 000 000, smeta 25% past. Qum fakturadan: (100 000 - 110 000) x 20 = -200 000 (foyda).
    // G'isht: kirim 2 yil oldin — noma'lum. 4: narxsiz — noma'lum. 5: 1,7% — chegaradan kichik, aytilmaydi.
    expect(r.arzon).toHaveLength(1); expect(r.arzon[0]).toMatchObject({ ref: 1, foiz: -25, zarar: 3_000_000, real: { narx: 1_200_000, sana: '2026-03-06', manba: 'kirim' } });
    expect(r.qimmat[0]).toMatchObject({ ref: 2, zarar: -200_000, real: { manba: 'faktura' } });
    expect(r).toMatchObject({ zarar: 3_000_000, foyda: 200_000, tekshirildi: 3, nomalum: 2 });
  });
  it('storno o\'z plyusini yopadi; tekshirib bo\'lmasa zarar 0 emas, noma\'lum', () => {
    const a = { obyektId: 5, akt: '3' };
    expect(yopishTahlili([q(1, 'Цемент М400', 'т', 10, 900_000, a), q(2, 'Цемент М400', 'т', -10, 900_000, a)], real)).toMatchObject({ arzon: [], qimmat: [], zarar: 0 });
    expect(yopishTahlili([q(1, 'Кирпич', 'шт', 1, 5)], real)).toMatchObject({ zarar: null, foyda: null, nomalum: 1 });
  });
});

describe('narx kuzatuvi — yagona manba', () => {
  const X = (id: number, manba_id: number | null, o = {}) => ({ id, manba_tur: 'prixod', manba_id, narx: '100', nds_holati: 'nds_siz', ishonch: 'kuzatilgan', sana: '2026-03-06', nom_key: 'cement', birlik_key: 'tn', manba_snapshot: { nom: 'Цемент', birlik: 'т', postavshik: 'Альфа' }, ...o });
  it('storno qilingan kirim, 0 narx va KP tashlanadi; snapshotsiz qator kalitdan o\'qiladi', () => {
    const k = kuzatuvlarga([X(1, 1), X(2, 2), X(3, 3, { narx: 0 }), X(4, 4, { manba_tur: 'kp' }), X(5, 5, { nds_holati: 'nds_bilan', ishonch: 'boshqa', manba_snapshot: null })], new Set([2]));
    expect(k.map((x) => [x.id, x.nds, x.ishonch, x.kalit])).toEqual([[1, 'siz', 'kuzatilgan', 'cement|tn'], [5, 'siz', 'taxminiy', 'cement|tn']]);
    expect(narxBiriktir([K(1, '2026-03-06', 'Цемент', 'т', 7, null), K(9, '2026-03-06', 'Цемент', 'т', 7, null)], k).map((x) => x.narx)).toEqual([100, null]); // kuzatuvi yo'q narx ishlatilmaydi
  });
  it('QQS holati noma\'lum narx QQS siz narx bilan aralashmaydi: ko\'pi qoladi, teng bo\'lsa — ma\'lumi', () => {
    const n = (id: number, nds: 'siz' | 'nomalum', nomi = 'Цемент') => ({ ...K(id, '2026-03-06', nomi, 'т', 100, null), nds });
    const r = bittaNds([n(1, 'siz'), n(2, 'nomalum'), n(3, 'nomalum'), n(4, 'siz', 'Кирпич'), n(5, 'nomalum', 'Кирпич'), K(6, '2026-03-06', 'Цемент', 'т', null, null)]);
    expect(r.kirimlar.filter((x) => x.narx != null).map((x) => x.id)).toEqual([2, 3, 4]); expect([r.chetda, r.nomalum]).toEqual([2, 2]);
  });
  it('faktura qatori: kirimga narx bergani qayta yozilmaydi, sanasizi sanaladi, bog\'langani kirimdagi nom bilan', () => {
    const g = manbaGuruh(excelNarxOqi(VARAQ).qatorlar), j = kirimJuftla([K(1, '2026-03-06', 'Цемент М400', 'тн', null, 'Альфа')], g), t = narxTaqsimla(j, g);
    // 5-qator kirimga ketdi; 6-qator (20.03) alohida kuzatuv; quvur va kabel (3 qator) sanasiz. QQS bilan 1 100 000 / 1,12 = 982 142,86.
    expect(hujjatQatorlari(j, g, t, 'bilan')).toEqual({ sanasiz: 3, qatorlar: [{ nom: 'Цемент М400', birlik: 'тн', sana: '2026-03-20', postavshik: 'ООО Альфа', asl_nom: null, moslik: 'aniq', narx: 982_142.86, nds_holati: 'nds_bilan', narx_xom: 1_100_000 }] });
  });
});
