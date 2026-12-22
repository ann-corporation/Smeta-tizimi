import { describe, expect, it } from 'vitest';
import { nomJiddiyFarq, reestrXaritasi, zanjirlarQur, type ReestrYozuv, type ZanjirManba } from './zanjir';

/* Sintetik 3 qadamli zanjir (qo'lda hisoblangan):
 *   A (asl):       100 m × 10 = 1 000,00; tasdiqlangan F-2: 30 m = 300,00
 *   B (zamena 1):  100 m × 12 = 1 200,00; F-2: 50 m = 600,00   (B − A: smeta +200, F-2 +300)
 *   C (zamena 2):  100 m × 15 = 1 500,00; F-2: 20 m = 300,00   (C − B: smeta +300, F-2 −300)
 *   chain: smeta C − A = +500; F-2 yig'indisi 300 + 600 + 300 = 1 200
 *   almashtirilgan: A ← B: min(progress 50, qoldiq 100 − 30 = 70) = 50; B ← C: min(20, 100 − 50 = 50) = 20; C: 0 */
const qatorlar: ZanjirManba[] = [
  { id: 1, kod: 'T1', nom: 'Труба стальная Ф114', birlik: 'м', hajm: 100, narx: 10 },
  { id: 2, kod: 'T2', nom: 'Труба стальная Ф127', birlik: 'м', hajm: 100, narx: 12, change_type: 'REPLACEMENT', replaces_line_id: 1 },
  { id: 3, kod: 'T3', nom: 'Труба стальная Ф127 (по проекту)', birlik: 'м', hajm: 100, narx: 15, change_type: 'REPLACEMENT', replaces_line_id: 2 },
  { id: 9, kod: 'X', nom: 'Boshqa', birlik: 'м', hajm: 5, narx: 1 },
];
const f2 = new Map([[1, { f2_hajm: 30, f2_summa: 300 }], [2, { f2_hajm: 50, f2_summa: 600 }], [3, { f2_hajm: 20, f2_summa: 300 }]]);
const asos = (qator_id: number, holat: ReestrYozuv['holat']): ReestrYozuv => ({ qator_id, asos_tur: 'hujjat', asos_matn: 'Sintetik asos', holat });

describe('zamena zanjiri (WP-14)', () => {
  it('3 qadamli zanjir: smeta va F-2 farqi qadam-baqadam (qo‘lda hisoblangan)', () => {
    const z = zanjirlarQur(qatorlar, f2, new Map([[2, asos(2, 'tasdiqlangan')]]));
    expect(z).toHaveLength(1);
    const q = z[0].qadamlar;
    expect(q.map((x) => x.id)).toEqual([1, 2, 3]);
    expect(q.map((x) => x.smeta)).toEqual([1000, 1200, 1500]);
    expect(q.map((x) => x.smetaFarq)).toEqual([null, 200, 300]);
    expect(q.map((x) => x.f2Summa)).toEqual([300, 600, 300]);
    expect(q.map((x) => x.f2Farq)).toEqual([null, 300, -300]);
    expect(z[0].smetaFarqJami).toBe(500);
    expect(z[0].f2Jami).toBe(1200);
    expect(q.map((x) => x.almashtirilgan)).toEqual([50, 20, 0]);
  });

  it('nom jiddiy farq qilsa ogohlantiradi; asos va holat har zamenada bor yoki «asossiz»', () => {
    const z = zanjirlarQur(qatorlar, f2, new Map([[2, asos(2, 'tasdiqlangan')]]))[0];
    expect(z.qadamlar.map((x) => x.nomOgoh)).toEqual([false, true, true]);
    expect(z.ogohlar).toBe(2);
    expect(z.qadamlar.map((x) => x.holat)).toEqual(['tasdiqlangan', 'tasdiqlangan', 'asossiz']);
    expect(z.asossiz).toBe(1);
    expect(z.qadamlar[1].asos?.asos_matn).toBe('Sintetik asos');
  });

  it('reestr yo‘q (null) — hamma zamena «asossiz», ekran yiqilmaydi', () => {
    const z = zanjirlarQur(qatorlar, f2, null)[0];
    expect(z.asossiz).toBe(2);
  });

  it('narx noma’lum — summa va farq null (0 emas)', () => {
    const q2 = qatorlar.map((x) => (x.id === 2 ? { ...x, narx: null } : x));
    const z = zanjirlarQur(q2, new Map([[1, { f2_hajm: 30, f2_summa: 300 }]]), null)[0];
    expect(z.qadamlar[1].smeta).toBeNull();
    expect(z.qadamlar[1].smetaFarq).toBeNull();
    expect(z.qadamlar[2].smetaFarq).toBeNull();
    expect(z.smetaFarqJami).toBe(500); // oxirgi (1500) − asl (1000): ikkalasi ma'lum
    expect(z.f2Nomalum).toBe(1); // B: F-2 yozuvi ham, narxi ham yo'q
  });

  it('zamenasiz qatorlar va aylanma havola zanjir hosil qilmaydi / osilib qolmaydi', () => {
    expect(zanjirlarQur([qatorlar[3]], null, null)).toEqual([]);
    const aylana: ZanjirManba[] = [
      { id: 1, nom: 'a', hajm: 1, narx: 1, change_type: 'REPLACEMENT', replaces_line_id: 2 },
      { id: 2, nom: 'b', hajm: 1, narx: 1, change_type: 'REPLACEMENT', replaces_line_id: 1 },
    ];
    expect(zanjirlarQur(aylana, null, null)).toEqual([]);
  });

  it('nom farqi: qavs izohi hisobga olinmaydi, o‘lcham raqami farqi — ogoh', () => {
    expect(nomJiddiyFarq('Труба Ф114 (ГОСТ 10704)', 'Труба Ф114')).toBe(false);
    expect(nomJiddiyFarq('Труба Ф114', 'Труба Ф127')).toBe(true);
    expect(nomJiddiyFarq('Кабель медный', 'Окраска фасада')).toBe(true);
    expect(nomJiddiyFarq('', 'Труба')).toBe(false);
  });

  it('server javobi {ok:true} (qatorlarsiz) — xato emas; massiv bo‘lmasa — oddiy xato', () => {
    expect(reestrXaritasi({ ok: true }).size).toBe(0);
    expect(() => reestrXaritasi({ ok: true, qatorlar: { find: 1 } })).toThrow();
    expect(() => reestrXaritasi({ ok: false })).toThrow();
    expect(reestrXaritasi({ ok: true, qatorlar: [asos(2, 'qoralama')] }).get(2)?.holat).toBe('qoralama');
  });
});
