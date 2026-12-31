import { describe, expect, it } from 'vitest';
import namunalar from './muddat-namunalar.json';
import { bandmi, kunFarqi, kunQosh, mashinaOqi, obyektdaToxtagan, parkOqi, parkXulosasi, qismMiqdori, sonKirit, toMuddati, toNavbati, toxtaganKun, type Bandlik, type ParkMashina, type ToHolat, type ToInterval, type ToQoida } from './model';

// Faqat sintetik ma'lumot; kutilgan qiymatlar qo'lda hisoblangan.
const I0: ToInterval = { interval_km: null, interval_soat: null, interval_kun: null, yaqin_km: null, yaqin_soat: null, yaqin_kun: null };
type Namuna = { nom: string; qoida: Partial<ToInterval>; oxirgi: { sana: string; km?: number; motosoat?: number } | null; km?: number | null; motosoat?: number | null; bugun: string; holat: ToHolat; mezonlar: Record<string, unknown>[] };

describe('TO muddati (SQL bilan bitta namunalar fayli)', () => {
  it.each(namunalar.namunalar as unknown as Namuna[])('$nom', (x) => {
    const r = toMuddati({ ...I0, ...x.qoida }, x.oxirgi ? { sana: x.oxirgi.sana, km: x.oxirgi.km ?? null, motosoat: x.oxirgi.motosoat ?? null } : null, { km: x.km ?? null, motosoat: x.motosoat ?? null }, x.bugun);
    expect(r.holat).toBe(x.holat); expect(r.mezonlar).toHaveLength(x.mezonlar.length);
    x.mezonlar.forEach((m, i) => expect(r.mezonlar[i]).toMatchObject(m));
  });
  it('oraliqsiz qoida — noma’lum, «vaqtida» emas', () => expect(toMuddati(I0, null, { km: 1, motosoat: 1 }, '2027-01-01').holat).toBe('nomalum'));
  it('0.1 aniqlik: 1000.1 + 0.2 = 1000.3 (kasr qoldig‘isiz)', () => expect(toMuddati({ ...I0, interval_soat: 0.2 }, { sana: '2027-01-01', km: null, motosoat: 1000.1 }, { km: null, motosoat: 1000.3 }, '2027-01-02').mezonlar[0]).toMatchObject({ keyingi: 1000.3, qoldi: 0, holat: 'yaqin' }));
  it('kun qo‘shish: oy oxiri, kabisa, yil', () => {
    expect([kunQosh('2027-01-31', 1), kunQosh('2027-02-28', 1), kunQosh('2028-02-28', 1), kunQosh('2026-12-31', 1)]).toEqual(['2027-02-01', '2027-03-01', '2028-02-29', '2027-01-01']);
    expect(kunFarqi('2027-02-27', '2027-03-02')).toBe(3);
  });
});

const qoida = (id: number, holat: ToHolat, qoldi: number | null, p: Partial<ToQoida> = {}): ToQoida => ({ ...I0, interval_soat: 100, id, mashina_id: 1, nom: `TO ${id}`, izoh: null, versiya: 1, oxirgi: null, muddat: { holat, mezonlar: [{ tur: 'soat', keyingi: null, qoldi, holat, sabab: null, chegara_yoq: false }] }, ...p });
const mash = (id: number, p: Partial<ParkMashina> = {}): ParkMashina => ({ id, nomi: `M${id}`, davlat_raqami: null, turi: 'kran', tur_kod: null, egalik: 'oz', holat: 'faol', texnika_id: null, versiya: 1, km: null, km_sana: null, km_manba: null, motosoat: null, soat_sana: null, soat_manba: null, qoidalar: [], ochiq: [], ...p });

describe('navbat va xulosa', () => {
  const park = [
    mash(1, { qoidalar: [qoida(1, 'vaqtida', 80), qoida(2, 'otgan', -5)] }),
    mash(2, { qoidalar: [qoida(3, 'otgan', -500, { interval_soat: null, interval_km: 10000, muddat: { holat: 'otgan', mezonlar: [{ tur: 'km', keyingi: 1, qoldi: -500, holat: 'otgan', sabab: null, chegara_yoq: true }] } }), qoida(4, 'nomalum', null), qoida(5, 'yaqin', 3)] }),
    mash(3, { holat: 'nofaol', qoidalar: [qoida(6, 'otgan', -99)] }), mash(4),
    mash(5, { holat: 'remontda', ochiq: [{ id: 1, buzilgan_sana: '2027-01-01', tavsif: 'x', holat: 'xabar', toxtagan_dan: '2027-01-02', obyekt: null, yopiq: false }, { id: 2, buzilgan_sana: '2027-01-01', tavsif: 'y', holat: 'xabar', toxtagan_dan: null, obyekt: null, yopiq: false }] }),
  ];
  it('o‘tgan (nisbatan ko‘p o‘tgani tepada), yaqin, noma’lum, vaqtida; ishlatilmaydigan mashina yo‘q', () => {
    // -5/100 = -5 %, -500/10000 = -5 %: teng -> nomi bo'yicha M1, M2
    expect(toNavbati(park).map((n) => n.qoida.id)).toEqual([2, 3, 5, 4, 1]);
    expect(toNavbati([mash(1, { qoidalar: [qoida(1, 'otgan', -1), qoida(2, 'otgan', -30)] })]).map((n) => n.qoida.id)).toEqual([2, 1]);
  });
  it('xulosa', () => expect(parkXulosasi(park)).toEqual({ otgan: 2, yaqin: 1, nomalum: 1, vaqtida: 1, tamirda: 1, toxtagan: 1, qoidasiz: 2 }));
});

describe('ta’mir', () => {
  it('ishlamagan kunlar ikkala chekkani ham oladi, oy chegarasida ham; to‘xtamagan — null', () => {
    expect(toxtaganKun({ holat: 'tugadi', toxtagan_dan: '2027-02-27', toxtagan_gacha: '2027-03-02' }, '2027-05-01')).toBe(4); // 27, 28, 1, 2
    expect(toxtaganKun({ holat: 'tugadi', toxtagan_dan: '2027-02-27', toxtagan_gacha: '2027-02-27' }, '2027-05-01')).toBe(1);
    expect(toxtaganKun({ holat: 'tamirda', toxtagan_dan: '2028-02-28', toxtagan_gacha: null }, '2028-03-01')).toBe(3); // 28, 29, 1
    expect(toxtaganKun({ holat: 'xabar', toxtagan_dan: null, toxtagan_gacha: null }, '2028-03-01')).toBeNull();
    expect(toxtaganKun({ holat: 'bekor', toxtagan_dan: '2028-02-28', toxtagan_gacha: null }, '2028-03-01')).toBeNull();
  });
  it('obyekt jurnali: shu obyektniki yoki jurnalda bor mashina, faqat shu kuni to‘xtagani', () => {
    const b = (tamir_id: number, mashina_id: number, obyekt_id: number | null, dan: string, gacha: string | null): Bandlik => ({ tamir_id, mashina_id, nomi: 'M', davlat_raqami: null, obyekt_id, dan, gacha, ochiq: gacha == null });
    const l = [b(1, 1, 8, '2027-01-05', null), b(2, 2, null, '2027-01-05', null), b(3, 3, 9, '2027-01-05', null), b(4, 1, 8, '2027-01-01', '2027-01-09'), b(5, 1, 8, '2027-01-11', null)];
    expect(obyektdaToxtagan(l, 8, new Set([2]), '2027-01-10').map((x) => x.tamir_id)).toEqual([1, 2]);
    expect([bandmi(l[3], '2027-01-09'), bandmi(l[3], '2027-01-10')]).toEqual([true, false]);
  });
  it('qism miqdori ombor yozuvidan: qaytgani ayiriladi; bekor yoki o‘chirilgan — noma’lum, 0 emas', () => {
    expect([qismMiqdori({ miqdor: 20, qaytgan: 5, yoq: false, bekor: false }), qismMiqdori({ miqdor: 2, qaytgan: 0, yoq: false, bekor: true }), qismMiqdori({ miqdor: null, qaytgan: null, yoq: true, bekor: false })]).toEqual([15, null, null]);
  });
});

describe('kiritish va chegara', () => {
  it('sonKirit: bo‘sh — null, buzuq — undefined', () => expect(['', ' 1 250,5 ', '0', '-1', 'abc', '1.55', '1e5'].map(sonKirit)).toEqual([null, 1250.5, 0, undefined, undefined, undefined, undefined]));
  it('buzuq mashina yoki qoida — butun ro‘yxat rad (qisman ro‘yxat ko‘rsatilmaydi)', () => {
    expect(parkOqi([mash(1)])).toHaveLength(1); expect(parkOqi('x')).toBeNull(); expect(parkOqi([mash(1), { id: 2 }])).toBeNull();
    expect(mashinaOqi({ ...mash(1), qoidalar: [{ id: 1, nom: 'TO', muddat: { holat: 'boshqa', mezonlar: [] } }] })).toBeNull();
    expect(mashinaOqi({ ...mash(1), motosoat: '1000.5', km: null })).toMatchObject({ motosoat: 1000.5, km: null });
  });
});
