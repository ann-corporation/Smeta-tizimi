import { describe, expect, it } from 'vitest';
import { hujjatBirliklariniTekshir, kirimSifatOgohlari } from './sifat';
import type { PrixodQator } from './turlar';

describe('kirim ma’lumotlarini tekshirish', () => {
  it('gazoblok hajmi, gazoblok va granit birligi uchun ogohlantiradi', () => {
    expect(kirimSifatOgohlari({ nom: 'ГАЗОБЛОК', birlik: 'м³', miqdor: 32_400 })).toEqual(['GAZOBLOK_HAJM']);
    expect(kirimSifatOgohlari({ nom: 'Gazo blok', birlik: 'm²', miqdor: 16 })).toEqual(['GAZOBLOK_BIRLIK']);
    expect(kirimSifatOgohlari({ nom: 'Gazoblok', birlik: 'тонна', miqdor: 2 })).toEqual(['GAZOBLOK_BIRLIK']);
    expect(kirimSifatOgohlari({ nom: 'Гранитная плита', birlik: 'дона', miqdor: 10 })).toEqual(['GRANIT_BIRLIK']);
    expect(kirimSifatOgohlari({ nom: 'Gazoblok', birlik: 'm3', miqdor: 16 })).toEqual([]);
  });

  it('bitta hujjatdagi turli birliklarni belgilaydi, yozuvlarga tegmaydi', () => {
    const q = (nom: string, birlik: string, hujjat: string): PrixodQator => ({
      nom, birlik, hujjat, yetkazuvchi: 'Sinov', miqdor: 10, ogohlar: [],
      manbaQator: 2, manbaRaqam: null, sana: null, miqdorMatni: '10', tur: '', narx: null,
      summa: null, qqs: null, kalit: null, holat: 'yangi', xatolar: [],
    });
    const qatorlar = [q('Gazoblok D500', 'm³', '7'), q('Газоблок Д500', 'm²', '7'), q('Gazoblok D500', 'm²', '8')];
    hujjatBirliklariniTekshir(qatorlar);
    expect(qatorlar.map((r) => r.ogohlar)).toEqual([['HUJJAT_BIRLIK_FARQI'], ['HUJJAT_BIRLIK_FARQI'], []]);
    expect(qatorlar.map((r) => [r.birlik, r.miqdor])).toEqual([['m³', 10], ['m²', 10], ['m²', 10]]);
  });
});
