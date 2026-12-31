/** Real fayllarda topilgan yolg'on topilma sabablari uchun regressiya testlari (sintetik qatorlar, real ma'lumot yo'q). */
import { describe, expect, it } from 'vitest';
import { faylFaktlari } from './fayl-tahlil';
import { birlikAjrat, normaTekshir, type NormaManba } from './norma';
import { begonaVaraqlari } from './eksport';
import { guruhla, natijaYig } from './yigish';
import { kitobOl, LRV_SARLAVHA } from './fixture';
import { kodKalit } from '../smeta-ai/resurs-kalit';
import type { Katak } from '../smeta-anatomiya/turlar';
import type { FaylFaktlari, IshFakt, Topilma } from './turlar';

const ish = (kod: string, birlik: string, resurslar: Array<[string, number, string?]>, shifr = kod): IshFakt => ({
  varaq: 'V', qator: 5, shifr, kod: kodKalit(kod), nom: 'ISH', birlik, hajm: 2, narx: null, summa: null, bolim: '',
  resurslar: resurslar.map(([k, norma, b], i) => ({ varaq: 'V', qator: 6 + i, kod: k, nom: `R${k}`, birlik: b ?? 'М3', norma, hajm: null, narx: null, summa: null, guruh: null, ishQator: 5 })),
});
const fk = (ishlar: IshFakt[]): FaylFaktlari => ({
  fayl: 'f', varaqlar: [], ishlar, resurslar: ishlar.flatMap((i) => i.resurslar), resManba: 'lrv', arifmetika: [],
  arifmetikaSanoq: { qatorJami: 0, ishJami: 0, jamiJami: 0, formulaJami: 0, jamiIsbotlanmadi: 0, yaxlitlash: 0 }, takror: [], ustama: [], ogohlar: [], matn: '',
});
const cat = (birlik: { scale: number | null; baza: string | null }, sarf: Array<[string, number, string?]>, toplam = true): NormaManba => ({
  topish: (k) => (k === kodKalit('E6-1-1') ? [{ id: 'w', kod: 'E6-1-1', ...birlik }] : []),
  sarf: async () => sarf.map(([k, n, b]) => ({ kodlar: [kodKalit(k)!], nom: null, norma: n, birlik: b ?? null })),
  toplamBor: () => toplam,
});

const Q = { jami: 0, solishtirildi: 0, sabablar: {} };

describe('yolg‘on topilmalarni kamaytirish', () => {
  it('ishning barcha farqli resurslari bir xil koeffitsient bilan — bitta «norma_koef» qatori', async () => {
    const f = fk([ish('E6-1-1', '100М3', [['1', 30], ['2', 3], ['3', 6], ['4', 1]])]);
    const n = await normaTekshir(f, cat({ scale: 100, baza: 'м3' }, [['1', 10], ['2', 1], ['3', 2], ['4', 1]]));
    expect(n.topilmalar.map((t) => t.kichik)).toEqual(['norma_koef']);
    expect(n.topilmalar[0]).toMatchObject({ koef: 3, fayl: '3', solishtirilgan: '4' });
  });

  it('shifrda yozilgan koeffitsient (К=3) farqni tushuntiradi; boshqa koeffitsient — topilma bor', async () => {
    const tushuntirilgan = fk([ish('E6-1-1', '100М3', [['1', 30], ['2', 3]], 'E6-1-1 К=3')]);
    expect((await normaTekshir(tushuntirilgan, cat({ scale: 100, baza: 'м3' }, [['1', 10], ['2', 1]]))).topilmalar).toEqual([]);
    const boshqa = fk([ish('E6-1-1', '100М3', [['1', 30], ['2', 3]], 'E6-1-1 К=2')]);
    expect((await normaTekshir(boshqa, cat({ scale: 100, baza: 'м3' }, [['1', 10], ['2', 1]]))).topilmalar).toHaveLength(1);
  });

  it('resurs birligi boshqa (кг va т): o‘tkazib solishtiriladi; o‘tkazib bo‘lmasa — solishtirilmadi', async () => {
    const n = await normaTekshir(fk([ish('E6-1-1', 'М3', [['9', 7.6, 'КГ']])]), cat({ scale: 1, baza: 'м3' }, [['9', 0.0076, 'т']]));
    expect(n.topilmalar).toEqual([]);
    expect(n.sarf.solishtirildi).toBe(1);
    const x = await normaTekshir(fk([ish('E6-1-1', 'М3', [['9', 7.6, 'ЛИСТ']])]), cat({ scale: 1, baza: 'м3' }, [['9', 0.0076, 'т']]));
    expect(x.sarf.sabablar.resurs_birlik_farqli).toBe(1);
  });

  it('shifr katalogda yo‘q: «ДОП» shifr yoki to‘plam yo‘q — solishtirilmadi; to‘plam bor — «topilmadi»', async () => {
    const dop = await normaTekshir(fk([ish('E7-1-1', 'М3', [], 'E7-1-1 ШНК.ДОП.8')]), cat({ scale: 1, baza: 'м3' }, []));
    expect(dop.ish.sabablar.dop_shifr).toBe(1);
    const yoqTop = await normaTekshir(fk([ish('E7-1-1', 'М3', [])]), cat({ scale: 1, baza: 'м3' }, [], false));
    expect(yoqTop.ish.sabablar.toplam_katalogda_yoq).toBe(1);
    const bor = await normaTekshir(fk([ish('E7-1-1', 'М3', [])]), cat({ scale: 1, baza: 'м3' }, []));
    expect(bor.topilmalar.map((t) => t.kichik)).toEqual(['norma_kod_yoq']);
  });

  it('ish nomi shifridagi norma nomiga mos kelmasa — «norma_nom» (ikkala nom bilan); mos nomda va nomsiz katalogda topilma yo‘q', async () => {
    const nomli = (nom: string | null): NormaManba => ({ ...cat({ scale: 100, baza: 'м3' }, []), topish: () => [{ id: 'w', kod: 'E6-1-1', scale: 100, baza: 'м3', nom }] });
    const f = (nom: string) => fk([{ ...ish('E6-1-1', '100М3', []), nom }]);
    const boshqa = await normaTekshir(f('ОКРАСКА СТЕН ВОДОЭМУЛЬСИОННЫМИ СОСТАВАМИ'), nomli('Устройство бетонной подготовки'));
    expect(boshqa.topilmalar).toMatchObject([{ kichik: 'norma_nom', fayl: 'ОКРАСКА СТЕН ВОДОЭМУЛЬСИОННЫМИ СОСТАВАМИ', solishtirilgan: 'Устройство бетонной подготовки', pul: null }]);
    expect((await normaTekshir(f('Устройство подготовки из бетона толщ. 100 мм'), nomli('Устройство бетонной подготовки'))).topilmalar).toEqual([]);
    expect((await normaTekshir(f('Beton tayyorgarlik qatlami quyish'), nomli('Устройство бетонной подготовки'))).topilmalar).toEqual([]);
    const nomsiz = await normaTekshir(f('Окраска стен'), nomli(null));
    expect(nomsiz.topilmalar).toEqual([]);
    expect(nomsiz.nom).toMatchObject({ jami: 1, solishtirildi: 0, sabablar: { katalog_nom_yoq: 1 } });
  });

  it('Excel hisobotda guruhlangan topilmaning hamma joyi varaq va qatori bilan yoziladi', () => {
    const t: Topilma = { id: 'a', tur: 'norma', kichik: 'norma_nom', varaq: 'В1', qator: 5, kod: 'E6-1-1', nom: 'Окраска', fayl: 'Окраска', solishtirilgan: 'Подготовка', koef: null, pul: null };
    const v = begonaVaraqlari(natijaYig(fk([]), { topilmalar: [t, { ...t, id: 'b', varaq: 'В2', qator: 9 }], ish: Q, nom: Q, birlik: Q, sarf: Q, xato: null }, null), { davr: '', hudud: '', chegaraFoiz: 5, sana: '' });
    expect(v[1].qatorlar).toHaveLength(1);
    expect(v[1].qatorlar[0].at(-1)).toBe('«В1»!5; «В2»!9');
  });

  it('birlik: «м 2» (probel bilan) tanib olinadi', () => {
    expect(birlikAjrat('100 м 2 окрашиваемой поверхности')).toEqual({ scale: 100, baza: 'М2' });
    expect(birlikAjrat('1000 м 3')).toEqual({ scale: 1000, baza: 'М3' });
  });

  it('ko‘paytirilgan birlik (100 м3 ↔ 1 м3) — birlik farqi koeffitsient bilan; noma‘lum so‘z birlik — «birlik noaniq»', async () => {
    const k = await normaTekshir(fk([ish('E6-1-1', '100М3', [])]), cat({ scale: 1, baza: 'м3' }, []));
    expect(k.topilmalar[0].kichik).toBe('norma_birlik');
    expect([100, 0.01]).toContain(k.topilmalar[0].koef);
    const n = await normaTekshir(fk([ish('E6-1-1', 'ШТ', [])]), cat({ scale: 1, baza: 'вентилятор' }, []));
    expect(n.topilmalar).toEqual([]);
    expect(n.birlik.sabablar.birlik_noaniq).toBe(1);
  });

  it('bir xil narx topilmalari bitta qatorga guruhlanadi: pul yig‘indisi, qator soni, joylar', () => {
    const t = (qator: number, pul: number): Topilma => ({ id: `n${qator}`, tur: 'narx', kichik: 'narx_yuqori', varaq: 'V', qator, kod: '615-1', nom: 'БЕТОН', fayl: '700 000', solishtirilgan: '600 000', koef: 1.1667, pul });
    const g = guruhla([t(5, 100.5), t(9, 200.25), { ...t(12, 5), solishtirilgan: '500 000' }]);
    expect(g).toHaveLength(2);
    expect(g[0]).toMatchObject({ soni: 2, pul: 300.75, qator: 5, joylar: [['V', 5], ['V', 9]] });
    expect(g[1].soni).toBe(1);
    const tk = (q: number): Topilma => ({ id: `t${q}`, tur: 'takror', kichik: 'takror', varaq: 'V', qator: q, kod: 'A', nom: 'X', fayl: '1', solishtirilgan: '2', koef: null, pul: 1 });
    expect(guruhla([tk(1), tk(2)])).toHaveLength(2);
  });

  it('takror: «на каждые…» qo‘shimcha qator, hajm 1 va summasi boshqa qator takror emas', () => {
    const r = (q: number, kod: string, nom: string, hajm: number, summa: number): Katak[] => [String(q), kod, nom, 'М2', null, hajm, null, summa];
    const f = faylFaktlari(kitobOl([
      ...LRV_SARLAVHA,
      ['РАЗДЕЛ 1'],
      r(1, 'E6-1-2', 'БЕТОН', 5, 1000), r(2, 'E6-1-2', 'БЕТОН', 5, 1000),
      r(3, 'E6-1-3', 'СТЯЖКА', 5, 800), r(4, 'E6-1-3', 'СТЯЖКА НА КАЖДЫЕ 5 ММ', 5, 800),
      r(5, 'E6-1-4', 'ЩИТ', 1, 700), r(6, 'E6-1-4', 'ЩИТ', 1, 700),
      r(7, 'E6-1-5', 'ПЛИТА', 4, 900), r(8, 'E6-1-5', 'ПЛИТА', 4, 950),
    ]));
    expect(f.takror.map((t) => t.kod)).toEqual(['E6-1-2']);
  });

  it('arifmetika: 1 so‘mdan kichik farq ro‘yxatga chiqmaydi; «isbotlanmadi» ИТОГО ro‘yxatga chiqmaydi, qamrovda sanaladi', () => {
    const f = faylFaktlari(kitobOl([
      ...LRV_SARLAVHA,
      ['РАЗДЕЛ 1'],
      ['1', 'E6-1-1', 'ИШ', 'М3', null, 1, null, null],
      ['1.1', '1', 'ТРУД', 'ЧЕЛ-Ч', 1, 3, 1000.1234, 3000.5],
      ['ИТОГО', null, null, null, null, null, null, 123456],
    ]));
    expect(f.arifmetika).toEqual([]);
    expect(f.arifmetikaSanoq.yaxlitlash + f.arifmetikaSanoq.jamiIsbotlanmadi).toBeGreaterThan(0);
  });
});
