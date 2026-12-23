import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as kontrakt from '../../../workers/suhbat/src/kontrakt';
import type { Karta } from './api';
import { BOSH_HOLAT, jamiOqilmagan, oqilganGacha, qadalganOldin, reducer, type Kutilayotgan, type RoyxatElement, type SuhbatHolat, type Xabar } from './holat';
import { bolakla, eslatmaBoshi, eslatmaMos, guruhla, hajmMatn, kartaHolati, kartaSarlavha, kartaTugma, kunSarlavha, MUDDAT_MS, navbatOl, navbatYoz, ochirishMumkin, qoralamalarOl, qoralamalarYoz, royxatVaqti, tahrirMumkin, xabarMatni, xabarQisqa } from './yordamchi';
import { REAKSIYALAR } from './SuhbatOynasi';

const x = (o: Partial<Xabar> = {}): Xabar => ({ suhbat: 'g-1', seq: 1, klient_id: 'k', muallif: 7, vaqt: 1000, turi: 'matn', matn: 'salom', javob_seq: null, tahrirlandi: null, ochirildi: false, ...o });
const el = (suhbat: string, o: Partial<RoyxatElement> = {}): RoyxatElement => ({ suhbat, turi: 'guruh', nom: suhbat, kompaniya_id: null, hamroh: null, oxirgi_seq: 1, oxirgi_vaqt: 1, oxirgi_muallif: 9, oxirgi_korinish: 'a', oqilgan: 0, oqilmagan: 2, ...o });

describe('Worker kontrakti bilan bir xil', () => {
  it('reaksiyalar va tahrir muddati', () => { expect(REAKSIYALAR).toEqual([...kontrakt.REAKSIYALAR]); expect(MUDDAT_MS).toBe(kontrakt.TAHRIR_MUDDAT_MS); });
});

describe('sana va guruhlash', () => {
  const hozir = new Date(2026, 11, 23, 15, 0).getTime(); const kun = (n: number, s = 9) => new Date(2026, 11, 23 - n, s, 5).getTime();
  it('ro\'yxat: bugun soat, kecha, hafta kuni, sana', () => {
    expect([kun(0), kun(1), kun(3), kun(10), new Date(2025, 0, 2).getTime(), 0].map(v => royxatVaqti(v, hozir))).toEqual(['09:05', 'Kecha', 'Yak', '13.12', '02.01.2025', '']);
    expect([kun(0), kun(1), kun(3), kun(10)].map(v => kunSarlavha(v, hozir))).toEqual(['Bugun', 'Kecha', 'Yakshanba', '13.12']);
  });
  it('bir odamning 5 daqiqa ichidagi xabarlari bitta to\'plam; kun almashsa bo\'linadi', () => {
    const m = [[1, kun(1, 23)], [1, kun(0, 0)], [1, kun(0, 0) + 60_000], [2, kun(0, 0) + 90_000], [2, kun(0, 0) + 600_000]].map(([muallif, vaqt]) => ({ muallif, vaqt }));
    expect(guruhla(m).map(j => `${j.kun ? 'K' : '-'}${j.bosh ? 'B' : '-'}${j.oxir ? 'O' : '-'}`)).toEqual(['KBO', 'KB-', '--O', '-BO', '-BO']);
  });
});

describe('matn', () => {
  it('faqat http(s) havola; tinish belgisi tashqarida; javascript: havola emas; @eslatma; pochta eslatma emas', () => {
    expect(bolakla('Qarang: https://a.uz/b?c=1). @ali_7 ga')).toEqual([{ tur: 'matn', m: 'Qarang: ' }, { tur: 'havola', m: 'https://a.uz/b?c=1' }, { tur: 'matn', m: '). ' }, { tur: 'eslatma', m: '@ali_7' }, { tur: 'matn', m: ' ga' }]);
    for (const s of ['javascript:alert(1)', 'data:text/html,x', 'sinov@pochta.uz']) expect(bolakla(s)).toEqual([{ tur: 'matn', m: s }]);
    expect(bolakla('').length).toBe(0);
  });
  it('yozilayotgan @eslatma', () => {
    expect(eslatmaBoshi('salom @al', 9)).toEqual({ bosh: 6, soz: 'al' }); expect(eslatmaBoshi('a@al', 4)).toBeNull();
    expect(eslatmaMos([{ id: 1, ism: 'Ali', username: 'x1' }, { id: 2, ism: 'Vali', username: 'alijon' }, { id: 3, ism: 'Ali' }], 'al').map(p => p.id)).toEqual([1, 2]);
  });
  it('kartada belgi qatori ko\'rsatilmaydi; o\'chirilgan va rasm qisqa matni; hajm', () => {
    expect(xabarMatni(x({ karta: { jadval: 't2_akt', id: 1 }, matn: '📄 F-2\nQarang' }))).toBe('Qarang'); expect(xabarQisqa(x({ ochirildi: true, matn: null }))).toBe('Xabar o‘chirildi');
    expect([hajmMatn(12), hajmMatn(2048), hajmMatn(1_572_864)]).toEqual(['12 B', '2 KB', '1,5 MB']);
  });
  it('tahrir/o\'chirish: o\'ziniki va 48 soat; admin istalganini o\'chiradi; uzatilgan va karta tahrirlanmaydi', () => {
    expect([tahrirMumkin(x(), 7, 2000), tahrirMumkin(x(), 9, 2000), tahrirMumkin(x(), 7, 1000 + MUDDAT_MS), tahrirMumkin(x({ forward: { muallif: 1, vaqt: 1 } }), 7, 2000), tahrirMumkin(x({ karta: { jadval: 't2_akt', id: 1 } }), 7, 2000)]).toEqual([true, false, false, false, false]);
    expect([ochirishMumkin(x(), 9, false, 2000), ochirishMumkin(x(), 9, true, 2000), ochirishMumkin(x({ ochirildi: true }), 7, true, 2000)]).toEqual([false, true, false]);
  });
});

describe('hujjat kartasi', () => {
  const k = (o: Partial<Karta>): Karta => ({ jadval: 't2_akt', id: 41, ochiq: true, egasi: true, obyekt_id: 101, raqam: '12', oy: '2027-02-01', holat: 'qoralama', ichki_holat: 'submitted', amal: null, ochish: null, ...o });
  it('sarlavha, holat, bitta tugma', () => {
    expect(kartaSarlavha(k({}))).toBe('F-2 № 12 · fevral 2027'); expect(kartaHolati(k({}))).toEqual({ matn: 'Tasdiq kutmoqda', rang: 'warn' });
    expect(kartaHolati(k({ holat: 'bekor', ichki_holat: 'approved' }))?.rang).toBe('danger'); expect(kartaHolati(k({ holat: undefined, ichki_holat: 'yangi_kod' }))).toBeNull();
    expect(kartaTugma(k({ amal: { kalit: 'f2_tasdiqla' } }))).toMatchObject({ yol: '/admin/f2-tarix?obyekt=101&akt=41', amal: true });
    expect(kartaTugma(k({}))).toMatchObject({ nom: 'Ochish', yol: '/admin/f2-tarix?obyekt=101&akt=41', amal: false });
    expect(kartaTugma(k({ egasi: false, amal: { kalit: 'taqdim_qaror', id: 7 } }))?.yol).toBe('/admin/taqdimlar?id=7');
    expect(kartaTugma(k({ jadval: 't2_erp_taminot', amal: { kalit: 'zayavka_tasdiqla' } }))?.yol).toBe('/admin/xarid');
  });
  it('boshqa tomonda ochadigan sahifa bo\'lmasa yoki amal noma\'lum bo\'lsa tugma yo\'q', () => { expect(kartaTugma(k({ egasi: false }))).toBeNull(); expect(kartaTugma(k({ egasi: false, amal: { kalit: 'kelajakdagi_amal' } }))).toBeNull(); });
});

describe('qoralama va navbat xotirasi', () => {
  beforeEach(() => localStorage.clear());
  const n = (o: Partial<Kutilayotgan>): Kutilayotgan => ({ klient_id: 'a', suhbat: 'g-1', matn: 'm', javob_seq: null, vaqt: 1, ...o });
  it('foydalanuvchi bo\'yicha alohida; fayl saqlanmaydi; bo\'shi o\'chadi; buzuq yozuv xato bermaydi', () => {
    qoralamalarYoz(7, { 'g-1': 'chala' }); expect([qoralamalarOl(7), qoralamalarOl(8)]).toEqual([{ 'g-1': 'chala' }, {}]);
    navbatYoz(7, [n({}), n({ klient_id: 'b', fayl: { nom: 'x', bayt: 1, rasm: false } })]); expect(navbatOl(7).map(k => k.klient_id)).toEqual(['a']); expect(navbatOl(8)).toEqual([]);
    navbatYoz(7, []); qoralamalarYoz(7, {}); expect(localStorage.length).toBe(0);
    localStorage.setItem('suhbat-navbat:7', '{"x":1}'); localStorage.setItem('suhbat-qoralama:7', 'buzuq{'); expect([navbatOl(7), qoralamalarOl(7)]).toEqual([[], {}]);
  });
});

describe('holat kengaytmasi', () => {
  const bosh = (sozlamalar?: SuhbatHolat['sozlamalar']) => reducer(BOSH_HOLAT, { t: 'royxat_keldi', men: 7, profillar: {}, royxat: [el('a', { oxirgi_vaqt: 3 }), el('b', { oxirgi_vaqt: 2 })], ...(sozlamalar ? { sozlamalar } : {}) });
  it('eski server (sozlamalarsiz) — null; ovozsiz suhbat nishonga kirmaydi; qadalgan tepada', () => {
    expect(bosh().sozlamalar).toBeNull(); expect(jamiOqilmagan(bosh())).toBe(4);
    let h = bosh({ b: { qadalgan: true, ovozsiz: true, arxiv: false } }); expect(jamiOqilmagan(h)).toBe(2); expect(qadalganOldin(h, h.royxat).map(e => e.suhbat)).toEqual(['b', 'a']);
    h = reducer(h, { t: 'server', f: { t: 'sozlama', suhbat: 'b', sozlama: { qadalgan: false, ovozsiz: false, arxiv: false } } }); expect(jamiOqilmagan(h)).toBe(4);
  });
  it('o\'qilganlik: kursor orqaga ketmaydi, o\'z kursorim hisobga olinmaydi, yozgan odam oldingilarini o\'qigan', () => {
    let h = reducer(bosh(), { t: 'server', f: { t: 'kursor', suhbat: 'a', u: 9, seq: 5 } }); h = reducer(h, { t: 'server', f: { t: 'kursor', suhbat: 'a', u: 9, seq: 3 } }); h = reducer(h, { t: 'server', f: { t: 'kursor', suhbat: 'a', u: 7, seq: 99 } });
    expect(oqilganGacha(h, 'a')).toBe(5);
    expect(oqilganGacha(reducer(h, { t: 'tarix_keldi', suhbat: 'a', xabarlar: [x({ suhbat: 'a', seq: 6, muallif: 9 })], yana: false }), 'a')).toBe(6);
  });
  it('oxirgi sahifa: orada bo\'shliq bo\'lsa eski qism tashlanadi, bo\'lmasa «eskisi bor» belgisi saqlanadi', () => {
    const q = (h: SuhbatHolat, s: number[], yana: boolean, oxirgi = true) => reducer(h, { t: 'tarix_keldi', suhbat: 'a', xabarlar: s.map(seq => x({ suhbat: 'a', seq })), yana, oxirgi });
    const b = q(bosh(), [1, 2, 3], false); const s = (h: SuhbatHolat) => [h.xabarlar.a.map(m => m.seq), h.yana.a];
    expect(s(q(b, [3, 4], true))).toEqual([[1, 2, 3, 4], false]); expect(s(q(b, [8, 9], true))).toEqual([[8, 9], true]); expect(s(q(q(bosh(), [8, 9], true), [6, 7], true, false))).toEqual([[6, 7, 8, 9], true]);
  });
});

describe('mavzu tokenlari', () => {
  for (const f of ['Umumiy.tsx', 'RoyxatQator.tsx', 'HujjatKarta.tsx', 'XabarBalon.tsx', 'Yozish.tsx', 'Oynalar.tsx', 'SuhbatOynasi.tsx', 'SuhbatlarSahifa.tsx']) {
    it(`${f}: qat'iy rang yo'q`, () => { expect(readFileSync(join(__dirname, f), 'utf8')).not.toMatch(/\b(bg-white|dark:|(bg|text|border)-(slate|blue|red|emerald|amber|gray)-\d)/); });
  }
});
