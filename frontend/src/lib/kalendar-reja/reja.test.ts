import { describe, expect, it } from 'vitest';
import type { GrafikMalumot, RazdelXom, SozlamaQator } from '../grafik/reja';
import { bazaYarat, brigadaKiritilgan, ishlarniTuz, rejaBoshi, rejaHisobla, standartBoglanishlar, type KRNatija, type RejaKirish } from './reja';
import { KALENDAR_SUKUT } from './kalendar';

const rz = (p: Partial<RazdelXom> & { id: number; nom: string }): RazdelXom => ({
  ota_id: null, daraja: 0, tartib: p.id, kod: null, chel_soat: 0, summa: null, narxsiz: 0, fakt_summa: null, fakt_birinchi: null, fakt_oxirgi: null, ...p,
});
const soz = (p: Partial<SozlamaQator> & { razdel_id: number }): SozlamaQator => ({ brigada: null, smena_soat: null, boshlanish_sana: null, kun: null, versiya: 1, ...p });

/**
 * Qo'lda hisoblangan misol (6 kunlik hafta, boshi 2026-12-01 seshanba, brigada 10 × 8 soat = 80 chel-soat/kun):
 *   11 Qazish 160 ch-s → 2 kun [0,2) 01–02.12 (fakt 100%, oxirgi fakt 03.12) · 12 Qum yostiq 80 → 1 [2,3) 03.12 (fakt yo'q)
 *   2 Poydevor 400 → 5 [3,8) 04–09.12 (fakt 25%) · 4 Tom: mehnat yo'q, kun = 3 (qo'lda) [8,11) 10–12.12. T = 11 → 12.12.
 * Bugun 08.12: 7 ish kuni o'tgan (01–05, 07, 08).
 */
function malumot(): GrafikMalumot {
  return {
    bugun: '2026-12-08', tomon: false, obyekt: { id: 7, nom: 'Obyekt' },
    razdellar: [
      rz({ id: 1, nom: 'Yer ishlari', tartib: 1 }),
      rz({ id: 11, ota_id: 1, nom: 'Qazish', tartib: 2, chel_soat: 160, summa: 1000, fakt_summa: 1000, fakt_birinchi: '2026-12-01', fakt_oxirgi: '2026-12-03' }),
      rz({ id: 12, ota_id: 1, nom: 'Qum yostiq', tartib: 3, chel_soat: 80, summa: 500 }),
      rz({ id: 2, nom: 'Poydevor', tartib: 4, chel_soat: 400, summa: 4000, fakt_summa: 1000, fakt_birinchi: '2026-12-07', fakt_oxirgi: '2026-12-08' }),
      rz({ id: 3, nom: 'Bo‘sh', tartib: 5 }),
      rz({ id: 4, nom: 'Tom', tartib: 6, summa: 2000 }),
    ],
    paketSmeta: null, paketFakt: null, shartnomaSana: '2026-11-20', f2Oylik: [], tolovOylik: [],
    sozlama: [soz({ razdel_id: 0, brigada: 10, smena_soat: 8, boshlanish_sana: '2026-12-01' }), soz({ razdel_id: 4, kun: 3 })],
  };
}
function kirish(m = malumot(), o: Partial<RejaKirish> = {}): RejaKirish {
  const ishlar = ishlarniTuz(m);
  return { ishlar, boglanishlar: standartBoglanishlar(ishlar), kalendar: KALENDAR_SUKUT, boshSana: rejaBoshi(m).sana, bugun: m.bugun, ...o };
}
const okN = (n: KRNatija) => { if (n.holat !== 'ok') throw new Error(n.holat); return n; };
const q = (n: ReturnType<typeof okN>, id: string) => n.qatorlar.find((x) => x.ish.id === id)!;

describe('smetadan ishlar', () => {
  it('barg razdellar ish bo\'ladi, bo\'sh razdel tashlanadi, ota yo\'li saqlanadi', () => {
    const ishlar = ishlarniTuz(malumot());
    expect(ishlar.map((i) => i.id)).toEqual(['11', '12', '2', '4']);
    expect(ishlar[0].yol).toEqual(['Yer ishlari']);
  });
  it('davomiylik: mehnat ÷ (brigada × smena) yuqoriga yaxlitlanadi; qo\'lda kun ustun; mehnatsiz va kunsiz — null', () => {
    const ishlar = ishlarniTuz(malumot());
    expect(ishlar.map((i) => [i.d, i.dManba])).toEqual([[2, 'hisob'], [1, 'hisob'], [5, 'hisob'], [3, 'qolda']]);
    const m = malumot(); m.razdellar[3].chel_soat = 401;
    expect(ishlarniTuz(m)[2].d).toBe(6);
  });
  it('brigada/smena kiritilmagan — davomiylik hisoblanmaydi (sukut 10×8 o\'ylab topilmaydi)', () => {
    const m = malumot(); m.sozlama = [soz({ razdel_id: 4, kun: 3 })];
    expect(brigadaKiritilgan(m)).toBe(false);
    expect(ishlarniTuz(m).map((i) => i.d)).toEqual([null, null, null, 3]);
    const n = okN(rejaHisobla(kirish(m)));
    expect([n.tugash, n.nomalumSoni, n.kritikSoni, n.prognozTugash]).toEqual([null, 4, null, null]);
  });
  it('boshlanish: qo\'lda > shartnoma > noma\'lum', () => {
    const m = malumot();
    expect(rejaBoshi(m)).toEqual({ sana: '2026-12-01', manba: 'qolda' });
    m.sozlama[0].boshlanish_sana = null;
    expect(rejaBoshi(m)).toEqual({ sana: '2026-11-20', manba: 'shartnoma' });
    m.shartnomaSana = null;
    expect(rejaBoshi(m).sana).toBeNull();
    expect(rejaHisobla(kirish(m)).holat).toBe('bosh_yoq');
  });
});

describe('kalendar reja: qo\'lda hisoblangan misol', () => {
  const n = okN(rejaHisobla(kirish()));
  it('reja sanalari va tugash', () => {
    expect(n.qatorlar.map((x) => [x.ish.id, x.bosh, x.tugash])).toEqual([
      ['11', '2026-12-01', '2026-12-02'], ['12', '2026-12-03', '2026-12-03'], ['2', '2026-12-04', '2026-12-09'], ['4', '2026-12-10', '2026-12-12'],
    ]);
    expect([n.boshSana, n.tugash, n.davomiylik, n.bugunIndeks, n.kritikSoni]).toEqual(['2026-12-01', '2026-12-12', 11, 7, 4]);
  });
  it('bajarilish: fakt summa ÷ smeta summa; fakt yozuvi yo\'q — 0 (tizim yozuvi), reja foizi bugungacha', () => {
    expect(n.qatorlar.map((x) => [x.faktFoiz, x.faktManba])).toEqual([[1, 'summa'], [0, 'yozuv_yoq'], [0.25, 'summa'], [0, 'yozuv_yoq']]);
    expect(q(n, '2').rejaFoiz).toBeCloseTo(0.8);
    expect(q(n, '2').aktFoiz).toBeNull();
  });
  it('holat, prognoz va «nega kechikmoqda»', () => {
    expect(n.qatorlar.map((x) => [x.ish.id, x.holat, x.prognozTugash, x.surilish])).toEqual([
      ['11', 'bajarildi', '2026-12-03', 1],
      ['12', 'kechikmoqda', '2026-12-09', 5],
      ['2', 'kechikmoqda', '2026-12-12', 3],
      ['4', 'kechikmoqda', '2026-12-16', 3],
    ]);
    expect(q(n, '12').sabablar).toEqual([{ tur: 'boshlanmagan', kun: 5 }, { tur: 'loyiha', kun: 5 }]);
    expect(q(n, '2').sabablar).toEqual([{ tur: 'fakt_ortda', reja: 0.8, fakt: 0.25 }, { tur: 'loyiha', kun: 3 }]);
    expect(q(n, '4').sabablar).toEqual([{ tur: 'oldingi', id: '2', nom: 'Poydevor' }, { tur: 'loyiha', kun: 3 }]);
    expect([n.prognozTugash, n.prognozSurilish, n.kechikmoqda, n.taxminiySoni]).toEqual(['2026-12-16', 3, 3, 0]);
  });
  it('server hajm ulushi va imzolangan akt ulushi bor bo\'lsa — ular ishlatiladi', () => {
    const x = okN(rejaHisobla(kirish(malumot(), { ulush: { fakt: new Map([[2, 0.6]]), akt: new Map([[2, 0.5]]) } })));
    expect([q(x, '2').faktFoiz, q(x, '2').faktManba, q(x, '2').aktFoiz, q(x, '2').surilish]).toEqual([0.6, 'hajm', 0.5, 1]);
  });
  it('fakt bor, lekin narxi noma\'lum — foiz null (0 emas), prognoz reja bo\'yicha va «taxminiy»', () => {
    const m = malumot(); m.razdellar[3].fakt_summa = null;
    const x = okN(rejaHisobla(kirish(m)));
    expect([q(x, '2').faktFoiz, q(x, '2').holat, q(x, '2').taxminiy]).toEqual([null, 'malumot_yoq', true]);
    expect(x.taxminiySoni).toBe(1);
  });
});

describe('bog\'liqliklar, tsikl, baza', () => {
  it('parallel ishlar: zaxira paydo bo\'ladi, kritik faqat eng uzun zanjir', () => {
    const k = kirish(); k.boglanishlar = [{ oldingi: 11, keyingi: 2, tur: 'FS', lag: 0 }, { oldingi: 11, keyingi: 12, tur: 'FS', lag: 0 }, { oldingi: 2, keyingi: 4, tur: 'FS', lag: 0 }];
    const n = okN(rejaHisobla(k));
    expect(n.davomiylik).toBe(10);
    expect(q(n, '12').zaxira).toBe(7);
    expect(q(n, '12').kritik).toBe(false);
    expect(n.kritikZanjir).toEqual(['11', '2', '4']);
    expect(q(n, '12').kechTugash).toBe('2026-12-11');
  });
  it('tsikl — aniq xabar, eski (o\'chgan ishga) bog\'liqlik sanaladi va e\'tiborsiz', () => {
    const k = kirish(); k.boglanishlar = [{ oldingi: 11, keyingi: 12, tur: 'FS', lag: 0 }, { oldingi: 12, keyingi: 11, tur: 'FS', lag: 0 }];
    const r = rejaHisobla(k);
    expect(r.holat).toBe('tsikl');
    const k2 = kirish(); k2.boglanishlar = [...k2.boglanishlar, { oldingi: 999, keyingi: 2, tur: 'FS', lag: 0 }];
    expect(okN(rejaHisobla(k2)).eskirganBog).toBe(1);
  });
  it('baza muzlatiladi; reja o\'zgarsa farq ish kunida ko\'rinadi', () => {
    const n = okN(rejaHisobla(kirish()));
    const baza = bazaYarat(n, '2026-12-01');
    expect(baza.tugash).toBe('2026-12-12');
    const m = malumot(); m.sozlama.push(soz({ razdel_id: 2, kun: 7 }));
    const x = okN(rejaHisobla(kirish(m, { baza })));
    expect([q(x, '2').bazaTugash, q(x, '2').tugash, q(x, '2').bazaFarq]).toEqual(['2026-12-09', '2026-12-11', 2]);
    expect([x.bazaTugash, x.tugash, x.bazaFarq]).toEqual(['2026-12-12', '2026-12-15', 2]);
  });
  it('5 kunlik hafta va bayram tugashni suradi', () => {
    const x = okN(rejaHisobla(kirish(malumot(), { kalendar: { hafta: 5, bayramlar: ['2026-12-08'] } })));
    // 01–04 (4), 07, 09, 10, 11, 14, 15, 16 → 11-ish kuni 16.12
    expect(x.tugash).toBe('2026-12-16');
  });
  it('ishning o\'z boshlanish sanasi («shu kundan oldin emas»)', () => {
    const m = malumot(); m.sozlama = [m.sozlama[0], soz({ razdel_id: 4, kun: 3, boshlanish_sana: '2026-12-14' })];
    expect(q(okN(rejaHisobla(kirish(m))), '4').bosh).toBe('2026-12-14');
  });
});
