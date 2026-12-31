import { describe, expect, it } from 'vitest';
import { chiqarilgan, royxatFarqi, solishtiriladigan, sukutJuftlik } from './revizya-solishtirish';
import type { RevizyaKorinishi, ToplamKorinishi } from '../../api/t2-loyihachi';

const rev = (id: number, revizya: number, holat: string, vaqt: string | null = null) => ({ id, revizya, holat, ruxsat_vaqti: vaqt, fayl: null, document_id: id }) as RevizyaKorinishi;
const top = (id: number, varaq: string, revizyalar: RevizyaKorinishi[], x: Partial<ToplamKorinishi> = {}) =>
  ({ id, varaq, marka: 'КЖ', bosqich: 'RD', obyekt_id: 1, egasi: true, egasi_nom: 'S', nom: null, revizyalar, ...x }) as ToplamKorinishi;

describe('revizyalarni tanlash', () => {
  const t = top(1, '1', [rev(3, 2, 'qoralama'), rev(1, 0, 'ruxsat'), rev(2, 1, 'bekor')]);
  it('bekor qilingani chiqmaydi, tartib raqam bo‘yicha', () => expect(solishtiriladigan(t).map((r) => r.id)).toEqual([1, 3]));
  it('sukut: oxirgi ikkitasi; bitta bo‘lsa — yo‘q', () => {
    expect(sukutJuftlik(t)).toEqual({ eski: 1, yangi: 3 });
    expect(sukutJuftlik(top(1, '1', [rev(1, 0, 'ruxsat')]))).toBeNull();
    const u = top(1, '1', [rev(1, 0, 'ruxsat'), rev(2, 1, 'ruxsat'), rev(3, 2, 'ruxsat')]);
    expect(sukutJuftlik(u, 2)).toEqual({ eski: 1, yangi: 2 });
    expect(sukutJuftlik(u, 1)).toEqual({ eski: 1, yangi: 2 });
  });
});

describe('varaqlar ro‘yxati farqi (ikki sana orasida)', () => {
  const D = (n: number) => `2026-0${n}-01T00:00:00Z`;
  const asosiy = top(1, '1', [rev(1, 0, 'ruxsat', D(1)), rev(2, 1, 'ruxsat', D(3))]);
  const hammasi = [asosiy,
    top(2, '10', [rev(21, 0, 'ruxsat', D(2))]),                              // orada qo'shilgan
    top(3, '2', [rev(31, 0, 'ruxsat', D(1)), rev(32, 1, 'ruxsat', D(2))]),   // orada o'zgargan
    top(4, '3', [rev(41, 0, 'ruxsat', D(1))]),                               // o'zgarmagan
    top(5, '4', [rev(51, 0, 'bekor', D(1))]),                                // chiqarilgan, keyin bekor
    top(6, '5', [rev(61, 0, 'ruxsat', D(4))]),                               // ikkalasidan keyin — kirmaydi
    top(7, '6', [rev(71, 0, 'qoralama')]),                                   // qoralama — kirmaydi
    top(8, '1', [rev(81, 0, 'ruxsat', D(1))], { marka: 'АР' })];             // boshqa komplekt
  it('yangi / o‘zgargan / o‘zgarishsiz / bekor', () => {
    const q = royxatFarqi(hammasi, asosiy, asosiy.revizyalar[0], asosiy.revizyalar[1]);
    expect(q.map((x) => `${x.varaq}:${x.tur}:${x.eskiRev}>${x.yangiRev}`)).toEqual(['1:ozgargan:0>1', '2:ozgargan:0>1', '3:ozgarishsiz:0>0', '4:bekor:null>null', '10:yangi:null>0']);
  });
  it('yangi tomoni qoralama bo‘lsa — komplektning qoralamalari ham hisobda', () => {
    const t = top(1, '1', [rev(1, 0, 'ruxsat', D(1)), rev(2, 1, 'qoralama')]);
    const q = royxatFarqi([t, hammasi[6]], t, t.revizyalar[0], t.revizyalar[1]);
    expect(q.map((x) => `${x.varaq}:${x.tur}`)).toEqual(['1:ozgargan', '6:yangi']);
  });
});

describe('buyurtmachi tasdiqlamagan revizya «chiqarilgan» emas', () => {
  const zanjirli = (id: number, n: number, sana: string, holat: string) => ({ ...rev(id, n, 'ruxsat', sana), zanjir: { holat, pudratchilar: [] } }) as unknown as RevizyaKorinishi;
  it('qaytarilgan revizya komplekt farqida hisobga olinmaydi, sanasi ham chiqarilgan sana emas', () => {
    const A = top(1, '1', [zanjirli(1, 0, '2026-01-01', 'qabul'), zanjirli(2, 1, '2026-03-01', 'qabul')]);
    const qaytgan = zanjirli(4, 1, '2026-02-01', 'qaytarilgan');
    const B = top(2, '2', [zanjirli(3, 0, '2026-01-01', 'qabul'), qaytgan]);
    const [a, b] = A.revizyalar;
    expect(royxatFarqi([A, B], A, a, b).find((x) => x.toplamId === 2)).toMatchObject({ tur: 'ozgarishsiz', eskiRev: 0, yangiRev: 0 });
    expect(chiqarilgan(qaytgan, true)).toBeNull(); expect(chiqarilgan(a, true)).toBe('2026-01-01');
    expect(chiqarilgan(rev(9, 0, 'ruxsat', '2026-01-01'), true)).toBe('2026-01-01');
  });
});
