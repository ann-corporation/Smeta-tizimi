import { describe, expect, it } from 'vitest';
import namuna from './tasnif-namunalar.json';
import { foizBazasidanChiqadimi, guruhlarniTasnifla, nomMos, nomSozlari, perevozkaIshimi, perevozkaQatorlari, tashishShifrimi } from './tasnif';
import { transportYoyYuki, daraxtPerevozka, daraxtResurslari } from './varaq';
import { smetaTransportTaklifi } from './smeta-yuk';

describe('tasnif: perevozka/avtovozka ish namunasi (SQL bilan bir xil fayl)', () => {
  it.each(namuna.tashish)('tashish %j', (c) => {
    expect(perevozkaIshimi({ tur: c.tur, kod: c.kod, nom: c.nom })).toBe(c.mos);
  });
  it.each(namuna.nomMos)('nomMos %j', (c) => {
    expect(nomMos(c.material, c.ish)).toBe(c.mos);
  });
  it('tashishShifrimi: faqat shifr (Е310/С310/Е311, kirill va lotin)', () => {
    for (const k of ['Е310-0101', 'С310-1005', 'E311-0001', ' c310 ']) expect(tashishShifrimi(k)).toBe(true);
    for (const k of ['Е3101-1', 'Е312-1', '', null]) expect(tashishShifrimi(k)).toBe(false);
  });
  it('nomSozlari: ё=е, qisqa va ma\'nosiz so\'zlar tashlanadi', () => {
    expect(nomSozlari('Щебень фракции 20-40 мм для дорог')).toEqual(['щебень', 'фракции', 'дорог']);
    expect(nomSozlari('Ёмкость')).toEqual(['емкость']);
  });
});

describe('tasnif: bitta usul — % bazasidan chiqadiganlar', () => {
  it('tkm / narx_ichida / ish chiqadi; foiz va NULL chiqmaydi', () => {
    for (const u of ['tkm', 'narx_ichida', 'ish']) expect(foizBazasidanChiqadimi(u)).toBe(true);
    for (const u of ['foiz', null, undefined, '']) expect(foizBazasidanChiqadimi(u)).toBe(false);
  });
  it('guruhlarniTasnifla: perevozka qatori nomi bilan qoplasa ish, aks holda tkm', () => {
    const per = perevozkaQatorlari([{ tur: 'rs', kod: 'Т·КМ', nom: 'ПЕРЕВОЗКА: ГПС — 100 Т × 10 КМ' }, { tur: 'rs', kod: '1', nom: 'Щебень' }]);
    expect(per).toHaveLength(1);
    const t = guruhlarniTasnifla([{ material: 'ГПС' }, { material: 'Песок' }], per);
    expect(t.map((x) => x.usul)).toEqual(['ish', 'tkm']);
    expect(t[0].qoplovchi).toContain('ГПС');
  });
});

describe('import (#830 «трансп.» varag\'i) tasnifni oziqlantiradi', () => {
  const varaq = { qatorlar: [
    { material: 'ГПС', birlik: 'м3', miqdor: 100, tonna: 150, km: 10, hisob_tkm: 1500, narx: 1000, summa: 1_500_000 },
    { material: 'Щебень', birlik: 'м3', miqdor: 50, tonna: 75, km: 10, hisob_tkm: 750, narx: 1000, summa: 750_000 },
  ], tkm_narx: 1000, ogohlantirish: [] as string[] };
  const res = [{ kod: '12303', nom: 'ГПС', birlik: 'м3' }, { kod: '12101', nom: 'Щебень', birlik: 'м3' }];

  it('perevozka qatori yo\'q — barcha guruh tkm (avvalgi natija aynan)', () => {
    const y = transportYoyYuki(varaq, res);
    expect(y.qatorlar.map((g) => g.material)).toEqual(['ГПС', 'Щебень']);
    expect(y.ish).toBeUndefined();
    expect(transportYoyYuki(varaq, res, 0.5, [])).toEqual(y);
  });
  it('hamroh perevozka qatori ГПС ni qoplagan — ГПС t·km yoyilmaydi (ish), Щебень tkm; ogohlantirish', () => {
    const per = perevozkaQatorlari([{ tur: 'rs', kod: 'Т·КМ', nom: 'ПЕРЕВОЗКА: ГПС — 150 Т × 10 КМ' }]);
    const y = transportYoyYuki(varaq, res, 0.5, per);
    expect(y.qatorlar.map((g) => g.material)).toEqual(['Щебень']);
    expect(y.ish).toEqual([{ material: 'ГПС', qoplovchi: 'ПЕРЕВОЗКА: ГПС — 150 Т × 10 КМ' }]);
    expect(y.ogohlantirish.join(' ')).toMatch(/qoplangan/);
  });
  it('daraxt: perevozka qatorlari material resurs emas (t·km yoyish ularni topmaydi)', () => {
    const tree = [{ type: 'rz', nom: 'Y', children: [
      { type: 'bl', kod: 'РАСЧЁТ Т·КМ', nom: 'ПЕРЕВОЗКА МЕСТНЫХ МАТЕРИАЛОВ', children: [{ type: 'rs', kod: 'Т·КМ', nom: 'ПЕРЕВОЗКА: ГПС — 5 Т', bir: 'Т·КМ', children: [] }] },
      { type: 'rs', kod: '12303', nom: 'ГПС', bir: 'м3', children: [] }] }];
    expect(daraxtResurslari(tree).map((r) => r.kod)).toEqual(['12303']);
    expect(daraxtPerevozka(tree).map((p) => p.nom)).toEqual(['ПЕРЕВОЗКА МЕСТНЫХ МАТЕРИАЛОВ', 'ПЕРЕВОЗКА: ГПС — 5 Т']);
  });
  it('smetaTransportTaklifi: daraxtdagi perevozka qatori guruhni ish ga o\'tkazadi', () => {
    const grid = [['Наименование материалов', 'Ед.изм', 'Кол-во', 'Кол-во (тн)', 'Дальность возки (км)', 'Грузооборот тн.км.', 'Стоимость тн.км', 'Стоимость всего'],
      ['ГПС', 'м3', 100, 150, 10, 1500, 1000, 1500000], ['Щебень', 'м3', 50, 75, 10, 750, 1000, 750000]];
    const tree = [{ type: 'rs', kod: '12303', nom: 'ГПС', bir: 'м3', children: [] }, { type: 'rs', kod: '12101', nom: 'Щебень', bir: 'м3', children: [] },
      { type: 'rs', kod: 'Т·КМ', nom: 'ПЕРЕВОЗКА: ГПС — 150 Т × 10 КМ', bir: 'Т·КМ', children: [] }];
    const t = smetaTransportTaklifi([{ name: 'трансп.', rows: grid }], tree)!;
    expect(t.qatorlar.map((g) => g.material)).toEqual(['Щебень']);
    expect(t.ish?.map((g) => g.material)).toEqual(['ГПС']);
    const bos = smetaTransportTaklifi([{ name: 'трансп.', rows: grid }], tree.slice(0, 2))!;
    expect(bos.qatorlar.map((g) => g.material)).toEqual(['ГПС', 'Щебень']);
  });
});
