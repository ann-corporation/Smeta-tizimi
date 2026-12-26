import { afterEach, describe, expect, it, vi } from 'vitest';

// Faqat sintetik ma'lumot.
const m = vi.hoisted(() => ({ osv: vi.fn(), kon: vi.fn(), panel: vi.fn(), ombor: vi.fn(), qoldiq: vi.fn() }));
vi.mock('../../api/t2-bux-hisob', () => ({ buxOsvOl: m.osv, buxKontragentOl: m.kon }));
vi.mock('../../api/t2-rahbar-panel', () => ({ rahbarPanelOl: m.panel }));
vi.mock('../../api/t2-ombor', () => ({ omborKontekst: m.ombor, omborQoldiq: m.qoldiq }));
vi.mock('../aosr-sana', () => ({ bugunToshkent: () => '2026-12-26' }));

import { tezSavolJavob, tezSavolTani, type TezKontekst, type TezNiyat } from './tez-savol';

afterEach(() => vi.clearAllMocks());

describe('tanish', () => {
  it.each<[string, TezNiyat['tur']]>([
    ['kassa va bankda qancha pul bor', 'pul'], ['Hozir kassada qancha pul?', 'pul'], ['сколько денег в кассе и банке?', 'pul'], ['how much cash do we have?', 'pul'], ['касса ва банкда қанча пул бор', 'pul'],
    ['buyurtmachi qarzi qancha', 'menga'], ['menga qancha qarz?', 'menga'], ['сколько нам должны?', 'menga'], ['долг заказчика?', 'menga'], ['how much are we owed?', 'menga'],
    ['men qancha qarzman?', 'qarzim'], ['qarzimiz qancha', 'qarzim'], ['сколько мы должны?', 'qarzim'], ['how much do we owe?', 'qarzim'],
    ['bu oy F-2 qancha?', 'f2oy'], ['shu oyda f2 qancha', 'f2oy'], ['сколько Ф-2 в этом месяце?', 'f2oy'], ['how much F2 this month?', 'f2oy'],
    ['omborda sement qancha', 'ombor'], ['сколько цемента на складе?', 'ombor'], ['how much cement in stock?', 'ombor'],
    ['nechta obyekt bor?', 'obyekt'], ['сколько у нас объектов', 'obyekt'], ['how many objects do we have?', 'obyekt'],
  ])('%s -> %s', (savol, tur) => { expect(tezSavolTani(savol)?.tur).toBe(tur); });

  it('ombor: material ajraladi', () => {
    expect(tezSavolTani('omborda sement qancha')).toEqual({ tur: 'ombor', material: 'sement' });
    expect(tezSavolTani('сколько цемента на складе?')).toEqual({ tur: 'ombor', material: 'цемент' });
  });

  it.each([
    'Yevropa 1 bo‘yicha kassada qancha pul', 'o‘tgan oy F-2 qancha', 'F-2 qancha', 'kassaga 100 ming kirim yoz', 'kassadan qancha to‘lab yubor, pay',
    'sement narxi qancha', 'nega qarzimiz oshib ketdi', 'salom', 'kassani och', 'Buyurtmachi Alfa qarzi qancha',
  ])('tanilmaydi: %s', (savol) => { expect(tezSavolTani(savol)).toBeNull(); });
});

const K: TezKontekst = { kompaniyaId: 3, ruxsatlar: ['financial.read', 'warehouse.read'], obyektSoni: 4 };
const osv = { ok: true, natija: { qatorlar: [{ kod: '5010', yopilish: 100 }, { kod: '5110', yopilish: 25.5 }, { kod: '6710', yopilish: -40 }] } };

describe('javob (tokensiz, ekran manbasidan)', () => {
  it('pul: kassa+bank yig‘indisi va havola', async () => {
    m.osv.mockResolvedValue(osv);
    const r = await tezSavolJavob({ tur: 'pul' }, K);
    expect(r.matn).toContain('125');
    expect(r.matn).toContain('token sarflanmadi');
    expect(r.sahifalar[0].yol).toBe('/admin/buxgalteriya?tab=kassa');
    expect(m.osv).toHaveBeenCalledWith(3, { dan: '2000-01-01', gacha: '2026-12-26' });
  });
  it('buyurtmachi qarzi va shu oy F-2', async () => {
    m.panel.mockResolvedValue({ ok: true, natija: { kartalar: { debitor: { qiymat: 700, hujjatlangan: 1000, tolangan: 300 }, bajarildi: { davr: { qqs_bilan: 560 } } }, shartnomalar: [] } });
    expect((await tezSavolJavob({ tur: 'menga' }, K)).matn).toContain('700');
    expect((await tezSavolJavob({ tur: 'f2oy' }, K)).matn).toContain('560');
    expect(m.panel).toHaveBeenLastCalledWith({ kompaniyaId: 3, davrDan: '2026-12-01', davrGacha: '2026-12-26' });
  });
  it('men qarzman: 6010 + 6710', async () => {
    m.osv.mockResolvedValue(osv);
    m.kon.mockResolvedValue({ ok: true, natija: { qatorlar: [{ kontragent_id: 1, kontragent: 'T', inn: null, kod: '6010', yopilish: -60 }] } });
    expect((await tezSavolJavob({ tur: 'qarzim' }, K)).matn).toContain('100');
  });
  it('ombor: faqat joriy kompaniya ombori', async () => {
    m.ombor.mockResolvedValue({ ok: true, omborlar: [{ id: 8, kompaniya_id: 3, nomi: 'A' }, { id: 9, kompaniya_id: 99, nomi: 'B' }] });
    m.qoldiq.mockResolvedValue({ ok: true, jami: 1, qatorlar: [{ nomi: 'Sement', birligi: 't', qoldiq: 12 }] });
    const r = await tezSavolJavob({ tur: 'ombor', material: 'sement' }, K);
    expect(r.matn).toContain('**12** t');
    expect(m.qoldiq).toHaveBeenCalledTimes(1);
  });
  it('obyekt soni', async () => { expect((await tezSavolJavob({ tur: 'obyekt' }, K)).matn).toContain('**4**'); });
  it('ruxsat yo‘q — manba o‘qilmaydi', async () => {
    const r = await tezSavolJavob({ tur: 'pul' }, { ...K, ruxsatlar: ['project.read'] });
    expect(r.matn).toContain('ruxsatingiz yo‘q');
    expect(m.osv).not.toHaveBeenCalled();
  });
  it('manba yo‘q — son o‘ylab topilmaydi', async () => {
    m.osv.mockResolvedValue({ ok: false, error: 'Tarmoq xatosi' });
    const r = await tezSavolJavob({ tur: 'pul' }, K);
    expect(r.matn).toContain('Hozir hisoblab bo‘lmadi: Tarmoq xatosi');
    expect(r.matn).not.toContain('**');
    m.osv.mockResolvedValue({ ok: true });
    expect((await tezSavolJavob({ tur: 'pul' }, K)).matn).toContain('Hozir hisoblab bo‘lmadi');
  });
});
