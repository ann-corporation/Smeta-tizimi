import { describe, expect, it } from 'vitest';
import type { BuxDashboard, Tolov } from '../../api/t2-buxgalteriya';
import type { T2Faktura } from '../../api/supabase';
import { tolovYuki } from '../tolov-forma';
import { sverkaHisobla, tolovTiyin } from '../nakopitelniy-svod';
import { tolanganJami, tolovIshorali } from './tolov-ishora';
import { loyihaBoyicha, oxirgiOylar, tolovKorinishi } from './tolov-korinish';
import { aidanShakl, bosFaktura, fakturaKorinishi, fakturaTekshir, fakturaYuki, sanaOqi } from './faktura-korinish';

const tolov = (o: Partial<Tolov>): Tolov => ({ id: 1, kompaniya_id: 7, shartnoma_id: 5, obyekt_id: null, sana: '2026-12-10', summa: 100, tur: 'tolov', izoh: null, holat: 'faol', versiya: 1, yaratildi: '', yangilandi: '', kim: null, ...o });
const som = (v: number) => `${v} so'm`;
const faktura = (o: Partial<T2Faktura>): T2Faktura => ({ id: 1, kompaniya_id: 7, raqam: 'A-1', sana: '2026-12-01', kontragent: 'Sement MChJ', inn: '123456789', summa: 500, holat: 'yangi', items: [{ nomi: 'Sement', birligi: 't', miqdori: 1 }], ...o });

describe('To‘lovlar: bitta xulosa', () => {
  it('oylar yil chegarasidan to‘g‘ri o‘tadi', () => expect(oxirgiOylar('2027-02', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']));
  it('shu oy kelgan pul; qaytarim qaysi ishorada yozilgan bo‘lsa ham alohida aytiladi', () => {
    const k = tolovKorinishi([tolov({}), tolov({ id: 2, summa: 50, tur: 'avans' }), tolov({ id: 3, summa: -30, tur: 'qaytarim' }), tolov({ id: 4, summa: 30, tur: 'qaytarim' })], '2026-12-24', som);
    expect(k.bosh).toContain("150 so'm");
    expect(k.qaytgan).toHaveLength(2);
    expect(k.izoh).toContain("60 so'm (2 ta");
    expect(k.oylar.oylar.at(-1)).toEqual({ oy: '2026-12', qiymat: 150 });
  });
  it('shu oy kelmagan bo‘lsa oxirgi sana; umuman yo‘q bo‘lsa shunday deyiladi', () => {
    expect(tolovKorinishi([tolov({ sana: '2026-10-05' })], '2026-12-24', som).bosh).toContain('05.10.2026');
    expect(tolovKorinishi([], '2026-12-24', som).bosh).toBe('Hali birorta to‘lov kiritilmagan');
  });
  it('shartnomalar loyihada; to‘lov yozuvi yo‘q shartnomada to‘langan 0 emas, noma’lum', () => {
    const d = (id: number, debitor: number): BuxDashboard => ({ shartnoma_id: id, raqam: `S-${id}`, nom: null, taraf: null, holat: 'faol', dog_summa: 1000, bajarilgan: 600, tolangan: 0, debitor, avans: 0, bajarilgan_pct: null, tolangan_pct: null });
    const xs = loyihaBoyicha([d(1, 10), d(2, 500), d(3, 600)], new Map([[1, 11], [2, 11], [3, null]]), new Map([[11, 'Maktab']]), new Set([1, 2]));
    expect(xs.map((l) => l.nom)).toEqual(['Maktab', null]);
    expect(xs[0].shartnomalar.map((s) => s.id)).toEqual([2, 1]);
    expect(xs[1].shartnomalar[0]).toMatchObject({ tolangan: null, debitor: null, bajarilgan: 600 });
  });
});

describe('Fakturalar', () => {
  it('xulosa: omborga kirmaganlar soni; noma’lum summa 0 deb yashirilmaydi', () => {
    const k = fakturaKorinishi([faktura({}), faktura({ id: 2, summa: 0 }), faktura({ id: 3, holat: 'tasdiqlangan', summa: 700 }), faktura({ id: 4, holat: 'bekor_qilingan', summa: 900 }), faktura({ id: 5, summa: 40, items: [] })]);
    expect(k.bosh).toContain('2');
    expect(k.rasm.nomalumBor).toBe(true);
    expect(k.rasm.qismlar.map((q) => q.qiymat)).toEqual([500, 700, 40]); // tovarsiz (xizmat) fakturasi «omborga kirmagan» deb sanalmaydi
    expect(k.tovarsiz.map((f) => f.id)).toEqual([5]);
    expect(k.bekor).toBe(1);
  });
  it('sana: hujjatdagi yozuv ISO bo‘ladi, tushunarsizi bugungi sanaga aylantirilmaydi', () => {
    expect(sanaOqi('5.12.2026')).toBe('2026-12-05'); expect(sanaOqi('2026-12-05T10:00')).toBe('2026-12-05'); expect(sanaOqi('dekabr')).toBe('');
  });
  it('AI bitta summani o‘qiy olmasa jami bo‘sh qoladi, raqam o‘ylab topilmaydi', () => {
    const s = aidanShakl([{ nomi: 'Sement', birligi: 't', miqdori: 2, jamiNdsBilan: 100 }, { nomi: 'Qum', birligi: 'm3', miqdori: 3, jamiNdsBilan: null }], 'Sement MChJ');
    expect(s.summa).toBe(''); expect(s.raqam).toBe('');
    expect(fakturaTekshir(s, []).map((x) => x.joy)).toEqual(['inn', 'raqam', 'sana', 'summa']);
  });
  it('takroriy raqam+STIR to‘xtatiladi, bekor qilingani to‘xtatmaydi', () => {
    const s = { ...bosFaktura('2026-12-24'), kontragent: 'Sement MChJ', inn: '123456789', raqam: ' a-1 ', summa: '500' };
    expect(fakturaTekshir(s, [faktura({})]).map((x) => x.joy)).toEqual(['takror']);
    expect(fakturaTekshir(s, [faktura({ holat: 'bekor_qilingan' })])).toEqual([]);
    expect(fakturaYuki(s, 7, 'op')).toMatchObject({ raqam: 'a-1', summa: 500, holat: 'yangi', operation_id: 'op', items: [] });
  });
});

describe('qaytarilgan pul to‘langan summadan bir marta ayiriladi (forma manfiy, 1C sverka musbat yozadi)', () => {
  const yuk = (tur: Tolov['tur'], summa: string) => tolovYuki({ shartnomaId: 5, tur, summa, sana: '2026-12-10', izoh: '' })!;
  it('100 − 30 = 70, qaysi ishorada saqlangan bo‘lsa ham', () => {
    expect(tolovTiyin(yuk('tolov', '100')) + tolovTiyin(yuk('qaytarim', '30'))).toBe(7000);
    for (const q of [-30, 30]) expect(tolanganJami([{ tur: 'tolov', summa: 100 }, { tur: 'qaytarim', summa: q }])).toBe(70);
  });
  it('faqat qaytarim: minus 30, qo‘shilib ketmaydi', () => {
    for (const q of [-30, 30]) expect(tolanganJami([{ tur: 'qaytarim', summa: q }])).toBe(-30);
  });
  it('bir nechta qaytarim, ishoralari aralash: har biri bir marta', () => {
    expect(tolanganJami([{ tur: 'avans', summa: 100 }, { tur: 'qaytarim', summa: -30 }, { tur: 'qaytarim', summa: 20 }, { tur: 'tolov', summa: 10.1 }])).toBe(60.1);
  });
  it('qaytarim to‘langandan ko‘p: manfiy qoladi, 0 ga kesilmaydi', () => {
    expect(tolanganJami([{ tur: 'tolov', summa: 100 }, { tur: 'qaytarim', summa: -130 }])).toBe(-30);
  });
  it('noma’lum summa 0 emas: jami ham noma’lum; yozuv yo‘q bo‘lsa ham', () => {
    expect(tolovIshorali({ tur: 'qaytarim', summa: null })).toBeNull();
    expect(tolanganJami([{ tur: 'tolov', summa: 100 }, { tur: 'qaytarim', summa: null }])).toBeNull();
    expect(tolanganJami([])).toBeNull();
    expect(Object.is(tolovIshorali({ tur: 'qaytarim', summa: 0 }), 0)).toBe(true);
  });
  it('oddiy to‘lovning o‘z ishorasi o‘zgarmaydi (eski manfiy tuzatish yozuvi)', () => expect(tolovIshorali({ tur: 'tolov', summa: -5 })).toBe(-5));
});
