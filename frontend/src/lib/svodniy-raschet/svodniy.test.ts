import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { BOB_NOMI, bobTaklifi, ssrHisobla, type SsrKirish, type SsrObyekt } from './hisob';
import { ssrYoz } from './eksport';
import { BOSH_QORALAMA, ssrQoralamaOl, ssrQoralamaYoz } from './qoralama';

// Sintetik ma'lumot: haqiqiy nom, narx, STIR yo'q.
const paket = (ustamali: number, ustamasiz: number, qqs_foiz: number | null = 12, narxsiz_soni = 0) => ({ ustamali, ustamasiz, qqs_foiz, narxsiz_soni });
const OBYEKTLAR: SsrObyekt[] = [
  { id: 1, nom: 'Школа на 540 мест', tur: null, paket: paket(10_000_000.55, 8_000_000.1) },
  { id: 2, nom: 'Трансформаторная подстанция ТП-1', tur: null, paket: paket(2_345_678.9, 1_900_000) },
  { id: 3, nom: 'Наружные сети водопровода и канализации', tur: null, paket: paket(3_000_000.05, 2_500_000) },
  { id: 4, nom: 'Благоустройство и озеленение территории', tur: null, paket: paket(1_111_111.11, 900_000) },
  { id: 5, nom: 'Гараж', tur: null, paket: paket(500_000.33, 400_000) },
];
const kirish = (oz: Partial<SsrKirish> = {}): SsrKirish => ({ obyektlar: OBYEKTLAR, ...oz });
const tiyin = (x: number) => Math.round(x * 100);
const MANBA_JAMI = OBYEKTLAR.reduce((a, o) => a + tiyin(o.paket!.ustamali), 0);

const kataklar = (bytes: Uint8Array) => hujjatTekshir(bytes).varaqlar.flatMap((v) => v.kataklar);
/** Fayldan: nom (C ustuni matni, boshlanishi) → Всего (H ustuni) qiymati; nom topilmasa undefined, katak bo'sh bo'lsa null. */
function fayldanQiymat(bytes: Uint8Array, nomBoshi: string): number | null | undefined {
  const k = kataklar(bytes);
  const c = k.find((x) => /^C\d+$/.test(x.ref) && (x.matn ?? '').startsWith(nomBoshi));
  if (!c) return undefined;
  const h = k.find((x) => x.ref === `H${c.ref.slice(1)}`);
  return h?.v == null ? null : Number(h.v);
}

describe('ССР: bobni taklif qilish', () => {
  it('nom bo‘yicha boblar va sababi', () => {
    expect(bobTaklifi('Трансформаторная подстанция').bob).toBe(4);
    expect(bobTaklifi('Наружные сети водопровода').bob).toBe(6);
    expect(bobTaklifi('Благоустройство территории').bob).toBe(7);
    expect(bobTaklifi('Подготовка территории строительства').bob).toBe(1);
    expect(bobTaklifi('Склад материалов').bob).toBe(3);
    expect(bobTaklifi('Подъездная автодорога').bob).toBe(5);
    expect(bobTaklifi('Tashqi tarmoqlar').bob).toBe(6);
    const r = bobTaklifi('Школа');
    expect(r).toMatchObject({ bob: 2, ishonch: 'past' });
    expect(r.sabab.length).toBeGreaterThan(5);
  });
});

describe('ССР: hisob (faqat guruhlash va yig‘ish)', () => {
  it('1–7 boblar yig‘indisi manba smeta summalari yig‘indisiga TIYINIGACHA teng', () => {
    const n = ssrHisobla(kirish());
    expect(tiyin(n.itogo17 as number)).toBe(MANBA_JAMI);
    expect(n.boblar.flatMap((b) => b.qatorlar).length).toBe(OBYEKTLAR.length);
    expect(n.boblar.map((b) => b.qatorlar.length)).toEqual([0, 1, 1, 1, 0, 1, 1]);
    expect(n.boblar.reduce((a, b) => a + tiyin(b.jami as number), 0)).toBe(MANBA_JAMI);
    expect(n.toldirilmagan.filter((y) => y.kod !== 'bob_kiritilmagan')).toEqual([]);
  });

  it('qo‘lda belgilangan bob taklifdan ustun; smeta puli o‘zgarmaydi', () => {
    const n = ssrHisobla(kirish({ qoldaBob: { 5: 2 } }));
    expect(n.boblar[1].qatorlar.map((q) => q.id)).toEqual([1, 5]);
    expect(n.boblar[1].qatorlar[1]).toMatchObject({ bobManba: 'qolda', sabab: 'foydalanuvchi belgilagan' });
    expect(tiyin(n.itogo17 as number)).toBe(MANBA_JAMI);
  });

  it('8–12 boblar, zaxira va QQS: foiz asosi va aniq tiyin', () => {
    const n = ssrHisobla(kirish({ qoshimcha: {
      8: { rejim: 'foiz', qiymat: 2.5 }, 9: { rejim: 'foiz', qiymat: 3 }, 10: { rejim: 'foiz', qiymat: 1.2 },
      11: { rejim: 'summa', qiymat: 1_000_000 }, 12: { rejim: 'summa', qiymat: 2_500_000.5 }, 13: { rejim: 'foiz', qiymat: 2 },
    } }));
    const i17 = n.itogo17 as number;
    expect(n.band8.summa).toBe(Math.round(i17 * 2.5) / 100 === n.band8.summa ? n.band8.summa : Math.round((i17 * 2.5) / 100 * 100) / 100);
    expect(tiyin(n.itogo18 as number)).toBe(tiyin(i17) + tiyin(n.band8.summa as number));
    expect(tiyin(n.itogo19 as number)).toBe(tiyin(n.itogo18 as number) + tiyin(n.band9.summa as number));
    expect(tiyin(n.itogo112 as number)).toBe(tiyin(n.itogo19 as number) + tiyin(n.band10.summa as number) + 100_000_000 + 250_000_050);
    expect(tiyin(n.itogoZaxira as number)).toBe(tiyin(n.itogo112 as number) + tiyin(n.zaxira.summa as number));
    expect(n.qqsFoiz).toBe(12);
    expect(n.qqsManba).toBe('smeta');
    expect(tiyin(n.vsego as number)).toBe(tiyin(n.itogoZaxira as number) + tiyin(n.qqs as number));
    expect(n.toldirilmagan).toEqual([]);
  });

  it('noma‘lum 0 bo‘lmaydi: summasiz obyekt bobni va pastdagi hamma «Итого»ni null qiladi', () => {
    const n = ssrHisobla(kirish({ obyektlar: [...OBYEKTLAR, { id: 6, nom: 'Складской корпус', tur: null, paket: null }], qoshimcha: { 8: { rejim: 'foiz', qiymat: 2 } } }));
    expect(n.boblar[2].jami).toBeNull();
    expect(n.itogo17).toBeNull();
    expect(n.band8.holat).toBe('nomalum');
    expect(n.itogo18).toBeNull(); expect(n.itogoZaxira).toBeNull(); expect(n.qqs).toBeNull(); expect(n.vsego).toBeNull();
    expect(n.toldirilmagan.some((y) => y.kod === 'obyekt_summa_yoq' && y.nom === 'Складской корпус')).toBe(true);
    // Boshqa boblar o'z summasini saqlaydi.
    expect(n.boblar[3].jami).toBe(2_345_678.9);
  });

  it('kiritilmagan bob summaga kirmaydi va ro‘yxatda ko‘rinadi; QQS stavkasi yo‘q — QQS va Всего null', () => {
    const n = ssrHisobla(kirish({ obyektlar: OBYEKTLAR.map((o) => ({ ...o, paket: paket(o.paket!.ustamali, o.paket!.ustamasiz, null) })) }));
    expect(n.band8.holat).toBe('kiritilmagan');
    expect(n.itogo18).toBe(n.itogo17);
    expect(n.qqsFoiz).toBeNull(); expect(n.qqs).toBeNull(); expect(n.vsego).toBeNull();
    expect(n.toldirilmagan.map((y) => y.kod)).toContain('qqs_yoq');
    expect(n.toldirilmagan.filter((y) => y.kod === 'bob_kiritilmagan').length).toBe(6);
    // Qo'lda stavka berilsa — hisoblanadi.
    const m = ssrHisobla(kirish({ obyektlar: OBYEKTLAR.map((o) => ({ ...o, paket: paket(o.paket!.ustamali, o.paket!.ustamasiz, null) })), qqsFoiz: 12 }));
    expect(m.qqsManba).toBe('qolda'); expect(m.vsego).not.toBeNull();
  });

  it('narxsiz qatorli obyekt — summa bor, lekin «to‘ldirilmagan» ro‘yxatida', () => {
    const n = ssrHisobla(kirish({ obyektlar: [{ ...OBYEKTLAR[0], paket: paket(100, 80, 12, 3) }] }));
    expect(n.itogo17).toBe(100);
    expect(n.toldirilmagan.find((y) => y.kod === 'narxsiz')).toMatchObject({ son: 3 });
  });

  it('har xil QQS stavkasi — taxmin qilinmaydi', () => {
    const n = ssrHisobla(kirish({ obyektlar: [{ ...OBYEKTLAR[0], paket: paket(100, 80, 12) }, { ...OBYEKTLAR[1], paket: paket(200, 150, 15) }] }));
    expect(n.qqsFoiz).toBeNull();
    expect(n.toldirilmagan.map((y) => y.kod)).toContain('qqs_har_xil');
  });
});

describe('ССР: Excel (qayta o‘qib tekshirish)', () => {
  const KIRISH = kirish({ qoshimcha: { 8: { rejim: 'foiz', qiymat: 2.5 }, 9: { rejim: 'foiz', qiymat: 3 }, 11: { rejim: 'summa', qiymat: 1_000_000 }, 12: { rejim: 'summa', qiymat: 2_500_000.5 }, 13: { rejim: 'foiz', qiymat: 2 } },
    smetaRaqam: { 1: '01-01' } });
  const sarlavha = { raqam: '5', sana: '2026-12-22', obyekt: 'Стройка А', zakazchik: 'ООО «Заказчик А»', pudratchi: 'ООО «Подрядчик А»', shartnoma: '№ 12' };

  it('sarlavha, boblar, imzo; taqiqlangan matn va $ formula yo‘q', () => {
    const f = ssrYoz(ssrHisobla(KIRISH), sarlavha);
    const h = hujjatTekshir(f.bytes);
    expect(f.faylNomi.endsWith('.xlsx')).toBe(true);
    for (const s of ['СВОДНЫЙ СМЕТНЫЙ РАСЧЁТ СТОИМОСТИ СТРОИТЕЛЬСТВА', 'Номера смет и расчётов', 'Строительные работы', 'Монтажные работы', 'Оборудование, мебель, инвентарь', 'Прочие затраты', 'Всего',
      'Глава 1. Подготовка территории строительства', 'Глава 7. Благоустройство и озеленение территории', 'Глава 12. Проектные и изыскательские работы, авторский надзор', 'Итого по главам 1–12', 'НДС (12 %)', 'Всего по сводному сметному расчёту', 'ООО «Заказчик А»']) {
      expect(h.matnlar.some((x) => x.includes(s)), s).toBe(true);
    }
    expect(h.matnlar.some((x) => x.includes('Графы 4–7 не заполнены'))).toBe(true);
    for (const rol of ['СОСТАВИЛ', 'ПРОВЕРИЛ', 'ЗАКАЗЧИК']) expect(h.matnlar.some((x) => x.startsWith(`${rol}:`)), rol).toBe(true);
    expect(h.taqiqlangan).toEqual([]);
    expect(h.dollarFormulalar).toEqual([]);
    expect(h.keshsizFormulalar).toEqual([]);
    // Smeta raqami (foydalanuvchi yozgan) B ustunida.
    expect(kataklar(f.bytes).some((x) => /^B\d+$/.test(x.ref) && x.matn === '01-01')).toBe(true);
  });

  it('fayldagi har bob yig‘indisi va umumiy jami ekran (hisob) bilan tiyingacha bir xil; 1–7 = manba yig‘indisi', () => {
    const n = ssrHisobla(KIRISH);
    const f = ssrYoz(n, sarlavha);
    const k = kataklar(f.bytes);
    // Har bob: fayldagi obyekt qatorlari yig'indisi (H ustuni) = «Итого по главе N».
    for (const b of n.boblar) {
      const bobQ = fayldanQiymat(f.bytes, `Итого по главе ${b.raqam}`);
      if (!b.qatorlar.length) { expect(bobQ, `bob ${b.raqam}`).toBeNull(); continue; }
      const sarlavhaK = k.find((x) => /^A\d+$/.test(x.ref) && (x.matn ?? '').startsWith(`Глава ${b.raqam}.`));
      expect(sarlavhaK).toBeDefined();
      const r0 = Number(sarlavhaK!.ref.slice(1));
      let yig = 0;
      for (let i = 1; i <= b.qatorlar.length; i++) yig += tiyin(Number(k.find((x) => x.ref === `H${r0 + i}`)!.v));
      expect(yig, `bob ${b.raqam}`).toBe(tiyin(bobQ as number));
      expect(tiyin(bobQ as number)).toBe(tiyin(b.jami as number));
    }
    expect(fayldanQiymat(f.bytes, 'Итого по главам 1–7')).toBe(n.itogo17);
    expect(tiyin(fayldanQiymat(f.bytes, 'Итого по главам 1–7') as number)).toBe(MANBA_JAMI);
    expect(fayldanQiymat(f.bytes, 'Итого по главам 1–8')).toBe(n.itogo18);
    expect(fayldanQiymat(f.bytes, 'Итого по главам 1–9')).toBe(n.itogo19);
    expect(fayldanQiymat(f.bytes, 'Итого по главам 1–12')).toBe(n.itogo112);
    expect(fayldanQiymat(f.bytes, 'Итого с резервом')).toBe(n.itogoZaxira);
    expect(fayldanQiymat(f.bytes, 'НДС')).toBe(n.qqs);
    expect(fayldanQiymat(f.bytes, 'Всего по сводному')).toBe(n.vsego);
    // Zanjir: fayldagi son-sonidan qayta qo'shilganda ham jami chiqadi.
    const q = (nom: string) => tiyin(fayldanQiymat(f.bytes, nom) as number);
    expect(q('Глава 8.') + q('Итого по главам 1–7')).toBe(q('Итого по главам 1–8'));
    expect(q('Итого по главам 1–12') + q('Резерв')).toBe(q('Итого с резервом'));
    expect(q('Итого с резервом') + q('НДС')).toBe(q('Всего по сводному'));
  });

  it('noma‘lum — bo‘sh katak (0 emas) va «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» da', () => {
    const n = ssrHisobla(kirish({ obyektlar: [...OBYEKTLAR, { id: 6, nom: 'Складской корпус', tur: null, paket: null }] }));
    const f = ssrYoz(n, sarlavha);
    expect(fayldanQiymat(f.bytes, 'Складской корпус')).toBeNull();
    expect(fayldanQiymat(f.bytes, 'Итого по главам 1–7')).toBeNull();
    expect(fayldanQiymat(f.bytes, 'Всего по сводному')).toBeNull();
    const m = hujjatTekshir(f.bytes).matnlar;
    expect(m.some((x) => x.includes('ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ'))).toBe(true);
    expect(m.some((x) => x.includes('Складской корпус') && x.includes('не рассчитана'))).toBe(true);
    expect(kataklar(f.bytes).some((x) => /^[D-H]\d+$/.test(x.ref) && x.v === '0')).toBe(false);
  });
});

describe('ССР: qoralama (brauzer, shartnoma bo‘yicha)', () => {
  const ombor = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
  it('saqlanadi va qayta o‘qiladi; shartnomalar aralashmaydi; buzuq yozuv bo‘sh qoralama beradi', () => {
    const o = ombor();
    ssrQoralamaYoz(o, 7, 100, { ...BOSH_QORALAMA, tanlangan: [1, 2], qoldaBob: { 1: 3 }, smetaRaqam: { 1: '01-01' }, qoshimcha: { 8: { rejim: 'foiz', qiymat: 2.5 } }, qqsFoiz: 12, q: { zakazchik: 'A' } });
    const x = ssrQoralamaOl(o, 7, 100);
    expect(x).toMatchObject({ tanlangan: [1, 2], qoldaBob: { 1: 3 }, smetaRaqam: { 1: '01-01' }, qoshimcha: { 8: { rejim: 'foiz', qiymat: 2.5 } }, qqsFoiz: 12, q: { zakazchik: 'A' } });
    expect(ssrQoralamaOl(o, 7, 101)).toMatchObject({ tanlangan: null, qoldaBob: {} });
    o.setItem('ssr-qoralama:7:5', '{buzuq');
    expect(ssrQoralamaOl(o, 7, 5)).toMatchObject({ tanlangan: null, qoshimcha: {} });
    o.setItem('ssr-qoralama:7:6', JSON.stringify({ qoldaBob: { 1: 99, 2: 4 }, qoshimcha: { 8: { rejim: 'x', qiymat: 1 } } }));
    expect(ssrQoralamaOl(o, 7, 6)).toMatchObject({ qoldaBob: { 2: 4 }, qoshimcha: {} });
  });
  it('bob nomlari 12 ta', () => { expect(Object.keys(BOB_NOMI)).toHaveLength(12); });
});
