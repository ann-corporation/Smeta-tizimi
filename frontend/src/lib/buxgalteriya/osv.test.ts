import { describe, expect, it } from 'vitest';
import { osvKoruv, osvOqi, osvSaldoQatorlar, tiyinMatn } from './osv-parser';
import { osvSverka } from './osv-sverka';

// SINTETIK ОСВ (haqiqiy kompaniya fayli emas): ikki qatorli sarlavha, hisob + analitika (kontragent → shartnoma), jami
const H = [
  ['Оборотно-сальдовая ведомость за период 01.01.2026 - 30.11.2026', null, null, null, null, null, null, null],
  ['Организация: TEST MCHJ', null, null, null, null, null, null, null],
  ['Счет', 'Наименование', 'Сальдо на начало периода', null, 'Обороты за период', null, 'Сальдо на конец периода', null],
  [null, null, 'Дебет', 'Кредит', 'Дебет', 'Кредит', 'Дебет', 'Кредит'],
];
const grid = [
  ...H,
  ['60', 'Расчеты с поставщиками', null, 1000, 500, 300, null, 800],
  ['60.10', 'Расчеты с поставщиками', null, 1000, 500, 300, null, 800],
  ['TEST KONTRAGENT 1', null, null, 600, 200, 100, null, 500],
  ['Договор № S-1 от 01.02.2026', null, null, 600, 200, 100, null, 500],
  ['TEST KONTRAGENT 2', null, null, 400, 300, 200, null, 300],
  ['5110', 'Расчетный счет', 1000, null, 300, 500, 800, null],
  ['4010', 'Расчеты с покупателями', 1000, null, 300, 300, 1000, null],
  ['8310', 'Нераспределенная прибыль', null, 1000, null, null, null, 1000],
  ['Итого', null, 2000, 2000, 1100, 1100, 1800, 1800],
];

describe('1C ОСВ parseri (sintetik)', () => {
  const p = osvOqi(grid);
  it('sarlavha, davr, hisoblar va guruh', () => {
    expect(p.ok).toBe(true);
    expect(p.davr).toEqual({ dan: '2026-01-01', gacha: '2026-11-30' });
    expect(p.daraja).toBe(4);
    expect(p.qatorlar.map((q) => q.hisob)).toEqual(['6010', '5110', '4010', '8310']);
    expect(p.guruhlar.map((q) => q.hisob)).toEqual(['60']);
    expect(p.jami?.yopDt).toBe(180000);
  });
  it('analitika: kontragent → shartnoma (kontragent qatori guruh, ikki marta sanalmaydi)', () => {
    const a = p.qatorlar[0].analitika;
    expect(a.map((x) => [x.tur, x.guruh])).toEqual([['kontragent', true], ['shartnoma', false], ['kontragent', false]]);
    expect(a[1].kontragentNom).toBe('TEST KONTRAGENT 1');
  });
  it('ko‘rik: toza fayl — xato yo‘q', () => {
    expect(osvKoruv(p).filter((o) => o.daraja === 'xato')).toEqual([]);
  });
  it('ko‘rik: Dt ≠ Kt va qator saldo xatosi topiladi', () => {
    const g = grid.map((r) => [...r]); g[9][2] = 900; // 5110 ochilish Dt 1000 → 900
    const k = osvKoruv(osvOqi(g));
    expect(k.map((o) => o.kod)).toEqual(expect.arrayContaining(['JAMI_OCHILISH_DT_KT', 'QATOR_SALDO_FARQ', 'JAMI_QATOR_FARQ']));
  });
  it('ustun topilmasa — ok:false (taxmin yo‘q)', () => {
    expect(osvOqi([['Счет', 'Дебет', 'Кредит'], ['6010', 1, 2]]).xato).toBe('USTUN_TOPILMADI');
  });
  it('tiyin matni', () => { expect(tiyinMatn(123456)).toBe('1234.56'); expect(tiyinMatn(5)).toBe('0.05'); expect(tiyinMatn(-100)).toBe('-1.00'); });
});

describe('ОСВ → boshlang‘ich saldo qatorlari', () => {
  const p = osvOqi(grid);
  const moslik = { kontragentlar: [{ id: 7, nom: 'Test Kontragent 2', inn: null }], shartnomalar: [{ id: 9, raqam: 'S-1', kontragent_id: 7 }] };
  it('analitika yig‘indisi teng — shartnoma/kontragent bilan; boshqa hisob — analitikasiz', () => {
    const r = osvSaldoQatorlar(p, moslik);
    expect(r.mumkin).toBe(true);
    const k6010 = r.qatorlar.filter((q) => q.hisob === '6010');
    expect(k6010).toEqual([{ hisob: '6010', dt: null, kt: '600.00', shartnoma_id: 9, kontragent_id: 7 }, { hisob: '6010', dt: null, kt: '400.00', kontragent_id: 7 }]);
    expect(r.qatorlar.find((q) => q.hisob === '5110')).toEqual({ hisob: '5110', dt: '1000.00', kt: null });
    // Σ Dt = Σ Kt (muvozanat saqlanadi)
    const s = (f: 'dt' | 'kt') => r.qatorlar.reduce((a, q) => a + Math.round(Number(q[f] ?? 0) * 100), 0);
    expect(s('dt')).toBe(s('kt'));
  });
  it('analitika yig‘indisi teng emas — hisob jami (taxmin bilan taqsimlanmaydi)', () => {
    const g = grid.map((r) => [...r]); g[7][3] = 500; // shartnoma qatori ochilish Kt 600 → 500
    const r = osvSaldoQatorlar(osvOqi(g), moslik);
    expect(r.qatorlar.filter((q) => q.hisob === '6010')).toEqual([{ hisob: '6010', dt: null, kt: '1000.00' }]);
  });
  it('2 raqamli ОСВ import qilinmaydi', () => {
    const g = [...H, ['60', 'x', null, 10, null, null, null, 10], ['51', 'y', 10, null, null, null, 10, null]];
    const q = osvOqi(g);
    expect(q.daraja).toBe(2);
    expect(osvSaldoQatorlar(q, moslik).mumkin).toBe(false);
  });
});

describe('QURAI ОСВ ↔ 1C ОСВ sverka', () => {
  const p = osvOqi(grid);
  const qurai = (o: Array<[string, number, number, number]>) => ({ dan: '2026-01-01', gacha: '2026-11-30', qatorlar: o.map(([kod, ochilish, dt, kt]) => ({ kod, nom_uz: null, nom_ru: null, tur: null, ochilish, dt, kt, yopilish: ochilish + dt - kt })) });
  it('hammasi mos', () => {
    const r = osvSverka(p, qurai([['6010', -1000, 500, 300], ['5110', 1000, 300, 500], ['4010', 1000, 300, 300], ['8310', -1000, 0, 0]]));
    expect(r.soni).toEqual({ mos: 4, farq: 0, faqat_1c: 0, faqat_qurai: 0 });
    expect(r.davrMos).toBe(true); expect(r.jamiFarqTiyin).toBe(0);
  });
  it('farq / faqat 1C / faqat QURAI / davr nomos; tiyin aniqligi', () => {
    const q = qurai([['6010', -1000, 500, 300.01], ['5110', 1000, 300, 500], ['9999', 5, 0, 0]]);
    q.dan = '2026-02-01';
    const r = osvSverka(p, q);
    expect(r.davrMos).toBe(false);
    const h = Object.fromEntries(r.qatorlar.map((x) => [x.hisob, x.holat]));
    expect(h).toEqual({ '6010': 'farq', '5110': 'mos', '4010': 'faqat_1c', '8310': 'faqat_1c', '9999': 'faqat_qurai' });
    expect(r.qatorlar.find((x) => x.hisob === '6010')?.farq).toEqual({ ochilish: 0, dt: 0, kt: 1, yopilish: -1 });
  });
  it('2 raqamli ОСВ: QURAI prefiks bo‘yicha yig‘iladi', () => {
    const g = [...H, ['60', 'x', null, 1000, 500, 300, null, 800]];
    const r = osvSverka(osvOqi(g), qurai([['6010', -600, 300, 200], ['6020', -400, 200, 100]]));
    expect(r.qatorlar[0].holat).toBe('mos');
  });
});
