import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ toast: vi.fn(), aosrQamrovOl: vi.fn(), aosrRemarklarOl: vi.fn(), aosrRemarkYoz: vi.fn(), aosrQaytaYubor: vi.fn(), aosrStolOl: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 2, nom: 'Texnadzor', rol: 'inspektor' } }) }));
vi.mock('../../api/t2-nazorat', async (asl) => ({ ...(await asl<typeof import('../../api/t2-nazorat')>()),
  aosrQamrovOl: m.aosrQamrovOl, aosrRemarklarOl: m.aosrRemarklarOl, aosrRemarkYoz: m.aosrRemarkYoz, aosrQaytaYubor: m.aosrQaytaYubor, aosrStolOl: m.aosrStolOl }));
vi.mock('./TaqdimlarInbox', () => ({ Tafsilot: ({ id }: { id: number }) => <div data-testid="tafsilot">taqdim {id}</div> }));

import { AosrQamrovPaneli } from './AosrQamrov';
import { AosrRemarklar } from './AosrRemarklar';
import NazoratAosrStoli from '../nazorat/NazoratAosrStoli';

const remark = (o = {}) => ({ id: 1, turi: 'remark', sarlavha: 'Diametr mos emas', matn: null, muhimlik: 'oddiy', muddat: null, holat: 'ochiq', raund: 1, taqdim_id: 9, javob_matn: null, yopish_izoh: null, yaratildi: '2027-01-01', menga: false, kechikkan: false, ...o });
const remarklar = (ochiq: number, rs = [remark()]) => ({ ok: true, natija: { aosr_id: 4, remarklar: rs, ochiq, tekshirishda: 0 } });
beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); });
afterEach(cleanup);

describe('AosrQamrovPaneli', () => {
  it('noma‘lum va hajmsiz «qoplangan» ko‘rinmaydi; yo‘q qiymat «—»', async () => {
    m.aosrQamrovOl.mockResolvedValue({ ok: true, natija: { akt_id: 1, qisqartirilgan: false,
      xulosa: { jami_qator: 3, resurs_qatori: 0, qoplangan: 0, qisman: 0, hajm_nomalum: 1, kutmoqda: 0, yoq: 0, nomalum: 1, kerak_emas: 1, ochiq_soni: 2, fakt_korinadi: false },
      qatorlar: [
        { akt_qator_id: 1, qator_id: 1, kod: 'K1', nom: 'Armatura', birlik: 'm3', f2_hajm: 8, fakt_hajm: null, yashirin: true, holat: 'hajm_nomalum', tasdiq_hajm: null, aosrlar: [] },
        { akt_qator_id: 2, qator_id: 2, kod: 'K5', nom: null, birlik: null, f2_hajm: 1, fakt_hajm: null, yashirin: null, holat: 'nomalum', tasdiq_hajm: null, aosrlar: [] },
        { akt_qator_id: 3, qator_id: 3, kod: 'K2', nom: 'Pardoz', birlik: 'm2', f2_hajm: 5, fakt_hajm: null, yashirin: false, holat: 'kerak_emas', tasdiq_hajm: null, aosrlar: [] }] } });
    render(<AosrQamrovPaneli kompaniyaId={2} taqdimId={7} />);
    await waitFor(() => expect(screen.getByTestId('aosr-qamrov-xulosa').textContent).toMatch(/Qoplangan: 0/));
    expect(screen.queryByText('Barcha yashirin ishlar АОСР bilan qoplangan')).toBeNull();
    expect(screen.getByText('Akt bor, hajmi ko‘rsatilmagan')).toBeTruthy();
    expect(screen.getByText('Aniqlanmagan')).toBeTruthy();
    expect(screen.queryByText('Pardoz')).toBeNull();   // shart emas qatori ogohlantirishda yo‘q
    expect(m.aosrQamrovOl).toHaveBeenCalledWith(2, { taqdimId: 7, aktId: undefined });
  });
});

describe('AosrRemarklar', () => {
  it('qabul qiluvchi remark yozadi', async () => {
    m.aosrRemarklarOl.mockResolvedValue(remarklar(0, []));
    m.aosrRemarkYoz.mockResolvedValue({ ok: true, natija: { id: 1, holat: 'ochiq' } });
    const yangila = vi.fn();
    render(<MemoryRouter><AosrRemarklar kompaniyaId={2} aosrId={4} taqdimId={9} taqdimHolat="yuborilgan" kelgan yangila={yangila} /></MemoryRouter>);
    const inp = await screen.findByLabelText('Remark sarlavhasi');
    fireEvent.change(inp, { target: { value: 'Diametr mos emas' } });
    fireEvent.click(screen.getByText('Remark yozish'));
    await waitFor(() => expect(m.aosrRemarkYoz).toHaveBeenCalledWith(2, expect.objectContaining({ taqdimId: 9, sarlavha: 'Diametr mos emas' })));
    expect(yangila).toHaveBeenCalled();
  });
  it('pudratchi: ochiq remark bor — qayta yuborish bloklangan; javobdan keyin ruxsat', async () => {
    m.aosrRemarklarOl.mockResolvedValue(remarklar(1));
    render(<MemoryRouter><AosrRemarklar kompaniyaId={1} aosrId={4} taqdimId={9} taqdimHolat="tuzatish" kelgan={false} /></MemoryRouter>);
    const b = await screen.findByText('Tuzatilgan aktni qayta yuborish');
    expect((b as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    m.aosrRemarklarOl.mockResolvedValue(remarklar(0, [remark({ holat: 'bajarildi' })]));
    m.aosrQaytaYubor.mockResolvedValue({ ok: true, natija: { id: 10, holat: 'yuborilgan' } });
    render(<MemoryRouter><AosrRemarklar kompaniyaId={1} aosrId={4} taqdimId={9} taqdimHolat="tuzatish" kelgan={false} /></MemoryRouter>);
    const b2 = await screen.findByText('Tuzatilgan aktni qayta yuborish');
    expect((b2 as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(b2);
    await waitFor(() => expect(m.aosrQaytaYubor).toHaveBeenCalledWith(1, 4));
  });
  it('remark yozish va qayta yuborish tugmalari kerak bo‘lmagan holatda ko‘rinmaydi', async () => {
    m.aosrRemarklarOl.mockResolvedValue(remarklar(0, []));
    render(<MemoryRouter><AosrRemarklar kompaniyaId={2} aosrId={4} taqdimId={9} taqdimHolat="qabul" kelgan /></MemoryRouter>);
    await screen.findByText('Remark yo‘q');
    expect(screen.queryByText('Remark yozish')).toBeNull();
    expect(screen.queryByText('Tuzatilgan aktni qayta yuborish')).toBeNull();
  });
});

describe('NazoratAosrStoli', () => {
  const stol = (qatorlar: unknown[]) => ({ ok: true, natija: { filtr: 'kutayotgan', jami: { kutayotgan: qatorlar.length, ochiq_remark: 1, tekshirishda: 0, tuzatishda: 0 }, qatorlar } });
  it('ro‘yxat, filtr va hujjat qayta ishlatiladi', async () => {
    m.aosrStolOl.mockResolvedValue(stol([{ taqdim_id: 9, aloqa_id: 1, aosr_id: 4, nom: 'АОСР № A-1', obyekt_id: 100, obyekt_nom: 'Obyekt A', holat: 'yuborilgan', taqdim_vaqti: '2027-01-01T10:00:00Z', qayta: false, ochiq_remark: 1, tekshirishda: 0, kechikkan: 0, bog_soni: 2 }]));
    render(<MemoryRouter><NazoratAosrStoli /></MemoryRouter>);
    fireEvent.click(await screen.findByText('АОСР № A-1'));
    expect(screen.getByTestId('tafsilot').textContent).toBe('taqdim 9');
    expect(m.aosrStolOl).toHaveBeenLastCalledWith(2, { filtr: 'kutayotgan' });
    fireEvent.click(screen.getByText('Ochiq remarkli'));
    await waitFor(() => expect(m.aosrStolOl).toHaveBeenLastCalledWith(2, { filtr: 'remarkli' }));
  });
  it('bo‘sh ro‘yxat va xato', async () => {
    m.aosrStolOl.mockResolvedValueOnce(stol([]));
    render(<MemoryRouter><NazoratAosrStoli /></MemoryRouter>);
    expect(await screen.findByText('Akt yo‘q')).toBeTruthy();
    cleanup();
    m.aosrStolOl.mockResolvedValueOnce({ ok: false, error: 'Rolingiz yetarli emas' });
    render(<MemoryRouter><NazoratAosrStoli /></MemoryRouter>);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Rolingiz/);
  });
});
