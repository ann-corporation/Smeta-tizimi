import { describe, expect, it } from 'vitest';
import { kitobSverkasi, lokalJami, lrvResJami, pozitsiyaFarqlari, resJami, svodJamilari, svodLokalJamilari } from './kitob-sverka';
import type { Ish, JamiQator, Manzil, Resurs, SvodQatori, SvodVaraq, VaraqAnatomiyasi } from './turlar';

/**
 * Qo'lda hisoblangan SINTETIK fixture (haqiqiy summa/nom/id yo'q). Barcha qiymatlar qo'lda tekshirilgan:
 *   ish1 = 600,00 + 400,00 = 1 000,00 (mos)            ish2 = 4 000,00; resurslar 2 000 + 2 000 + «ПРОЧИЕ» 500 = 4 500 (farq +500)
 *   ish3 = 300,00;  resurslar 100,00 + 200,01 = 300,01 (farq +0,01 — yaxlitlash)
 *   Σ ishlar = 1 000 + 4 000 + 300 = 5 300,00
 */
const m = (varaq: string, qator: number): Manzil => ({ fayl: 'sintetik.xlsx', varaq, qator });
const res = (varaq: string, qator: number, xom: string, birlik: string, hajm: number | null, narx: number | null, summa: number | null, kod: string | null = null): Resurs => ({
  tartib: `r${qator}`, kod, xom, birlik, normaBirlikka: null, hajm, narx, summa, guruh: null, manzil: m(varaq, qator),
});
const ish = (varaq: string, qator: number, xom: string, summa: number | null, resurslar: Resurs[], hajm: number | null = null, narx: number | null = null): Ish => ({
  tartib: String(qator), shifr: `S${qator}`, xom, birlik: 'шт', hajm, narx, summa, sarlavha: null, manzil: m(varaq, qator), resurslar,
});
const jami = (varaq: string, qator: number, xom: string, qiymat: number | null): JamiQator => ({ xom, qiymat, manzil: m(varaq, qator) });
const varaq = (nom: string, rol: VaraqAnatomiyasi['rol'], x: Partial<VaraqAnatomiyasi>): VaraqAnatomiyasi => ({
  fayl: 'sintetik.xlsx', varaq: nom, rol, rolDalil: [], ustunlar: null, titul: [], sarlavhalar: [], ishlar: [], vedomost: [], jamilar: [], review: [], ...x,
});

function lrvVaraq(jamiQiymat: number | null): VaraqAnatomiyasi {
  const V = 'LRV-1';
  return varaq(V, 'lrv', {
    ishlar: [
      ish(V, 10, 'ИШ-1', 1000, [res(V, 11, 'Труд', 'ЧЕЛ-Ч', 10, 60, 600), res(V, 12, 'Бетон', 'М3', 4, 100, 400)]),
      ish(V, 20, 'ИШ-2', 4000, [res(V, 21, 'Труд-2', 'ЧЕЛ-Ч', 10, 200, 2000), res(V, 22, 'Кирпич', 'ТЫС', 2, 1000, 2000), res(V, 23, 'ПРОЧИЕ МАТЕРИАЛЫ', 'СУМ', null, null, 500)]),
      ish(V, 30, 'ИШ-3', 300, [res(V, 31, 'Гвозди', 'КГ', 10, 10, 100), res(V, 32, 'Краска', 'КГ', null, null, 200.01)]),
    ],
    jamilar: jamiQiymat == null ? [] : [jami(V, 40, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', jamiQiymat)],
  });
}

describe('kitob sverkasi — lokal smeta jami', () => {
  it('hujjat jami = Σ ishlar (5 300,00) — mos', () => {
    const j = lokalJami(lrvVaraq(5300))!;
    expect(j.tizim).toBe(5300);
    expect(j.hujjat).toBe(5300);
    expect(j.farq).toBe(0);
    expect(j.holat).toBe('mos');
  });

  it('farq tiyingacha va uni tushuntiruvchi ish: hujjat 4 300,00 → +1 000,00 = ИШ-1 summasi', () => {
    const j = lokalJami(lrvVaraq(4300))!;
    expect(j.farq).toBe(1000);
    expect(j.holat).toBe('farq');
    expect(j.tushuntirish.map((t) => t.nom)).toEqual(['ИШ-1']);
    expect(j.tushuntirish[0].manzil).toEqual(m('LRV-1', 10));
  });

  it('kichik farq: 5 299,95 → +0,05 yaxlitlash; 5 299,94 → +0,06 haqiqiy farq', () => {
    expect(lokalJami(lrvVaraq(5299.95))!.farq).toBe(0.05);
    expect(lokalJami(lrvVaraq(5299.95))!.holat).toBe('yaxlitlash');
    expect(lokalJami(lrvVaraq(5299.94))!.farq).toBe(0.06);
    expect(lokalJami(lrvVaraq(5299.94))!.holat).toBe('farq');
  });

  it('jami qatori yo‘q — noaniq (0 emas), tizim jami baribir ko‘rinadi', () => {
    const j = lokalJami(lrvVaraq(null))!;
    expect(j.hujjat).toBeNull();
    expect(j.farq).toBeNull();
    expect(j.holat).toBe('noaniq');
    expect(j.tizim).toBe(5300);
  });

  it('summasiz ish jamiga kirmaydi va ro‘yxatda ko‘rsatiladi', () => {
    const v = lrvVaraq(5300);
    v.ishlar.push(ish('LRV-1', 50, 'ИШ-4 (narxsiz)', null, []));
    const j = lokalJami(v)!;
    expect(j.tizim).toBe(5300);
    expect(j.izoh).toBe('у 1 работ в документе нет суммы');
  });
});

describe('kitob sverkasi — RES jami', () => {
  const R = 'RES-1';
  const vedomost = [res(R, 5, 'А', 'М3', 1, 100.5, 100.5), res(R, 6, 'Б', 'М3', 1, 200.25, 200.25), res(R, 7, 'В', 'КГ', 1, 300, 300)];
  it('Σ = 600,75 mos; jami 600,74 bo‘lsa tizim − hujjat = +0,01', () => {
    expect(resJami(varaq(R, 'res', { vedomost, jamilar: [jami(R, 9, 'ИТОГО', 600.75)] }))!.holat).toBe('mos');
    const f = resJami(varaq(R, 'res', { vedomost, jamilar: [jami(R, 9, 'ИТОГО', 600.74)] }))!;
    expect(f.tizim).toBe(600.75);
    expect(f.farq).toBe(0.01);
    expect(f.holat).toBe('yaxlitlash');
  });
  it('farq bitta resurs summasiga teng bo‘lsa shu qator ko‘rsatiladi', () => {
    const f = resJami(varaq(R, 'res', { vedomost, jamilar: [jami(R, 9, 'ИТОГО', 300.75)] }))!;
    expect(f.farq).toBe(300);
    expect(f.tushuntirish.map((t) => t.nom)).toEqual(['В']);
  });
});

describe('kitob sverkasi — svod', () => {
  const q = (tur: SvodQatori['tur'], xom: string, qiymat: number, qator: number, ndsBilan: boolean | null = null, extra: Partial<SvodQatori> = {}): SvodQatori => ({
    tur, xom, tartib: null, manzil: m('svod', qator), qiymatlar: [], summa: { ustun: 3, sarlavha: 'ВСЕГО (ТЫС.СУМ)', qiymat, masshtab: 1000, ndsBilan }, ...extra,
  });
  const svod = (qatorlar: SvodQatori[], nds: SvodVaraq['nds'] = null): SvodVaraq => ({ fayl: 'sintetik.xlsx', varaq: 'svod', shakl: 'modda', qatorlar, nds, review: [], holat: 'kutmoqda' });

  it('moddalar 1 234,5 + 765,5 ming = 2 000 000,00 so‘m; ИТОГО 2 000 — mos', () => {
    const j = svodJamilari(svod([q('modda', 'A', 1234.5, 5), q('modda', 'B', 765.5, 6), q('jami', 'ИТОГО', 2000, 7)]));
    expect(j).toHaveLength(1);
    expect(j[0].tizim).toBe(2000000);
    expect(j[0].holat).toBe('mos');
  });
  it('ИТОГО 1 999,9 ming → tizim − hujjat = +100,00 so‘m', () => {
    const j = svodJamilari(svod([q('modda', 'A', 1234.5, 5), q('modda', 'B', 765.5, 6), q('jami', 'ИТОГО', 1999.9, 7)]));
    expect(j[0].farq).toBe(100);
    expect(j[0].holat).toBe('farq');
  });
  it('qatorlar НДС darajasi aralash — solishtirilmaydi (noaniq)', () => {
    const j = svodJamilari(svod([q('modda', 'A', 100, 5, true), q('modda', 'B', 100, 6, false), q('jami', 'ИТОГО', 200, 7, true)]));
    expect(j[0].holat).toBe('noaniq');
    expect(j[0].tizim).toBeNull();
  });

  it('svod lokal qatori (с НДС 11 200 ming → НДС siz 10 000 000,00) ↔ LRV ВСЕГО', () => {
    const lokal = q('lokal', 'ЛОКАЛ-1', 11200, 8, true, { bogLanish: { varaq: 'LRV-1', katak: 'C5' } });
    const s = svod([lokal], { stavka: 0.12, dalil: 'sintetik' });
    const mos = varaq('LRV-1', 'lrv', { ishlar: [ish('LRV-1', 1, 'x', 1, [])], jamilar: [jami('LRV-1', 40, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 8000000), jami('LRV-1', 41, 'ВСЕГО', 10000000)] });
    const a = svodLokalJamilari([s], [mos])[0];
    expect(a.hujjat).toBe(10000000);
    expect(a.holat).toBe('mos');
    const farqli = varaq('LRV-1', 'lrv', { ishlar: [ish('LRV-1', 1, 'x', 1, [])], jamilar: [jami('LRV-1', 40, 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 8000000), jami('LRV-1', 41, 'ВСЕГО', 9999999.5)] });
    const b = svodLokalJamilari([s], [farqli])[0];
    expect(b.farq).toBe(-0.5);
    expect(b.holat).toBe('farq');
    expect(b.tushuntirish).toHaveLength(2);
  });
  it('svod НДС holati noma‘lum bo‘lsa — solishtirilmaydi', () => {
    const lokal = q('lokal', 'ЛОКАЛ-1', 11200, 8, null, { bogLanish: { varaq: 'LRV-1', katak: 'C5' } });
    const lrv = varaq('LRV-1', 'lrv', { ishlar: [ish('LRV-1', 1, 'x', 1, [])], jamilar: [jami('LRV-1', 41, 'ВСЕГО', 10000000)] });
    expect(svodLokalJamilari([svod([lokal])], [lrv])[0].holat).toBe('noaniq');
  });
});

describe('kitob sverkasi — LRV ↔ RES jami', () => {
  it('Σ LRV 9 000,00 ↔ Σ RES 9 100,00: farq +100,00 va uni tushuntiruvchi resurs', () => {
    const V = 'LRV-1', R = 'RES-1';
    const lrv = varaq(V, 'lrv', { ishlar: [ish(V, 1, 'ИШ', 9000, [res(V, 2, 'Бетон', 'М3', 10, 700, 7000), res(V, 3, 'Труд', 'ЧЕЛ-Ч', 20, 100, 2000)])] });
    const resV = varaq(R, 'res', { vedomost: [res(R, 2, 'Бетон', 'М3', 10, 700, 7000), res(R, 3, 'Труд', 'ЧЕЛ-Ч', 20, 105, 2100)] });
    const { jami: j } = lrvResJami([lrv, resV], [lrv, resV]);
    expect(j!.hujjat).toBe(9000);
    expect(j!.tizim).toBe(9100);
    expect(j!.farq).toBe(100);
    expect(j!.tushuntirish.map((t) => t.nom)).toEqual(['Труд']);
  });
});

describe('N-20 — pozitsiya jami ≠ resurslari', () => {
  it('ИШ-1 mos; ИШ-2 farq +500 = «ПРОЧИЕ» (takror); ИШ-3 +0,01 yaxlitlash; 3 ta tekshirildi', () => {
    const { farqli, tekshirilgan } = pozitsiyaFarqlari(lrvVaraq(5300));
    expect(tekshirilgan).toBe(3);
    expect(farqli.map((p) => p.nom)).toEqual(['ИШ-2', 'ИШ-3']);
    const [p2, p3] = farqli;
    expect(p2.resursJami).toBe(4500);
    expect(p2.farq).toBe(500);
    expect(p2.sabab).toBe('prochie_takror');
    expect(p2.tushuntirish.map((t) => t.nom)).toEqual(['ПРОЧИЕ МАТЕРИАЛЫ']);
    expect(p2.tushuntirish[0].manzil).toEqual(m('LRV-1', 23));
    expect(p3.farq).toBe(0.01);
    expect(p3.sabab).toBe('yaxlitlash');
  });

  it('aynan bir xil resurs ikki marta — takror_resurs; bitta resurs summasi bo‘lmasa — nomalum', () => {
    const V = 'L';
    const takror = varaq(V, 'lrv', { ishlar: [ish(V, 1, 'Т', 1000, [res(V, 2, 'Цемент', 'Т', 1, 500, 500, 'K1'), res(V, 3, 'Цемент', 'Т', 1, 500, 500, 'K1'), res(V, 4, 'Песок', 'М3', 1, 500, 500)])] });
    expect(pozitsiyaFarqlari(takror).farqli[0].sabab).toBe('takror_resurs');
    expect(pozitsiyaFarqlari(takror).farqli[0].farq).toBe(500);
    const nomalum = varaq(V, 'lrv', { ishlar: [ish(V, 1, 'Н', 1000, [res(V, 2, 'А', 'Т', 1, 777, 777), res(V, 3, 'Б', 'Т', 1, 333, 333)])] });
    const p = pozitsiyaFarqlari(nomalum).farqli[0];
    expect(p.farq).toBe(110);
    expect(p.sabab).toBe('nomalum');
  });

  it('resurs summasi hajm × narx ga teng emas — resurs_hisobi; summasiz resursli ish tekshirilmaydi (NULL ≠ 0)', () => {
    const V = 'L';
    const v = varaq(V, 'lrv', { ishlar: [
      ish(V, 1, 'Х', 1000, [res(V, 2, 'А', 'М3', 2, 500, 1000)]),
      ish(V, 5, 'Y', 900, [res(V, 6, 'Б', 'М3', 2, 400, 1000)]),
      ish(V, 9, 'Z', 100, [res(V, 10, 'В', 'М3', 1, 50, null)]),
    ] });
    const { farqli, tekshirilgan } = pozitsiyaFarqlari(v);
    expect(tekshirilgan).toBe(2);
    expect(farqli).toHaveLength(1);
    expect(farqli[0].nom).toBe('Y');
    expect(farqli[0].farq).toBe(100);
    expect(farqli[0].sabab).toBe('resurs_hisobi');
    expect(farqli[0].tushuntirish[0].manzil).toEqual(m('L', 6));
  });
});

describe('kitobSverkasi yig‘indisi', () => {
  it('jamilar va pozitsiyalar bitta natijada; muammo yaxlitlashni hisoblamaydi', () => {
    const k = kitobSverkasi([lrvVaraq(5300)], []);
    expect(k.jamilar.map((j) => j.tur)).toEqual(['lokal']);
    expect(k.pozitsiyalar).toHaveLength(2);
    expect(k.tekshirilgan).toBe(3);
    expect(k.muammo).toBe(1);
  });
});
