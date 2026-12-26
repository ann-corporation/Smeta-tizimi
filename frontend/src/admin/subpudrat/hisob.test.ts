/** Qo'lda hisoblangan misol: razdel → ish (2 resurs) + alohida material. */
import { describe, expect, it } from 'vitest';
import { bandHajm, bandUlush, daraxtQur, hajmXatosi, ishlar, qolganHajm, smetaSummasi, type Qd } from './daraxt';
import { bpTomoni, marjaHisobi, razdellarga, spKoeflari, spTomoni, versiyaDirekt } from './hisob';
import { versiyaFarqi } from './farq';
import { bajarilganUlush } from './Doska';
import { aktTopish } from './F2Yuborish';
import type { Qator, Versiya } from './api';

const q = (id: number, ota: number | null, tur: string, x: Partial<Qd> = {}): Qd => ({ id, ota_id: ota, tur, kod: null, nom: `q${id}`, birlik: 'м3', hajm: null, narx: null, summa: null, norma: null, kat: null, transport_usul: null, tartib: id, ...x });
const d = daraxtQur([
  q(1, null, 'rz', { nom: 'Fundament' }),
  q(2, 1, 'bl', { hajm: 10 }),
  q(3, 2, 'rs', { hajm: 20, narx: 100, summa: 2000, kat: 'ЧЕЛ' }),
  q(4, 2, 'rs', { hajm: 5, narx: 1000, summa: 5000, kat: 'МАТ' }),
  q(5, 1, 'mat', { hajm: 4, narx: 50, summa: 200, kat: 'МАТ' }),
]);
const ish = d.id.get(2) as Qd;

describe('daraxt', () => {
  it('faqat ish qatorlari ajratiladi, resurs alohida emas', () => {
    expect(ishlar(d, 1).map((x) => x.id)).toEqual([2, 5]);
  });
  it('qolgan hajm va ortiqcha ajratish', () => {
    const band = bandHajm([{ qator_id: 2, hajm: 3 }, { qator_id: 2, hajm: 1 }, { qator_id: 5, hajm: null }]);
    expect(qolganHajm(ish, band)).toBe(6);
    expect(bandUlush(ish, band)).toBeCloseTo(0.4);
    expect(hajmXatosi(ish, band, '6')).toBeNull();
    expect(hajmXatosi(ish, band, '6,5')).toBe('ortiq');
    expect(hajmXatosi(ish, band, '0')).toBe('notogri');
    expect(hajmXatosi(ish, band, 'abc')).toBe('notogri');
  });
  it('narxsiz resurs bo‘lsa smeta summasi noma’lum, 0 emas', () => {
    const e = daraxtQur([q(1, null, 'bl', { hajm: 1 }), q(2, 1, 'rs', { hajm: 2 })]);
    expect(smetaSummasi(e, e.id.get(1) as Qd)).toBeNull();
  });
});

describe('uch usul (hajmning yarmi = 5)', () => {
  const t = { q: ish, hajm: 5, narx: null };
  it('smeta tomoni mutanosib: (2000+5000)/2', () => expect(bpTomoni(d, t).summa).toBe(3500));
  it('koef 0,8: narx avval yaxlitlanadi', () => expect(spTomoni(d, t, 'koef', { k: 0.8 }).summa).toBe(2800));
  it('foiz: smeta to‘g‘ri narxi', () => expect(spTomoni(d, t, 'foiz', { foizlar: {} }).summa).toBe(3500));
  it('birlik: hajm × narx; narxsiz bo‘lsa null', () => {
    expect(spTomoni(d, { ...t, narx: 600 }, 'birlik', {}).summa).toBe(3000);
    expect(spTomoni(d, t, 'birlik', {}).summa).toBeNull();
  });
  it('SP kaskadida faqat foiz usuli foizlari va shartnoma QQS i', () => {
    const k = spKoeflari('koef', { foizlar: { ПРОЧИЕ_ПОДРЯДЧИК: 10 } }, 12) as Record<string, number>;
    expect(k['ПРОЧИЕ_ПОДРЯДЧИК']).toBe(0);
    expect(k['НДС']).toBe(12);
    expect((spKoeflari('foiz', { foizlar: { ПРОЧИЕ_ПОДРЯДЧИК: 10 } }, 0) as Record<string, number>)['ПРОЧИЕ_ПОДРЯДЧИК']).toBe(10);
  });
  it('marja; noma’lum tomon bo‘lsa null', () => {
    const m = marjaHisobi({ direkt: 3500, ustamali: 4000, qqsBilan: null }, { direkt: 2800, ustamali: 3000, qqsBilan: null });
    expect([m.marja, m.marjaDirekt, m.foiz]).toEqual([1000, 700, 25]);
    expect(marjaHisobi({ direkt: null, ustamali: null, qqsBilan: null }, m.sp).marja).toBeNull();
  });
  it('razdel guruhlari tartibni saqlaydi', () => {
    expect(razdellarga([{ bolim: 'a' }, { bolim: 'b' }, { bolim: 'a' }]).map((g) => [g.bolim, g.qismlar.length])).toEqual([['a', 2], ['b', 1]]);
  });
});

const qr = (id: number, narx: number, hajm = 1): Qator => ({ qator_id: id, hajm, bolim: null, tur: 'bl', kod: null, nom: `q${id}`, birlik: null, kat: null, transport_usul: null, narx, birlik_narx: narx, ish_narx: narx, summa: narx * hajm, bolalar: [] });
const v = (qatorlar: Qator[], k?: number): Versiya => ({ raqam: 1, kim_tomon: 'bp', holat: '', param: k == null ? {} : { k }, qatorlar, izoh: null, vaqt: null });

describe('farq, ulush, akt bog‘lash', () => {
  it('o‘zgargan, qo‘shilgan va olib tashlangan qatorlar', () => {
    const f = versiyaFarqi(v([qr(1, 100), qr(2, 200), qr(3, 1)], 0.8), v([qr(1, 100), qr(2, 250), qr(4, 5)], 0.9));
    expect(f.qatorlar.map((x) => [x.qator.qator_id, x.tur])).toEqual([[2, 'ozgardi'], [4, 'yangi'], [3, 'olindi']]);
    expect([f.ozgarmagan, f.kEdi]).toEqual([1, 0.8]);
    expect(versiyaDirekt([qr(1, 100), { ...qr(2, 1), summa: null }])).toBeNull();
  });
  it('bajarilgan ulush pul bo‘yicha; narx noma’lum bo‘lsa null', () => {
    expect(bajarilganUlush([{ hajm: 10, qabul_hajm: 5, narx: 100 }, { hajm: 1, qabul_hajm: 0, narx: 1000 }])).toBe(0.25);
    expect(bajarilganUlush([{ hajm: 10, qabul_hajm: 5, narx: null as unknown as number }])).toBeNull();
  });
  it('F-2 sub-akt bilan aloqa, oy va raqam bo‘yicha bog‘lanadi', () => {
    const a = { aloqa_id: 7, oy: '2026-12-01', raqam: '3', holat: 'yuborilgan' } as Parameters<typeof aktTopish>[1][number];
    expect(aktTopish({ oy: '2026-12-15', raqam: '3' }, [a], 7)).toBe(a);
    expect(aktTopish({ oy: '2026-12-15', raqam: '4' }, [a], 7)).toBeNull();
    expect(aktTopish({ oy: '2026-12-15', raqam: '3' }, [a], 8)).toBeNull();
  });
});
