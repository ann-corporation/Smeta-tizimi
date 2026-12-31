/** Akt hajmi ↔ fakt: qo'lda hisoblangan kutilmalar, sintetik ma'lumot. */
import { describe, expect, it } from 'vitest';
import { hajmMatni } from './ijro-toplam/qamrov';
import { qoralamaTanlangandan } from './aosr-qoralama';
import { aktdagiHajmlar, hajmShovqini, aktHajmHolati, aktHajmlari, aosrQamrovi, qolganHajmBilan } from './akt-hajm';

describe('aktHajmHolati', () => {
  it('yetarli / kam / ortiq / noma’lum', () => {
    expect(aktHajmHolati(10, [6, 4])).toEqual({ holat: 'yetarli', akt: 10, farq: 0 });
    expect(aktHajmHolati(12.5, [10])).toEqual({ holat: 'kam', akt: 10, farq: 2.5 });
    expect(aktHajmHolati(7, [10])).toEqual({ holat: 'ortiq', akt: 10, farq: -3 });
    expect(aktHajmHolati(0, [10])).toEqual({ holat: 'ortiq', akt: 10, farq: -10 });
  });
  it('NULL hech qachon 0 yoki «joyida» emas', () => {
    expect(aktHajmHolati(10, [null])).toEqual({ holat: 'nomalum', akt: null, farq: null });
    expect(aktHajmHolati(10, [4, null])).toEqual({ holat: 'nomalum', akt: 4, farq: null });
  });
  it('ma’lum hajm faktni yopsa yoki oshirsa, hajmsiz akt xulosani o‘zgartirmaydi', () => {
    expect(aktHajmHolati(10, [10, null]).holat).toBe('yetarli');
    expect(aktHajmHolati(8, [10, null])).toEqual({ holat: 'ortiq', akt: 10, farq: -2 });
  });
  it('kichik hajm («1000 м3» birligi): 0,0005 farq yashirilmaydi; chegara hajmga nisbatan', () => {
    expect(aktHajmHolati(0.0012, [0.0007])).toEqual({ holat: 'kam', akt: 0.0007, farq: 0.0005 });
    expect(aktHajmHolati(0.0007, [0.0012])).toEqual({ holat: 'ortiq', akt: 0.0012, farq: -0.0005 });
    expect([hajmShovqini(0), hajmShovqini(12), hajmShovqini(-5_000_000)]).toEqual([1e-6, 1e-6, 0.005]);
  });
  it('akt matni hajmni yaxlitlamaydi va o‘zidan qayta aynan o‘qiladi', () => {
    const ish = { qator_id: 1, nom: 'Kotlovan', birlik: '1000 м3', kat: null, fakt_hajm: 0.0014 } as never;
    const m = qoralamaTanlangandan([ish]).ish_tavsifi;
    expect(m).toContain('0,0014 1000 м3'); expect(aktdagiHajmlar(m, [ish]).get(1)).toBe(0.0014);
    expect([hajmMatni(0.0014), hajmMatni(1234.5), hajmMatni(0.1 + 0.2), hajmMatni(null)]).toEqual(['0,0014', '1234,5', '0,3', '']);
  });
  it('eski 3 xonali matn: 0,001 — 0,0014 emas; 12,346 — 12,3456 ning yaxlitlangani', () => {
    const h = (matn: string, fakt: number) => aktdagiHajmlar(`Ish — ${matn} м3`, [{ qator_id: 1, nom: 'Ish', birlik: 'м3', fakt_hajm: fakt }]).get(1);
    expect(h('0,001', 0.0014)).toBe(0.001); expect(h('12,346', 12.3456)).toBe(12.3456); expect(h('12,35', 12.3456)).toBe(12.35);
  });
  it('0,1 + 0,2 shovqini farq emas', () => expect(aktHajmHolati(0.3, [0.1, 0.2]).holat).toBe('yetarli'));
});

const H = (x: Record<number, Record<number, number | null>>) => new Map(Object.entries(x).map(([a, q]) => [Number(a), new Map(Object.entries(q).map(([k, v]) => [Number(k), v]))]));
const kirish = (hajm: ReturnType<typeof H>, aktlar = [...hajm.keys()].map((id) => ({ id, holat: 'tasdiqlangan', tur: 'aosr' as string, qoralama: false }))) =>
  ({ hajm, aktlar, bog: new Map([...hajm].map(([a, q]) => [a, [...q.keys()]])) });

describe('aktHajmlari', () => {
  it('fakt aktdan keyin o‘sgan: qolgan hajm va akt belgisi; qoralama mumkin', () => {
    const r = aktHajmlari({ ...kirish(H({ 1: { 11: 10 }, 2: { 11: 5 } })), qamrov: [{ qator_id: 11, fakt_hajm: 22 }] });
    expect(r.qator.get(11)).toEqual({ holat: 'kam', akt: 15, farq: 7, fakt: 22, hajmsiz: [], aktlar: [1, 2], qoralamaMumkin: true });
    expect([r.akt.get(1)!.kam, r.akt.get(2)!.kam]).toEqual([[11], [11]]);
  });
  it('to‘liq qaytarilgan fakt: qamrovda yo‘q, lekin joriy smetada bor — ortiq; eski smeta qatori belgilanmaydi', () => {
    const k = kirish(H({ 1: { 11: 10, 12: 4 } }));
    const r = aktHajmlari({ ...k, qamrov: [], faolIshlar: new Set([11]) });
    expect(r.qator.get(11)).toMatchObject({ holat: 'ortiq', fakt: 0, akt: 10, farq: -10, qoralamaMumkin: false });
    expect(r.qator.has(12)).toBe(false);
    expect(r.akt.get(1)!.ortiq).toEqual([11]);
  });
  it('hajmsiz bog‘: noma’lum, qoralama mumkin emas; belgi faqat hajmsiz aktda', () => {
    const r = aktHajmlari({ ...kirish(H({ 1: { 11: null }, 2: { 11: 3 } })), qamrov: [{ qator_id: 11, fakt_hajm: 9 }] });
    expect(r.qator.get(11)).toMatchObject({ holat: 'nomalum', hajmsiz: [1], qoralamaMumkin: false });
    expect([r.akt.get(1)?.nomalum, r.akt.get(2)]).toEqual([[11], undefined]);
  });
  it('bekor, oraliq qabul va sinov akti yig‘indiga kirmaydi; avto-qoralama ham, lekin uning hajmsiz bog‘i yangi qoralamani to‘xtatadi', () => {
    const h = H({ 1: { 11: 4 }, 2: { 11: 6 }, 3: { 11: 6 }, 4: { 11: 6 }, 5: { 11: null } });
    const aktlar = [{ id: 1, holat: 'yangi', tur: 'aosr', qoralama: false }, { id: 2, holat: 'bekor', tur: 'aosr', qoralama: false }, { id: 3, holat: 'tasdiqlangan', tur: 'oraliq_qabul', qoralama: false },
      { id: 4, holat: 'tasdiqlangan', tur: 'sinov', qoralama: false }, { id: 5, holat: 'yangi', tur: 'aosr', qoralama: true }];
    expect(aktHajmlari({ ...kirish(h, aktlar), qamrov: [{ qator_id: 11, fakt_hajm: 10 }] }).qator.get(11)).toMatchObject({ holat: 'kam', akt: 4, farq: 6, qoralamaMumkin: false });
  });
  it('hajmi yozilgan avto-qoralama: yig‘indiga kirmaydi, lekin hajmi alohida aytiladi', () => {
    const aktlar = [{ id: 1, holat: 'yangi', tur: 'aosr', qoralama: false }, { id: 2, holat: 'yangi', tur: 'aosr', qoralama: true }];
    expect(aktHajmlari({ ...kirish(H({ 1: { 11: 8 }, 2: { 11: 1 } }), aktlar), qamrov: [{ qator_id: 11, fakt_hajm: 9 }] }).qator.get(11)).toMatchObject({ holat: 'kam', akt: 8, farq: 1, qoralamalar: [2], qoralamaHajm: 1 });
  });
  it('operator tasdig‘i: son sifatida hisobda, faqat aynan shu aktlar hajmsiz turganda', () => {
    const k = { ...kirish(H({ 1: { 11: null }, 2: { 11: null }, 3: { 11: 1 } })), qamrov: [{ qator_id: 11, fakt_hajm: 10 }] };
    const natija = (eski: Array<{ hajm: number; aktlar: number[] }>) => aktHajmlari({ ...k, eski: new Map([[11, eski]]) }).qator.get(11);
    expect(aktHajmlari(k).qator.get(11)).toMatchObject({ holat: 'nomalum', farq: null, hajmsiz: [1, 2] });
    // 6 (tasdiq) + 1 = 7; 10 - 7 = 3
    expect(natija([{ hajm: 6, aktlar: [2, 1] }])).toMatchObject({ holat: 'kam', akt: 7, farq: 3, hajmsiz: [], tasdiq: 6, qoralamaMumkin: true });
    expect(natija([{ hajm: 9, aktlar: [1, 2] }, { hajm: 6, aktlar: [1, 2] }])).toMatchObject({ holat: 'yetarli', akt: 10, tasdiq: 9 }); // yangisi ustun
    for (const aktlar of [[1], [1, 2, 3], [1, 9]]) expect(natija([{ hajm: 6, aktlar }]), String(aktlar)).toMatchObject({ holat: 'nomalum', farq: null, hajmsiz: [1, 2] });
  });
  it('hajmlar o‘qilmagan yoki minus qator — xulosa yo‘q', () => {
    const k = kirish(H({ 1: { 11: 5 } }));
    expect(aktHajmlari({ ...k, hajm: null, qamrov: [{ qator_id: 11, fakt_hajm: 9 }] }).qator.size).toBe(0);
    expect(aktHajmlari({ ...k, qamrov: [{ qator_id: 11, fakt_hajm: -2 }] }).qator.size).toBe(0);
  });
  it('qoralama matniga faktning aktsiz qolgan qismi tushadi', () => {
    const q = [{ qator_id: 11, fakt_hajm: 22 }, { qator_id: 12, fakt_hajm: 3 }];
    const x = aktHajmlari({ ...kirish(H({ 1: { 11: 15 } })), qamrov: q });
    expect(qolganHajmBilan(q, x).map((c) => c.fakt_hajm)).toEqual([7, 3]);
  });
});

describe('aktdagiHajmlar', () => {
  const ish = (qator_id: number, nom: string, birlik: string, fakt_hajm: number) => ({ qator_id, nom, birlik, fakt_hajm });
  it('ish satridan hajm: vergul, guruhlash, nuqta', () => {
    const r = aktdagiHajmlar('Beton quyish — 12,5 м3\nQazish — 1\u00a0234,25 м3\nBeton poydevor — 2.4 m3', [ish(1, 'Beton quyish', 'м3', 20), ish(2, 'Qazish', 'м3', 1500), ish(3, 'Beton poydevor', 'm3', 9)]);
    expect([...r]).toEqual([[1, 12.5], [2, 1234.25], [3, 2.4]]);
  });
  it('birlik boshqa, satr yo‘q yoki hajmsiz — null', () => {
    const r = aktdagiHajmlar('Beton — 5 м2\nArmatura', [ish(1, 'Beton', 'м3', 5), ish(2, 'Armatura', 'т', 1), ish(3, 'Yo‘q', 'м3', 1)]);
    expect([...r.values()]).toEqual([null, null, null]);
  });
  it('3 xonaga yaxlitlangan matn — faktning aniq qiymati; bir xil nomli ishlar o‘z satridan', () => {
    const r = aktdagiHajmlar('Beton — 1,235 м3\nBeton — 7 м3', [ish(1, 'Beton', 'м3', 1.2346), ish(2, 'Beton', 'м3', 7)]);
    expect([...r.values()]).toEqual([1.2346, 7]);
  });
});

it('aosrQamrovi: faqat oraliq qabul aktiga bog‘langan yashirin ish — AOSR siz; bog‘i o‘qilmagani o‘zgarmaydi', () => {
  const c = (qator_id: number) => ({ qator_id, akt_bor: true, akt_holat: 'tasdiqlangan' });
  const r = aosrQamrovi([c(1), c(2), c(3)], [{ id: 7, holat: 'tasdiqlangan', tur: 'oraliq_qabul' }, { id: 8, holat: 'yangi', tur: 'aosr' }], new Map([[7, [1, 2]], [8, [2]]]));
  expect(r.map((x) => x.akt_bor)).toEqual([false, true, true]);
});
