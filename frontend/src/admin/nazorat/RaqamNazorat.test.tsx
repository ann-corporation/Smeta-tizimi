import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RaqamKompaniyaKorinish, RaqamNatijaKorinish, RaqamHisobKorinish } from './RaqamNazorat';
import { aktQogozHolati, aktQogozMatni, jamiMatni, topilmaHavola, topilmaPul } from './raqam-nazorat-matn';
import type { RaqamAkt, RaqamNatija, RaqamKompaniya } from '../../api/t2-document-control';

afterEach(cleanup);

const akt = (qogoz: { holat: 'mos' | 'farq' | 'solishtirib_bolmadi'; miqdor?: number | null; sabab?: string | null }): RaqamAkt => ({
  akt_id: 5, raqam: '1', oy: '2026-12-01', akt_holat: 'tasdiqlangan', holat: qogoz.holat, mos: 0, farq: 0, solishtirib_bolmadi: 0, xavf: null, qollanmaydi: [],
  tekshiruvlar: [{ kod: 'qogoz_jami', holat: qogoz.holat, miqdor: qogoz.miqdor ?? null, asos: null, sabab: qogoz.sabab ?? null }],
});
const jami = { aktlar: 3, aktlar_mos: 3, aktlar_farq: 0, aktlar_solishtirib_bolmadi: 0, topilma_soni: 0, solishtirilmagan_soni: 0 };
const natija = (over: Partial<RaqamNatija> = {}): RaqamNatija => ({ ok: true, obyekt_id: 7, obyekt_nom: 'T', hisoblandi: '2026-12-20T00:00:00Z', jami, aktlar: [], obyekt: [], topilmalar: [], ...over });

describe('raqam-nazorat-matn', () => {
  it('akt qatori: mos / farq / kiritilmagan / solishtirib bo‘lmadi; hisoblanmagan akt — hech narsa', () => {
    expect(aktQogozHolati(null)).toBeNull();
    expect(aktQogozMatni(aktQogozHolati(akt({ holat: 'mos' }))!)).toBe('Qog‘oz bilan mos');
    expect(aktQogozMatni(aktQogozHolati(akt({ holat: 'farq', miqdor: -12.5 }))!)).toMatch(/^Qog‘ozdan .*12.* kam$/);
    expect(aktQogozMatni(aktQogozHolati(akt({ holat: 'solishtirib_bolmadi', sabab: 'qogoz_jami_yoq' }))!)).toBe('Qog‘oz jami kiritilmagan');
    expect(aktQogozHolati(akt({ holat: 'solishtirib_bolmadi', sabab: 'qogoz_masshtab' }))!.tur).toBe('bolmadi');
  });

  it('«Hammasi mos» faqat farq ham, solishtirilmagan ham yo‘q bo‘lganda; akt yo‘q — yashil emas', () => {
    expect(jamiMatni(jami).yashil).toBe(true);
    expect(jamiMatni({ ...jami, solishtirilmagan_soni: 1 }).yashil).toBe(false);
    expect(jamiMatni({ ...jami, topilma_soni: 1 }).yashil).toBe(false);
    expect(jamiMatni({ ...jami, aktlar_solishtirib_bolmadi: 2 }).yashil).toBe(false);
    expect(jamiMatni({ ...jami, aktlar: 0, aktlar_mos: 0 }).yashil).toBe(false);
  });

  it('noma’lum pul «Summa noma’lum» (0 emas); havola tuzatish joyiga', () => {
    expect(topilmaPul({ kod: 'resurs_norma', holat: 'farq', miqdor: null, asos: null })).toBe('Summa noma’lum');
    expect(topilmaPul({ kod: 'x', holat: 'farq', miqdor: 0, asos: null })).toMatch(/^Summa: /);
    expect(topilmaPul({ kod: 'qogoz_jami', holat: 'farq', miqdor: -240.5, asos: null })).toMatch(/^Tizimda .* so‘m kam$/);
    expect(topilmaPul({ kod: 'qator_yigindi', holat: 'farq', miqdor: 240.5, asos: null })).toMatch(/^Tizimda .* so‘m ko‘p$/);
    expect(topilmaPul({ kod: 'qogoz_jami', holat: 'farq', miqdor: -240.5, asos: null })).not.toContain('-');
    expect(topilmaPul({ kod: 'resurs_norma', holat: 'farq', miqdor: 150, asos: null })).toMatch(/^Taxminiy ta’sir: /);
    // ortiqcha va kam alohida, qisqartirilmaydi
    const ikki = topilmaPul({ kod: 'resurs_norma', holat: 'farq', miqdor: 200, asos: null, tafsilot: { resurs_kop: 200, resurs_kam: -200 } });
    expect(ikki).toMatch(/^Ortiqcha: .*200.* · kam: .*200/); expect(ikki).not.toContain('-');
    expect(topilmaHavola({ kod: 'qogoz_jami', akt_id: 9 }, 7)).toBe('/admin/f2-tarix?obyekt=7&akt=9');
    expect(topilmaHavola({ kod: 'f3_aktsiz', akt_id: null }, 7)).toBe('/admin/nakopitelniy?obyekt=7&f3=1');
  });
});

describe('RaqamNazorat ko‘rinishi', () => {
  it('obyekt ro‘yxati: serverdagi tartib saqlanadi, har qatorda summa va bitta tugma', () => {
    const n = natija({
      jami: { ...jami, aktlar_farq: 2, aktlar_mos: 1, topilma_soni: 2 },
      topilmalar: [
        { akt_id: 11, akt_raqam: 'A', kod: 'resurs_norma', holat: 'farq', miqdor: 150, asos: null, sabab: 'resurs_norma_farq' },
        { akt_id: 12, akt_raqam: 'B', kod: 'qogoz_jami', holat: 'solishtirib_bolmadi', miqdor: null, asos: null, sabab: 'qogoz_jami_yoq' },
      ],
    });
    render(<MemoryRouter><RaqamNatijaKorinish natija={n} obyektId={7} /></MemoryRouter>);
    const q = screen.getAllByTestId('raqam-topilma');
    expect(q).toHaveLength(2);
    expect(q[0].getAttribute('data-holat')).toBe('farq');
    expect(within(q[0]).getByRole('link').getAttribute('href')).toBe('/admin/f2-tarix?obyekt=7&akt=11');
    expect(q[1].textContent).toContain('Solishtirib bo‘lmadi');
    expect(screen.getByTestId('raqam-jami').getAttribute('data-yashil')).toBe('0');
  });

  it('ma’lumot: farq emas, summaga kirmaydi, yashil ham qilmaydi; taxminiy ta’sir izohi farqda; tugma pastki qatorda', () => {
    const n = natija({
      jami: { ...jami, aktlar_farq: 1, aktlar_mos: 2, topilma_soni: 1, malumot_soni: 1 },
      topilmalar: [
        { akt_id: 11, akt_raqam: 'A', kod: 'resurs_norma', holat: 'farq', miqdor: 150, asos: null, sabab: 'resurs_norma_farq' },
        { akt_id: 12, akt_raqam: 'B', kod: 'resurs_norma', holat: 'malumot', miqdor: null, asos: null, sabab: 'resurs_koeffitsient', tafsilot: { malumot: { koeffitsientlar: [0.6] } } },
      ],
    });
    render(<MemoryRouter><RaqamNatijaKorinish natija={n} obyektId={7} /></MemoryRouter>);
    const q = screen.getAllByTestId('raqam-topilma');
    expect(q[0].textContent).toContain('taxminiy ta’sir');
    expect(q[1].getAttribute('data-holat')).toBe('malumot');
    expect(q[1].textContent).toContain('×0.6');
    expect(q[1].textContent).not.toContain('taxminiy ta’sir');
    for (const li of q) { const past = within(li).getByTestId('raqam-topilma-past'); expect(past.children).toHaveLength(2); expect(past.lastElementChild?.tagName).toBe('A'); }
    expect(screen.getByTestId('raqam-jami').textContent).toContain('1 ta ma’lumot');
    expect(jamiMatni({ ...jami, malumot_soni: 3 }).yashil).toBe(true);
    // bitta aktda ikki farq: akt bir marta sanaladi, ro'yxatdagi topilma soni alohida aytiladi (sarlavha va ro'yxat ziddiyatsiz)
    expect(jamiMatni({ ...jami, aktlar_farq: 1, topilma_soni: 2 }).matn).toMatch(/1 farq.*ro‘yxatda 2 ta topilma/);
  });

  it('kompaniya: hisoblanmagan obyektlar ochiq aytiladi va «farq topilmadi» yolg‘on aytilmaydi', () => {
    const d: RaqamKompaniya = { ok: true, kompaniya_id: 1, obyektlar: [{ obyekt_id: 3, obyekt_nom: 'X', holat: 'hisoblanmoqda' }], tayyor_soni: 0, hisoblanmoqda_soni: 1, yangi_hisoblandi: 0, topilmalar: [] };
    render(<MemoryRouter><RaqamKompaniyaKorinish data={d} yangila={() => {}} /></MemoryRouter>);
    expect(screen.getByTestId('raqam-hisoblanmoqda').textContent).toContain('1');
    expect(screen.queryByText('Farq topilmadi.')).toBeNull();
  });

  it('hisob yo‘li: har qadam formulasi va soni ko‘rinadi', () => {
    render(<RaqamHisobKorinish h={{
      ok: true, akt_id: 5, jami: {}, qogoz: { ustamasiz: 1500, ustamali: 1650, qqs_bilan: 1848 },
      qadamlar: [
        { qadam: 1, nom: 'Akt qatorlari', formula: 'Σ', qatorlar: 2, narxsiz_qatorlar: 0, yigindi: 1500 },
        { qadam: 3, nom: 'Ustama', formula: 'f', bosqichlar: [{ kod: 'risk', nom: 'Риск', formula: 'ИТОГО-3 × 1% ÷ 100 = 1500 × 1 ÷ 100', natija: 15, foiz: 1 }] },
        { qadam: 4, nom: 'Qo‘shish', formula: 'f', kaskad_itogo4: 1650, ustamasiz_qismlar: 0, qo_lda_yigindi: 1650, paket_ustamali: 1650, mos: true },
      ],
    }} />);
    fireEvent.click(document.body);
    expect(screen.getByTestId('raqam-qadam-3').textContent).toContain('ИТОГО-3 × 1% ÷ 100 = 1500 × 1 ÷ 100');
    expect(screen.getByTestId('raqam-qadam-4').textContent).toContain('mos');
  });
});
