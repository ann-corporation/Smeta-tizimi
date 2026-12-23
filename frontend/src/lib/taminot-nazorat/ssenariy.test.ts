import { describe, expect, it } from 'vitest';
import { nazoratHisobla } from './etalon';
import { narxHarakatiQur } from './narx-harakati';
import { narxsizGuruhlar } from './narx-kiritish';
import { SSENARIY_KIRIMLAR, SSENARIY_PAKET } from './ssenariy';

/* 4 yillik obyekt simulyatsiyasi. Hamma kutilgan son qo'lda hisoblangan (izohda). */
describe('4 yillik obyekt: xulosa', () => {
  const r = nazoratHisobla(SSENARIY_KIRIMLAR, { 'cement m 400|tn': [{ obyektId: 5, narx: 800_000 }] });
  const top = (nomi: string, b: string) => r.materiallar.find((m) => m.nomi === nomi && m.birligi === b)!;
  it('qimmat sotgan ta\'minotchi ushlanadi, ortiqcha pul to\'g\'ri', () => {
    const s = top('Sement M400', 'tn');
    // Oxirgi kirim 1 500 000, shu oyda Alfa 1 200 000: +25% -> shubhali. Oldingi 12 oyda faqat 2 kirim -> mediana emas, oldingi kirim (+25%).
    // >=15% qimmat oldingi kirimlar: 2024-08 (+15%), 2025-04 (+20%) = 2. Smeta 800 000 dan +87,5%.
    expect(s.xulosa).toEqual({ daraja: 'shubhali', sabablar: [
      { kod: 'OY_BOSHQA', foiz: 25, narx: 1_200_000, nom: 'Alfa Snab' }, { kod: 'OLDINGI_KIRIM', foiz: 25 }, { kod: 'OLDINGI', soni: 2, foiz: 15 }, { kod: 'SMETA', foiz: 87.5 }] });
    // (95 000 + 150 000 + 220 000 + 300 000) x 10 tn = 7 650 000; solishtirilgan 4 oy x 2 = 8 kirim.
    expect(s.ortiqcha).toBe(7_650_000); expect(s.solishtirilgan).toBe(8); expect(s.xavf).toBe(7_650_000);
    // Summa: (800+820+900+950+1045+1000+1150+1100+1320+1200+1500) ming x 10 = 117 850 000
    expect(s.summa).toBe(117_850_000);
    expect(r.materiallar[0]).toBe(s);
  });
  it('bozor bilan birga qimmatlashgan material aybdor qilinmaydi', () => {
    // Mediana 100 000; oxirgi 121 000 = +21%; shu oy Alfa 120 000 (+0,83%); o'sish: Alfa +20%, Beta +21% -> mediana 20,5%.
    const q = top('Qum yuvilgan', 'm3');
    expect(q.xulosa).toEqual({ daraja: 'normal', sabablar: [{ kod: 'BOZOR', foiz: 20.5, soni: 2 }] });
    expect(q.xavf).toBe(20_000); // (121 000 - 120 000) x 20
  });
  it('narxsiz material — «ma\'lumot kam», 0 emas; kg va tn qo\'shilmaydi', () => {
    const a = top('Armatura d12', 'tn');
    expect(a).toMatchObject({ kirimSoni: 3, narxliSoni: 0, oxirgi: null, mediana: null, summa: null, xavf: null, xulosa: { daraja: 'kam', sabablar: [{ kod: 'KAM', soni: 0 }] } });
    expect(top('Sement M400', 'kg').xulosa).toEqual({ daraja: 'kam', sabablar: [{ kod: 'KAM', soni: 1 }] });
  });
  it('ta\'minotchi xulosasi', () => {
    // Beta: sement +10,+15,+20,+25; qum 0, 0, +0,8333 -> 7 ta, o'rtacha 70,8333/7 = 10,119%; qimmat 5 tasi -> muntazam qimmat.
    const b = r.taminotchilar.find((t) => t.nom === 'Beta Qurilish')!;
    expect(b.solishtirilgan).toBe(7); expect(b.qimmatSoni).toBe(5); expect(b.ortachaFarq).toBeCloseTo(10.119, 3);
    expect(b.xulosa).toEqual({ daraja: 'shubhali', kod: 'MUNTAZAM_QIMMAT' });
    expect(b.ortiqcha).toBe(7_670_000);
    const a = r.taminotchilar.find((t) => t.nom === 'Alfa Snab')!;
    expect(a.xulosa.kod).toBe('ARZON'); expect(a.ortiqcha).toBe(0);
    expect(a.yagona.map((y) => y.birligi)).toEqual(['kg']); // faqat Alfa bergan material
    expect(r.ortiqcha).toEqual({ summa: 7_670_000, solishtirilgan: 14, kerak: 5 });
  });
  it('bitta obyekt filtri: boshqa obyekt kirimi solishtirishga kirmaydi', () => {
    // 5-obyektda: 2024-03 va 2025-04 juftlari qoladi -> (95 000 + 220 000) x 10 = 3 150 000.
    const s = nazoratHisobla(SSENARIY_KIRIMLAR, {}, 5).materiallar.find((m) => m.nomi === 'Sement M400' && m.birligi === 'tn')!;
    expect(s.ortiqcha).toBe(3_150_000); expect(s.kirimSoni).toBe(9);
  });
});

describe('4 yillik obyekt: narx harakati (qayta narxlash)', () => {
  const h = narxHarakatiQur(SSENARIY_PAKET, SSENARIY_KIRIMLAR, [{ nomi: 'Sement M400', birligi: 'т', narx: 1_000_000, chorak: '2026-Q1' }]);
  it('chorak bo\'yicha haqiqiy narx; xarid bo\'lmagan chorak — null', () => {
    const s = h.resurslar[0];
    // 2024-Q1: (950 000 + 1 045 000)/2 = 997 500; 2024-Q3: 1 075 000; 2025-Q2: 1 210 000; 2026-Q2: 1 350 000.
    expect(s.choraklar.map((c) => c.haqiqiy)).toEqual([800_000, 820_000, null, 900_000, 997_500, null, 1_075_000, null, null, 1_210_000, null, null, null, 1_350_000]);
    expect(s).toMatchObject({ haqiqiy: 1_350_000, haqiqiyChorak: '2026-Q2', katalog: 1_000_000, katalogChorak: '2026-Q1', farqFoiz: 68.75, narxsizKirimlar: [] });
    expect(s.qoldiqFarq).toBe(55_000_000); // (1 350 000 - 800 000) x 100 tn
  });
  it('jami farq faqat ma\'lum resurslardan; narxsizlar qoldig\'i alohida va qaysi kirimlar narx kutyapti — aytiladi', () => {
    const q = h.resurslar.find((x) => x.nomi === 'Qum yuvilgan')!;
    expect(q.haqiqiy).toBe(120_500); expect(q.qoldiqFarq).toBe(1_220_000); // (120 500 - 90 000) x 40
    const a = h.resurslar.find((x) => x.nomi === 'Armatura d12')!;
    expect(a.haqiqiy).toBeNull(); expect(a.qoldiqFarq).toBeNull(); expect(a.narxsizKirimlar).toHaveLength(3);
    expect(h).toMatchObject({ malum: 2, nomalum: 1, qoldiqFarq: 56_220_000, nomalumQoldiqSmeta: 45_000_000 });
    expect(h.resurslar.some((x) => x.nomi === 'Ishchilar mehnati')).toBe(false); // ish haqi ombor kirimi emas
  });
  it('narxsiz kirimlar guruhi', () => {
    expect(narxsizGuruhlar(SSENARIY_KIRIMLAR).map((g) => [g.oy, g.taminotchi, g.miqdor])).toEqual([['2026-03', 'Beta Qurilish', 1], ['2025-09', 'Alfa Snab', 3], ['2025-05', 'Alfa Snab', 2]]);
  });
});
