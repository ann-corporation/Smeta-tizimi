import { describe, expect, it } from 'vitest';
import { aynanKontragent, kassaKuni, kassaMaqsadlari, kimTakliflari, orderAsosi, oyOraligi } from './kassa-bugun';

const k = { ochilish: 100, kunlar: [{ sana: '2026-12-02', kirim: 50, chiqim: 0, qoldiq: 150 }, { sana: '2026-12-30', kirim: 10, chiqim: 40, qoldiq: 120 }] };
const h = (kod: string) => ({ kod, nom_uz: kod, nom_ru: kod, kontragent_analitika: false });
describe('kassa kuni', () => {
  it('kun boshi = oldingi kun qoldig‘i; harakatsiz kunda kirim va chiqim 0', () => {
    expect(kassaKuni(k, '2026-12-30')).toEqual({ ochilish: 150, kirim: 10, chiqim: 40, yopilish: 120 });
    expect(kassaKuni(k, '2026-12-29')).toEqual({ ochilish: 150, kirim: 0, chiqim: 0, yopilish: 150 });
    expect(kassaKuni(k, '2026-12-01')).toEqual({ ochilish: 100, kirim: 0, chiqim: 0, yopilish: 100 });
  });
  it('oy oralig‘i', () => { expect(oyOraligi('2028-02')).toEqual({ dan: '2028-02-01', gacha: '2028-02-29' }); });
});
describe('order maydonlari', () => {
  const r = { kontragentlar: [{ id: 1, nom: 'Mijoz MChJ' }, { id: 2, nom: 'Bir xil' }, { id: 3, nom: 'bir xil' }], xodimlar: ['Mijozov A.'] };
  it('maqsad tugmasi faqat rejada bor hisobga', () => { expect(kassaMaqsadlari([h('4010'), h('6710')], 'kirim').map((x) => x.kod)).toEqual(['4010']); expect(kassaMaqsadlari([h('4010'), h('6710')], 'chiqim').map((x) => x.kod)).toEqual(['6710']); });
  it('takliflar kontragent va xodimdan; bir xil nomli ikkitadan biri taxmin qilinmaydi', () => {
    expect(kimTakliflari(r, 'mijoz')).toEqual([{ nom: 'Mijoz MChJ', kontragentId: 1 }, { nom: 'Mijozov A.', kontragentId: null }]);
    expect(kimTakliflari(r, 'm')).toEqual([]);
    expect([aynanKontragent(r, ' mijoz mchj '), aynanKontragent(r, 'Bir xil'), aynanKontragent(r, '')]).toEqual([1, null, null]);
  });
  it('kontragent bo‘lmagan odam asosga yoziladi', () => {
    expect([orderAsosi('Aliyev A.', null, 'avans'), orderAsosi('Mijoz', 1, 'tushum'), orderAsosi('', null, ' ')]).toEqual(['Aliyev A.: avans', 'tushum', null]);
  });
});
