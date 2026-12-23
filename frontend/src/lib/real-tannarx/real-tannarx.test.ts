import { describe, expect, it } from 'vitest';
import { davrlarga, engQimmatlagan, qoldiqYigma, razdellarga, yigma, oylari } from './davr';
import { narxAsosi, narxTarixi, prognozHisobla, qoldiqSabablari, yetkazuvchilar, yopilganTahlil } from './narx';
import { BUGUN, kuz, obyektA, obyektB, obyektNamuna, tannarxNamuna, tarixNamuna } from './namuna.fixture';
import { narxTarixiTekshir, tannarxObyektTekshir, tannarxTekshir } from './tekshir';

// Kutilgan raqamlar docs/REAL_TANNARX.md §1 jadvalidan qo'lda hisoblangan.
describe('1-savol: aslida qancha turdi', () => {
  it('yil bo‘yicha: 2000, 5900, 1065 va bitta narxsiz kirim', () => {
    expect(davrlarga([obyektA()], 'yil').map((d) => [d.davr, d.jami, d.narxsiz, d.farq])).toEqual([['2024', 2000, 0, 0], ['2025', 5900, 0, 700], ['2026', 1065, 1, 275]]);
  });
  it('choraklar yil yig‘indisiga teng; xarajat o‘z choragida', () => {
    const c = davrlarga([obyektA()], 'chorak');
    expect(c.map((d) => d.davr)).toEqual(['2024-Q2', '2025-Q1', '2025-Q2', '2025-Q3', '2026-Q1', '2026-Q3']);
    expect(c.find((d) => d.davr === '2025-Q2')).toMatchObject({ jami: 500, material: null, boshqa: 500 });
    expect(c.find((d) => d.davr === '2026-Q3')).toMatchObject({ jami: null, narxsiz: 1 });   // noma'lum 0 emas
  });
  it('jami 8965; smetadan farq 975 (12,2%)', () => {
    const y = yigma(oylari([obyektA()])); expect([y.jami, y.farq, y.narxsiz, y.smetasiz]).toEqual([8965, 975, 1, 1]); expect(y.foiz).toBeCloseTo(975 / 7450 * 100, 6);
  });
  it('material buxgalteriyadan olinsa narxsiz kirim jamini «kam» demaydi; sanasiz yozuv oxirida', () => {
    expect(yigma(oylari([obyektB()])).narxsiz).toBe(0);
    const b = obyektB(); b.oylar.unshift({ ...b.oylar[0], oy: null }); expect(davrlarga([b], 'yil').map((d) => d.davr)).toEqual(['2026', null]);
  });
  it('razdel: bitta razdeldagi material o‘shaniki, ko‘p razdeldagisi bo‘linmaydi', () => {
    const o = obyektNamuna(); expect(razdellarga(o.materiallar).map((g) => [g.tur, g.nom, g.summa, g.farq])).toEqual([['razdel', 'Poydevor', 4825, 575], ['razdel', 'Karkas', 3600, 400], ['smetasiz', null, 40, null]]);
    o.materiallar[1].razdellar = ['Poydevor', 'Karkas']; expect(razdellarga(o.materiallar).find((g) => g.tur === 'kop')?.summa).toBe(4825);
    expect(engQimmatlagan(obyektNamuna().materiallar).map((x) => [x.nomi, x.farq])).toEqual([['Beton', 575], ['Armatura', 400]]);
  });
});

describe('2-savol: qolgan ish', () => {
  it('hisoblanmagan obyekt alohida sanaladi', () => expect(qoldiqYigma(tannarxNamuna().obyektlar)).toMatchObject({ malumBaza: 2000, malumJoriy: 2800, farq: 800, foiz: 40, nomalumBaza: 5600, hisoblangan: 1, hisoblanmagan: 1 }));
  it('farqni keltirgan resurslar', () => expect(qoldiqSabablari(obyektNamuna().qoldiq!.paket).map((r) => [r.nom, r.qoldiq_farq])).toEqual([['Beton', 800]]));
  it('PROGNOZ: 3 oylik nuqta bo‘lmasa yo‘q, bor bo‘lsa o‘rtadagi oy narxida', () => {
    const p = obyektNamuna().qoldiq!.paket, a = tarixNamuna();
    expect(prognozHisobla(p, narxTarixi(narxAsosi(a)), BUGUN, '2027-06')).toBeNull();
    // oyiga +1: 10-oyda 68, 11-oyda 69, 12-oyda 70 -> 03.2027 da 73; 40 x (73 - 70) = 120
    a.kuzatuvlar.push(kuz(60, 'kp', '2026-10-01', 'Beton', 'м3', 68), kuz(61, 'kp', '2026-11-01', 'Beton', 'м3', 69), kuz(62, 'kp', '2026-12-01', 'Beton', 'м3', 70));
    expect(prognozHisobla(p, narxTarixi(narxAsosi(a)), BUGUN, '2027-06')).toEqual({ oy: '2027-03', qoshimcha: 120, farq: 920, joriy: 2920, trendli: 1, trendsiz: 0 });
    for (const t of ['2026-12', '2025-01', 'xato']) expect(prognozHisobla(p, narxTarixi(narxAsosi(a)), BUGUN, t)).toBeNull();
  });
});

describe('4-savol: yopilgan qatorlar', () => {
  const y = yopilganTahlil(obyektNamuna(), narxAsosi(tarixNamuna()));
  it('F-2: 04.2025 da 500 yo‘qotildi, 06.2024 da 50 yutildi, 10.2026 noma’lum', () => {
    expect(y.f2.arzon.map((x) => [x.akt, x.zarar])).toEqual([['2', 500]]); expect(y.f2.qimmat.map((x) => [x.akt, x.zarar])).toEqual([['1', -50]]);
    expect([y.f2.zarar, y.f2.foyda, y.f2.tekshirildi, y.f2.nomalum]).toEqual([500, 50, 2, 1]); expect(y.razdel.get(111)).toBe('Poydevor');
  });
  it('M-29: ombordan chiqarilgani alohida', () => expect([y.m29.zarar, y.m29.nomalum]).toEqual([600, 1]));
});

describe('narx tarixi va 5-savol', () => {
  const r = narxTarixi(narxAsosi(tarixNamuna())), beton = r.find((x) => x.nomi === 'Beton')!;
  it('oyma-oy eng arzon, mediana, oxirgi; hamma manba; QQS holati noma’lumi aralashmaydi', () => {
    expect(beton.oylar).toEqual([{ oy: '2024-05', min: 50, mediana: 50, oxirgi: 50, soni: 1 }, { oy: '2025-03', min: 60, mediana: 60, oxirgi: 60, soni: 1 }, { oy: '2026-02', min: 65, mediana: 67.5, oxirgi: 65, soni: 2 }, { oy: '2026-03', min: 72, mediana: 72, oxirgi: 72, soni: 1 }]);
    expect([beton.smeta, beton.soni, beton.chetda, beton.oxirgi.narx]).toEqual([50, 6, 1, 72]); expect(beton.farqFoiz).toBeCloseTo(44, 6);
  });
  it('birligi boshqa bo‘lsa alohida resurs', () => { const a = tarixNamuna(); a.kuzatuvlar.push(kuz(70, 'kp', '2026-05-01', 'Beton', 'т', 30)); expect(narxTarixi(narxAsosi(a)).filter((x) => x.nomi === 'Beton')).toHaveLength(2); });
  it('yetkazib beruvchi: 70 ga 65 — 7,7% qimmat, lekin bitta solishtirish xulosa uchun kam', () => {
    const n = yetkazuvchilar(narxAsosi(tarixNamuna()), BUGUN), z = n.nazorat.taminotchilar.find((x) => x.nom === 'Zavod A')!;
    expect(n.dan).toBe('2026-01-01'); expect(z.xulosa.kod).toBe('SOLISHTIRIB_BOLMAYDI'); expect(z.ortachaFarq).toBeCloseTo(5 / 65 * 100, 6);
    expect(n.dalil(z.kalit).map((x) => [x.id, x.narx, x.boshqalar, x.ortiqcha])).toEqual([[4, 70, 65, 50]]);
  });
});

it('server javobi: faqat { ok: true } — bo‘sh ro‘yxat emas, xato', () => {
  for (const f of [tannarxTekshir, tannarxObyektTekshir, narxTarixiTekshir]) { expect(f({ ok: true })).toBeNull(); expect(f(null)).toBeNull(); }
  expect(tannarxTekshir({ ok: true, ...tannarxNamuna() })).not.toBeNull(); expect(tannarxObyektTekshir({ ok: true, ...obyektNamuna() })).not.toBeNull(); expect(narxTarixiTekshir({ ok: true, ...tarixNamuna() })).not.toBeNull();
});
