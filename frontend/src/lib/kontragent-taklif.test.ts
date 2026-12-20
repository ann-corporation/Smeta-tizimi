import { describe, expect, it } from 'vitest';
import { royxatdanTopish, stirToliqMi, taklifQoyish, type KontragentForma } from './kontragent-taklif';

const bosh: KontragentForma = { nom: '', rahbar: '', manzil: '', mfo: '', hisobRaqam: '', qqsTolovchi: false, mavqe: 'subpudratchi' };
const karta = { inn: '123456789', nom: 'Alfa MChJ', rahbar: 'A. Aliyev', manzil: 'Toshkent', mfo: '00014', hisob_raqam: '2020', qqs_tolovchi: true, mavqe: 'taminotchi' };

describe('kontragent taklifi', () => {
  it('STIR 9 raqam bo\'lsagina', () => { expect(stirToliqMi('12345678')).toBe(false); expect(stirToliqMi('123456789')).toBe(true); });
  it('o\'z ro\'yxatidan topadi', () => {
    expect(royxatdanTopish([karta], '123456789')).toBe(karta);
    expect(royxatdanTopish([karta], '123')).toBeNull();
  });
  it('mavjud kartadan hamma bo\'sh maydonni to\'ldiradi', () => {
    const r = taklifQoyish(bosh, karta, null);
    expect(r.manba).toBe('royxat');
    expect(r.forma).toMatchObject({ nom: 'Alfa MChJ', rahbar: 'A. Aliyev', manzil: 'Toshkent', mfo: '00014', hisobRaqam: '2020' });
  });
  it('qo\'lda terilganni ustiga yozmaydi', () => {
    const r = taklifQoyish({ ...bosh, nom: 'Mening nomim', manzil: 'Samarqand' }, karta, null);
    expect(r.forma.nom).toBe('Mening nomim'); expect(r.forma.manzil).toBe('Samarqand'); expect(r.toldirildi).not.toContain('nom');
  });
  it('platforma taklifi faqat nomni beradi (bank/manzil/hisob yo\'q)', () => {
    const r = taklifQoyish(bosh, null, { nom: 'Ochiq MChJ', hudud: 'Toshkent', stir_holat: 'tasdiqlangan' });
    expect(r.manba).toBe('platforma');
    expect(r.forma).toEqual({ ...bosh, nom: 'Ochiq MChJ' });
  });
  it('hech narsa topilmasa o\'zgarmaydi', () => {
    const r = taklifQoyish(bosh, null, null);
    expect(r.forma).toEqual(bosh); expect(r.manba).toBeNull();
  });
});
