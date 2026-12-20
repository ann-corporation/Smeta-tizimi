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
    expect(jamiMatni({ ...jami, aktlar_farq: 1, topilma_soni: 2 }).matn).toMatch(/1 xato.*ro‘yxatda 2 ta xato/);
  });

  it('uch daraja: ro‘yxat akt bo‘yicha guruhlanadi, eng og‘ir ko‘rinadi, qolgani ochiladi; eslatma qizil emas; qamrov foizi ko‘rinadi', () => {
    const n = natija({
      jami: { ...jami, aktlar: 4, aktlar_mos: 1, aktlar_farq: 1, aktlar_eslatma: 1, aktlar_solishtirib_bolmadi: 1, topilma_soni: 1, eslatma_soni: 2, malumot_soni: 1, bekor_reestrda_soni: 1,
        qamrov: { jami: 1000, tekshirildi: 780, normasiz: 200, normasiz_qoshimcha: 200, istisno: 0, ish_yoq: 20, foiz: 78 } },
      topilmalar: [
        { akt_id: 11, akt_raqam: 'A', kod: 'reestr_jami', holat: 'farq', miqdor: -500, asos: null, sabab: 'reestr_farq' },
        { akt_id: 11, akt_raqam: 'A', kod: 'resurs_norma', holat: 'eslatma', miqdor: 40, asos: null, sabab: 'resurs_tizimli', tafsilot: { farq_soni: 0, tizimli: { soni: 2, nisbatlar: [0.6], taxminiy_kop: 40, taxminiy_kam: null } } },
        { akt_id: 11, akt_raqam: 'A', kod: 'narxsiz_qator', holat: 'eslatma', miqdor: null, asos: null, sabab: 'jami_toliq_emas' },
        { akt_id: 11, akt_raqam: 'A', kod: 'resurs_norma', holat: 'malumot', miqdor: null, asos: null, sabab: 'resurs_koeffitsient', tafsilot: { malumot: { koeffitsientlar: [0.5] } } },
        { akt_id: 12, akt_raqam: 'B', kod: 'effektiv_foiz', holat: 'eslatma', miqdor: null, asos: null, sabab: 'effektiv_foiz_yozilgan' },
      ],
    });
    render(<MemoryRouter><RaqamNatijaKorinish natija={n} obyektId={7} /></MemoryRouter>);
    const g = screen.getAllByTestId('raqam-akt-guruh');
    expect(g).toHaveLength(2);
    expect(within(g[0]).getAllByTestId('raqam-topilma')).toHaveLength(1);
    expect(within(g[0]).getByTestId('raqam-topilma').getAttribute('data-holat')).toBe('farq');
    const tugma = within(g[0]).getByTestId('raqam-guruh-tugma');
    expect(tugma.textContent).toContain('Yana 3 ta'); expect(tugma.textContent).toContain('2 eslatma'); expect(tugma.textContent).toContain('1 ma’lumot');
    fireEvent.click(tugma);
    const q = within(g[0]).getAllByTestId('raqam-topilma');
    expect(q).toHaveLength(4);
    expect(q[1].textContent).toContain('Hamma aktlarda norma ×0.6 olingan'); expect(q[1].textContent).toContain('Eslatma');
    expect(q[1].querySelector('.fz-chip--warn')).toBeNull();
    expect(screen.getByTestId('raqam-jami').textContent).toMatch(/4 ta akt tekshirildi: 1 mos, 1 xato, 1 eslatma, 1 solishtirib bo‘lmadi/);
    expect(screen.getByTestId('raqam-jami').textContent).toContain('2 ta eslatma'); expect(screen.getByTestId('raqam-jami').textContent).toContain('1 ta bekor akt reestrda hali faol');
    expect(screen.getByTestId('raqam-qamrov').textContent).toContain('pulning 78% i tekshirildi'); expect(screen.getByTestId('raqam-qamrov').textContent).toContain('20% ida norma yo‘q');
    expect(screen.getByTestId('raqam-jami').getAttribute('data-yashil')).toBe('0');
    // faqat eslatma bo‘lsa ham yashil emas; qamrov to‘liq bo‘lmasa yashil emas
    expect(jamiMatni({ ...jami, aktlar_eslatma: 1, aktlar_mos: 2 }).yashil).toBe(false);
    expect(jamiMatni({ ...jami, qamrov: { jami: 100, tekshirildi: 90, normasiz: 10, normasiz_qoshimcha: 0, istisno: 0, ish_yoq: 0, foiz: 90 } }).yashil).toBe(false);
    expect(topilmaPul({ kod: 'resurs_norma', holat: 'eslatma', miqdor: 40, asos: null, tafsilot: { farq_soni: 0, resurs_kop: null, tizimli: { soni: 2, taxminiy_kop: 40 } } })).toMatch(/^Ortiqcha: .*40/);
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
