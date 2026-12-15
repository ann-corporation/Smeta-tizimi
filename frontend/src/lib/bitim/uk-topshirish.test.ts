import { describe, expect, it } from 'vitest';
import {
  bandGuruhlari, chekListTayyor, nuqsonOtishlari, qolganKun, sinfiga, tarafga, topshirishAmallari, KAFOLAT_TUR_NOMI, TARAF_NOMI, type Band,
} from './uk-topshirish';

const band = (id: number, guruh: Band['guruh'], holat: Band['holat']): Band => ({ id, guruh, nom: 'x' + id, qiymat: null, izoh: null, holat });

describe('UK ga topshirish: toza qoidalar', () => {
  it('vakil buyurtmachi tomonida (nazoratchi) ishlaydi', () => {
    expect(tarafga('vakil')).toBe('nazoratchi');
    expect(tarafga('ijrochi')).toBe('ijrochi');
  });
  it('chek-list guruhlanadi, boʻsh guruh tushmaydi; faqat «kutilmoqda» ochiq hisoblanadi', () => {
    const b = [band(1, 'hujjat', 'topshirildi'), band(2, 'kalit', 'kutilmoqda'), band(3, 'kalit', 'yoq')];
    expect(bandGuruhlari(b).map((g) => [g.guruh, g.bandlar.length])).toEqual([['kalit', 2], ['hujjat', 1]]);
    expect(chekListTayyor(b)).toEqual({ jami: 3, ochiq: 1 });
  });
  it('dalolatnoma amallari: topshiruvchi yuboradi, UK qabul/rad qiladi, qabuldan keyin band tahriri yopiq', () => {
    expect(topshirishAmallari({ holat: 'qoralama' }, 'buyurtmachi')).toMatchObject({ yuborish: true, qabul: false, bandQosh: true });
    expect(topshirishAmallari({ holat: 'rad' }, 'buyurtmachi').yuborish).toBe(true);
    expect(topshirishAmallari({ holat: 'yuborildi' }, 'ijrochi')).toMatchObject({ qabul: true, rad: true, yuborish: false });
    expect(topshirishAmallari({ holat: 'yuborildi' }, 'buyurtmachi').qabul).toBe(false);
    expect(topshirishAmallari({ holat: 'qabul' }, 'ijrochi')).toMatchObject({ bandTahrir: false, qabul: false });
    expect(topshirishAmallari({ holat: 'yuborildi' }, 'nazoratchi').qabul).toBe(false);
  });
  it('nuqson oʻtishlari: mas’ul bartaraf etadi, bildirgan tasdiqlaydi yoki qaytaradi, begona hech narsa qilmaydi', () => {
    const n = { holat: 'ochiq' as const, masul_tomon: 'buyurtmachi' as const, bildirgan_tomon: 'ijrochi' as const };
    expect(nuqsonOtishlari(n, 'buyurtmachi', true)).toEqual(['jarayonda', 'bartaraf']);
    expect(nuqsonOtishlari(n, 'ijrochi', true)).toEqual(['bekor']);
    expect(nuqsonOtishlari({ ...n, holat: 'bartaraf' }, 'ijrochi', true)).toEqual(['tasdiqlandi', 'ochiq']);
    expect(nuqsonOtishlari({ ...n, holat: 'bartaraf' }, 'buyurtmachi', true)).toEqual([]);
    expect(nuqsonOtishlari({ ...n, holat: 'tasdiqlandi' }, 'ijrochi', true)).toEqual([]);
    expect(nuqsonOtishlari({ ...n, holat: 'jarayonda' }, 'nazoratchi', true)).toEqual([]);
  });
  it('vakil yoʻq boʻlsa topshiruvchi buyurtmachi nomidan harakat qiladi', () => {
    const n = { holat: 'bartaraf' as const, masul_tomon: 'ijrochi' as const, bildirgan_tomon: 'nazoratchi' as const };
    expect(nuqsonOtishlari(n, 'buyurtmachi', true)).toEqual(['tasdiqlandi', 'ochiq']);
    expect(nuqsonOtishlari(n, 'buyurtmachi', false)).toEqual([]);
  });
  it('qolgan kun: kechikkan manfiy', () => {
    const bugun = new Date('2027-03-10T10:00:00Z');
    expect(qolganKun('2027-03-13', bugun)).toBe(3);
    expect(qolganKun('2027-03-10', bugun)).toBe(0);
    expect(qolganKun('2027-03-08', bugun)).toBe(-2);
  });
  it('kafolat va sugʻurta turlari sinflanadi; yorliqlar bor', () => {
    expect(sinfiga('avans')).toBe('kafolat');
    expect(sinfiga('cmr')).toBe('sugurta');
    expect(sinfiga('javobgarlik')).toBe('sugurta');
    expect(Object.keys(KAFOLAT_TUR_NOMI)).toHaveLength(6);
    expect(TARAF_NOMI.ijrochi).toBe('UK');
  });
});
