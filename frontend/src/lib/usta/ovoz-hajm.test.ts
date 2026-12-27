import { describe, expect, it } from 'vitest';
import { hajmIshBirligida, ovozdanHajm, type OvozIsh } from './ovoz-hajm';

const ishlar: OvozIsh[] = [
  { id: 1, nom: 'Штукатурка внутренних стен', birlik: '100 м2' },
  { id: 2, nom: 'Устройство бетонной подготовки', birlik: 'м3' },
  { id: 3, nom: 'Окраска стен водоэмульсионная', birlik: 'м2' },
  { id: 4, nom: 'Окраска потолков', birlik: 'м2' },
];

describe('ovozdan ish + hajm', () => {
  it('«yigirma kvadrat suvoq» → suvoq ishi, 100 m² birligida 0,2', () => {
    const t = ovozdanHajm('yigirma kvadrat suvoq', ishlar);
    expect(t.ish?.id).toBe(1);
    expect([t.son, t.birlik]).toEqual([20, 'm²']);
    expect(hajmIshBirligida(t, t.ish!.birlik)).toEqual({ hajm: 0.2, holat: 'tayyor' });
  });
  it('raqam, kasr va ruscha so‘z', () => {
    expect(ovozdanHajm('12,5 kub beton quydik', ishlar)).toMatchObject({ son: 12.5, birlik: 'm³', ish: { id: 2 } });
    expect(ovozdanHajm('bir yarim kub beton', ishlar).son).toBe(1.5);
    expect(ovozdanHajm('двадцать пять квадратов штукатурка', ishlar)).toMatchObject({ son: 25, birlik: 'm²', ish: { id: 1 } });
    expect(ovozdanHajm('ikki yuz ellik kvadrat metr suvoq', ishlar).son).toBe(250);
  });
  it('bir nechta ish mos kelsa taxmin qilinmaydi — nomzodlar beriladi', () => {
    const t = ovozdanHajm('o‘n kvadrat bo‘yoq', ishlar);
    expect(t.ish).toBeNull();
    expect(t.nomzodlar.map((x) => x.id)).toEqual([3, 4]);
    expect(t.son).toBe(10);
  });
  it('birlik mos emas yoki son noaniq bo‘lsa hajm bo‘sh', () => {
    expect(hajmIshBirligida({ son: 5, birlik: 'm³' }, '100 м2')).toEqual({ hajm: null, holat: 'birlik_mos_emas' });
    expect(hajmIshBirligida(ovozdanHajm('suvoq qildik', ishlar), 'м2').holat).toBe('son_yoq');
    expect(ovozdanHajm('suvoq 3 4', ishlar).son).toBeNull();
    expect(hajmIshBirligida({ son: 500, birlik: 'kg' }, 'т')).toEqual({ hajm: 0.5, holat: 'tayyor' });
    expect(hajmIshBirligida({ son: 7, birlik: null }, 'м2')).toEqual({ hajm: 7, holat: 'birlik_aytilmadi' });
  });
  it('marka ichidagi raqam hajm emas', () => {
    expect(ovozdanHajm('B25 beton 20 kub', ishlar)).toMatchObject({ son: 20, birlik: 'm³' });
  });
});
