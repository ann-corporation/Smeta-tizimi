import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { topilmalarTuz, yopilganmi, type TopilmaKirish } from './topilma';
import { oyOraligi, oyQadamlari } from './oy-yopish';
import { aktMatniOqi, sverkaJuftla } from './sverka-solishtir';
import { TizimTopdi } from '../../components/rahbar-panel/TizimTopdi';

// Faqat sintetik ma'lumot.
afterEach(() => { cleanup(); localStorage.clear(); });
const tolov = (id: number, summa: number, provodkada: boolean, kontragent_id: number | null) => ({
  id, sana: '2026-12-01', summa, tur: 'tolov', hujjat_raqam: null, izoh: null, manba: null, shartnoma_id: 1, shartnoma_raqam: 'T-1',
  asosiy: true, kontragent_id, kontragent: null, obyekt_id: null, yonalish: 'chiqim' as const, provodkada,
});
const qator = (id: number, kod: string, yopilish: number) => ({ kontragent_id: id, kontragent: 'TEST', inn: null, kod, nom_uz: null, nom_ru: null, ochilish: 0, dt: 0, kt: 0, yopilish });
const KIRISH: TopilmaKirish = {
  bugun: '2026-12-26',
  fakturalanmagan: { qatorlar: [{ shartnoma_id: 1, shartnoma: 'T-1', obyekt_id: 7, obyekt: 'TEST', fakturalanmagan_soni: 2, fakturalanmagan: { ustamali: 900 } }] } as never,
  tolov: { limit: 500, tolovlar: [tolov(1, 100, false, 5), tolov(2, 40, true, null)], shartnomalar: [] } as never,
  kontragent: { qatorlar: [qator(5, '4310', 300), qator(5, '6010', -200)] } as never,
};

describe('Tizim topdi', () => {
  it('topilmalar: summa, daraja va tartib', () => {
    const { topilmalar, tekshirilmadi } = topilmalarTuz(KIRISH);
    const m = Object.fromEntries(topilmalar.map((x) => [x.id, x]));
    expect(m.f2_f3siz).toMatchObject({ soni: 2, qancha: 900, daraja: 'jiddiy', yol: '/admin/nakopitelniy?obyekt=7' });
    expect(m.tolov_provodkasiz.qancha).toBe(100);
    expect(m.tolov_egasiz.qancha).toBe(40);
    expect(m.avans_zachet.qancha).toBe(200);
    expect(topilmalar[0].daraja).toBe('jiddiy');
    expect(tekshirilmadi).toHaveLength(1);
  });
  it('o‘qib bo‘lmagan manba jimgina o‘tmaydi', () => {
    expect(topilmalarTuz({ bugun: '2026-12-26', tolov: null }).tekshirilmadi.length).toBe(2);
  });
  it('holat o‘zgarsa yopilgan topilma qaytadi', () => {
    const x = topilmalarTuz(KIRISH).topilmalar[0];
    expect(yopilganmi({ [x.id]: { sabab: 'x', imzo: x.imzo, vaqt: '' } }, x)).toBe(true);
    expect(yopilganmi({ [x.id]: { sabab: 'x', imzo: 'eski', vaqt: '' } }, x)).toBe(false);
  });
  it('sababsiz yopilmaydi; sabab bilan yopiladi va ro‘yxatda qoladi', () => {
    render(<MemoryRouter><TizimTopdi kid={1} kirish={KIRISH} yuklanmoqda={false} /></MemoryRouter>);
    const n = screen.getAllByTestId('topilma').length;
    fireEvent.click(screen.getAllByRole('button', { name: 'Yopish' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(screen.getAllByTestId('topilma')).toHaveLength(n);
    fireEvent.change(screen.getByLabelText('Sabab'), { target: { value: 'kelishilgan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(screen.queryAllByTestId('topilma')).toHaveLength(n - 1);
    expect(screen.getByTestId('yopilganlar').textContent).toContain('kelishilgan');
  });
});

describe('Oy yopish', () => {
  it('oy oralig‘i', () => {
    expect(oyOraligi('2028-02')).toEqual({ dan: '2028-02-01', gacha: '2028-02-29' });
  });
  it('o‘qib bo‘lmagan tekshiruv «toza» demaydi', () => {
    const q = oyQadamlari({ oy: '2026-11', davr: null, osv: null, jurnal: null, tolov: null, yopiq: false, tayyor: 0 });
    expect(q.map((x) => x.holat)).toEqual(['nomalum', 'nomalum', 'nomalum', 'nomalum', 'qoldi']);
  });
  it('yozilmagan provodka to‘siq bo‘ladi, har to‘siq o‘z joyiga olib boradi', () => {
    const q = oyQadamlari({ oy: '2026-11', davr: null, osv: null, jurnal: null, tolov: null, yopiq: false, tayyor: 3 });
    expect(q[0]).toMatchObject({ holat: 'qoldi' });
    expect(q[0].bandlar[0].soni).toBe(3);
    expect(q[4].bandlar.at(-1)?.yol).toBe('/admin/buxgalteriya?tab=davr');
  });
});

describe('akt-sverka solishtirish', () => {
  it('matn o‘qiladi, tushunilmagan qator aytiladi', () => {
    const r = aktMatniOqi('05.11.2026\t№7\t1 200 000,50\n2026-11-06; 300\nshunchaki matn');
    expect(r.qatorlar.map((x) => [x.sana, x.summa])).toEqual([['2026-11-05', 1200000.5], ['2026-11-06', 300]]);
    expect(r.tushunilmadi).toEqual(['shunchaki matn']);
  });
  it('mos, sana farqi, summa farqi va bir tomonlama qatorlar', () => {
    const y = (sana: string, summa: number) => ({ sana, summa, matn: null });
    const r = sverkaJuftla([y('2026-11-01', 100), y('2026-11-02', 200), y('2026-11-03', 300), y('2026-11-04', 400)],
      [y('2026-11-01', 100), y('2026-11-09', 200), y('2026-11-03', 350), y('2026-11-20', 7)]);
    expect(r.map((x) => [x.holat, x.farq])).toEqual([['mos', 0], ['sana_farq', 0], ['summa_farq', -50], ['faqat_men', 400], ['faqat_ular', -7]]);
  });
});
