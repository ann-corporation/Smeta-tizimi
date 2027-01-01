import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ ol: vi.fn(), yoz: vi.fn(), otish: vi.fn(), toast: vi.fn(), sora: vi.fn() }));
vi.mock('../../api/t2-kafolat-nuqson', () => ({ shartnomaKafolatOl: m.ol, kafolatNuqsonYoz: m.yoz, kafolatNuqsonOtish: m.otish, obyektKafolatNuqsonlari: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ matnSora: m.sora }));
import { KafolatOgohi } from './KafolatOgohi';
import { ShartnomaKafolat } from './ShartnomaKafolat';
import { kafolatTekshir } from '../../lib/nuqson/kafolat';

const N = { id: 1, shartnoma_id: 12, yonalish: 'debitor', obyekt_id: 4, obyekt_nom: 'Maktab', sarlavha: 'Tom oqadi', aniqlangan_sana: '2026-12-01', muddat: '2026-12-10', holat: 'ochiq', versiya: 3, kechikkan: true };
const J = { shartnoma_id: 12, yonalish: 'debitor', qabul: '2026-06-30', kafolat_oy: 24, kafolat_tugash: '2028-06-30', bugun: '2026-12-30', obyektlar: [{ id: 4, nom: 'Maktab', qabul: '2026-06-30', tugash: '2028-06-30' }],
  yopiq_obyekt_soni: 0, yoza_oladi: true, sonlar: { ochiq: 1, kechikkan: 1, tekshiruvda: 0, kafolatdan_keyin: 0, jami: 1, eslatma: 2 }, nuqsonlar: [N] as object[] };
const BOSH = { ochiq: 0, kechikkan: 0, tekshiruvda: 0, kafolatdan_keyin: 0, jami: 0, eslatma: 0 };
const ber = (o: object = {}) => m.ol.mockResolvedValue({ ok: true, natija: kafolatTekshir({ ...J, ...o }) });
const chiz = () => render(<MemoryRouter><ShartnomaKafolat kompaniyaId={7} shartnomaId={12} ochiq={1} /></MemoryRouter>);
const ogoh = () => render(<MemoryRouter><KafolatOgohi kompaniyaId={7} shartnomaId={12} /></MemoryRouter>);
const bos = (nom: string) => fireEvent.click(screen.getByRole('button', { name: nom }));
beforeEach(() => { ber(); m.yoz.mockResolvedValue({ ok: true, natija: {} }); m.otish.mockResolvedValue({ ok: true, natija: {} }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('KafolatOgohi', () => {
  it('debitor: nuqson, kechikkan va zamechaniya soni, nuqsonlarga havola', async () => {
    ogoh(); const x = (await screen.findByTestId('kafolat-ogohi')).textContent!;
    expect(x).toContain('1 ta nuqson yopilmagan, 1 tasining muddati o‘tgan'); expect(x).toContain('2 ta yopilmagan zamechaniya'); expect(x).toContain('Buyurtmachi ushlanmani');
    expect(screen.getByRole('link').getAttribute('href')).toBe('/admin/shartnoma-liniya?shartnoma=12&kafolat=1');
  });
  it('kreditor: to‘lov to‘silmasligi aytiladi', async () => { ber({ yonalish: 'kreditor', nuqsonlar: [] }); ogoh(); expect((await screen.findByTestId('kafolat-ogohi')).textContent).toContain('To‘lov to‘silmaydi'); });
  it('yopiq obyekt bor: son 0 bo‘lsa ham jim qolmaydi; obyektsiz zamechaniya alohida aytiladi', async () => {
    ber({ sonlar: BOSH, nuqsonlar: [], yopiq_obyekt_soni: 1 }); ogoh(); expect((await screen.findByTestId('kafolat-ogohi')).textContent).toContain('bor-yo‘qligi noma‘lum'); cleanup();
    ber({ sonlar: { ...BOSH, eslatma_bogsiz: 2 }, nuqsonlar: [] }); ogoh(); expect((await screen.findByTestId('kafolat-ogohi')).textContent).toContain('Obyekti ko‘rsatilmagan 2 ta');
  });
  it('shartnoma kartasida: havola o‘rniga shu yerdagi bo‘lim ochiladi', async () => {
    const och = vi.fn(); render(<KafolatOgohi kompaniyaId={7} shartnomaId={12} onOch={och} />); await screen.findByTestId('kafolat-ogohi'); bos('Nuqsonlarni ochish'); expect(och).toHaveBeenCalledTimes(1); expect(screen.queryByRole('link')).toBeNull();
  });
  it('ochiq narsa yo‘q yoki serverda yoqilmagan: jim; o‘qilmasa noma‘lum deydi', async () => {
    ber({ sonlar: BOSH, nuqsonlar: [] }); const a = ogoh(); await waitFor(() => expect(m.ol).toHaveBeenCalled()); expect(a.container.textContent).toBe(''); cleanup();
    m.ol.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' }); const b = ogoh(); await waitFor(() => expect(m.ol).toHaveBeenCalledTimes(2)); expect(b.container.textContent).toBe(''); cleanup();
    m.ol.mockResolvedValue({ ok: false, code: 'TARMOQ', error: 'x' }); ogoh(); expect((await screen.findByTestId('kafolat-oqilmadi')).textContent).toContain('noma‘lum');
  });
});

describe('ShartnomaKafolat', () => {
  it('qabul sanasi yo‘q: nuqson yozilmaydi, sababi aytiladi', async () => {
    ber({ qabul: null, kafolat_tugash: null, obyektlar: [{ id: 4, nom: 'Maktab', qabul: null, tugash: null }], sonlar: BOSH, nuqsonlar: [] }); chiz();
    expect((await screen.findByTestId('kafolat-asos')).textContent).toContain('Yakuniy qabul sanasi yozilmagan'); expect(screen.queryByRole('button', { name: 'Nuqson yozish' })).toBeNull();
  });
  it('yozish: bitta obyekt o‘zi tushadi, bo‘sh maydon null', async () => {
    chiz(); await screen.findByTestId('kafolat-nuqson'); bos('Nuqson yozish');
    fireEvent.change(screen.getByLabelText('Nuqson'), { target: { value: 'Eshik yopilmaydi' } }); bos('Nuqsonni saqlash'); expect(m.toast).toHaveBeenLastCalledWith('Tuzatish muddatini kiriting.', 'danger'); expect(m.yoz).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Tuzatish muddati'), { target: { value: '2027-01-10' } }); bos('Nuqsonni saqlash');
    await waitFor(() => expect(m.yoz).toHaveBeenCalledWith(7, { shartnoma_id: 12, obyekt_id: 4, sarlavha: 'Eshik yopilmaydi', tavsif: null, joy: null, muddat: '2027-01-10', aniqlangan_sana: '2026-12-30', asos_ref: null, masul_nom: null }, expect.any(String)));
    await waitFor(() => expect(screen.queryByTestId('kafolat-shakl')).toBeNull());
  });
  it('tasdiqlash hujjat so‘raydi; o‘zi tuzatgan bo‘lsa kim tasdiqlashi aytiladi', async () => {
    ber({ nuqsonlar: [{ ...N, holat: 'bartaraf' }] }); chiz(); await screen.findByTestId('kafolat-nuqson');
    m.sora.mockResolvedValueOnce('x'); bos('Tuzatilganini tasdiqlash'); await waitFor(() => expect(m.toast).toHaveBeenLastCalledWith('Hujjat raqami va sanasini yozing (kamida 3 ta belgi).', 'danger')); expect(m.otish).not.toHaveBeenCalled();
    m.sora.mockResolvedValueOnce(' Akt 7 '); m.otish.mockResolvedValueOnce({ ok: false, code: 'OZI_TUZATGAN', error: 'x', kimlar: ['Ali', 'Vali'] }); bos('Tuzatilganini tasdiqlash');
    await waitFor(() => expect(m.otish).toHaveBeenCalledWith(7, { nuqson_id: 1, holat: 'tasdiqlandi', versiya: 3, izoh: null, hujjat_ref: 'Akt 7' }, expect.any(String)));
    await waitFor(() => expect(m.toast).toHaveBeenLastCalledWith('Tuzatilganini o‘zingiz belgilagansiz. Tasdiqlay oladi: Ali, Vali.', 'danger'));
  });
  it('tashqi buyruq yopiq bo‘limni ochadi; ro‘yxat kesilgan bo‘lsa aytadi', async () => {
    ber({ sonlar: { ...J.sonlar, jami: 400 } }); const b = (n: number) => <MemoryRouter><ShartnomaKafolat kompaniyaId={7} shartnomaId={12} ochiq={n} /></MemoryRouter>;
    const x = render(b(0)); expect(m.ol).not.toHaveBeenCalled(); x.rerender(b(1)); expect((await screen.findByTestId('kafolat-kesilgan')).textContent).toContain('Jami 400 ta');
  });
  it('faqat o‘qiydigan odamda tugma yo‘q; yopilganlar alohida ochiladi', async () => {
    ber({ yoza_oladi: false, nuqsonlar: [N, { ...N, id: 2, sarlavha: 'Eski', holat: 'tasdiqlandi', yopish_ref: 'Akt 7' }] }); chiz(); await screen.findByText('Tom oqadi');
    expect(screen.queryByRole('button', { name: 'Tuzatildi' })).toBeNull(); expect(screen.queryByText('Eski')).toBeNull(); bos('Yopilganlarni ko‘rsatish (1)'); expect(screen.getByText('Eski')).toBeTruthy();
  });
});
