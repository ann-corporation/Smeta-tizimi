/** «Nega?»: faqat tayyor hisobdan; sabab yo'q bo'lsa tugma yo'q; raqam o'zgarmaydi. */
import { describe, expect, it } from 'vitest';
import type { ZararNatija } from '../pul-va-zarar/zarar';
import type { GrafikNatija } from '../grafik/reja';
import { negaGrafik, negaKechikish, negaObyekt, negaQotgan, negaZarar } from './nega';

const zarar = (o: object[]) => ({ bosh: 'x', ikkinchi: null, zararJami: 0, zararSoni: 0, nomalumSoni: 0, obyektlar: o }) as unknown as ZararNatija;
describe('nega', () => {
  it('zarar: eng og‘ir obyektning tayyor sabablari va amali, summa o‘zgarmaydi', () => {
    const m = negaZarar(zarar([{ id: 5, nom: 'Sinov', holat: 'zarar', xulosa: 'Material oshgan.', amal: null, sabablar: [1, 2, 3, 4].map((i) => ({ id: `s${i}`, nom: `Sabab ${i}`, summa: i * 10, amal: 'Ochish', yol: `/admin/x${i}` })) }]));
    expect(m).toMatchObject({ gaplar: ['Sinov. Material oshgan.'], amal: { nom: 'Ochish', yol: '/admin/x1' } });
    expect(m!.qatorlar.map((x) => x.qiymat)).toEqual([10, 20, 30]);
  });
  it('aytadigan sabab bo‘lmasa — null', () => {
    expect(negaZarar(zarar([]))).toBeNull();
    expect(negaQotgan({ bosh: 'x', ikkinchi: null, ogoh: null, buyurtmachida: 0, ozimizda: 0, joylar: [], birinchi: null })).toBeNull();
    expect(negaKechikish({ bosh: 'x', ikkinchi: null, izohlar: [], kimlar: [], birinchi: null, normalar: [] })).toBeNull();
    expect(negaObyekt({ ishSoni: 0, boshlandi: 0, tugadi: 0, nomalum: 0, f2: [], bolimlar: [] }, 5)).toBeNull();
  });
  it('grafik: faqat kechikayotgan razdellar, eng ko‘p kun birinchi', () => {
    const q = (id: number, holat: string, kun: number) => ({ id, nom: `R${id}`, holat, kechikishKun: kun, oz: {} });
    const m = negaGrafik({ qatorlar: [q(1, 'kechikmoqda', 2), q(2, 'vaqtida', 0), q(3, 'kechikmoqda', 9)] } as unknown as GrafikNatija, 5);
    expect(m!.royxat.map((x) => x.nom)).toEqual(['R3', 'R1']); expect(m!.amal!.yol).toBe('/admin/fakt?obyekt=5');
  });
  it('obyekt: fakt bor, akt yo‘q — keyingi ish F-2', () => {
    const b = [{ id: 1, nom: 'Poydevor', ish: 4, tugadi: 4 }, { id: 2, nom: 'Devor', ish: 9, tugadi: 1 }];
    const m = negaObyekt({ ishSoni: 13, boshlandi: 6, tugadi: 5, nomalum: 0, f2: [], bolimlar: b }, 5);
    expect(m!.royxat).toHaveLength(1); expect(m!.gaplar[0]).toContain('Devor'); expect(m!.amal!.yol).toBe('/admin/f2-tayyorlash?obyekt=5');
    expect(negaObyekt({ ishSoni: 13, boshlandi: 0, tugadi: 0, nomalum: 0, f2: [], bolimlar: b }, 5)!.amal!.yol).toBe('/admin/fakt?obyekt=5');
  });
});
