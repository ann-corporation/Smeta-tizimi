import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ toast: vi.fn(), labStolOl: vi.fn(), labObyektlarOl: vi.fn(), sinovTurlariOl: vi.fn(), protokolYukla: vi.fn(), protokolQaytaYubor: vi.fn(), aosrLabOl: vi.fn(), hujjatYukla: vi.fn(), aosrStolOl: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 2, nom: 'Texnadzor', rol: 'inspektor' } }) }));
vi.mock('../../api/t2-loyiha', () => ({ sbLoyihaUmumiy: async () => ({ ok: true, id: 55 }) }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatYukla: m.hujjatYukla, hujjatYuklabOlishUrl: (id: number) => `/d/${id}` }));
vi.mock('../../api/t2-lab-sorov', async (asl) => ({ ...(await asl<typeof import('../../api/t2-lab-sorov')>()), labStolOl: m.labStolOl, labObyektlarOl: m.labObyektlarOl,
  sinovTurlariOl: m.sinovTurlariOl, protokolYukla: m.protokolYukla, protokolQaytaYubor: m.protokolQaytaYubor, aosrLabOl: m.aosrLabOl }));
vi.mock('../../api/t2-nazorat', async (asl) => ({ ...(await asl<typeof import('../../api/t2-nazorat')>()), aosrStolOl: m.aosrStolOl }));
vi.mock('../zakazchik/TaqdimlarInbox', () => ({ Tafsilot: ({ id }: { id: number }) => <div data-testid="tafsilot">taqdim {id}</div> }));

import { LabStol } from './LabStol';
import { LabProtokolYuklash } from './LabProtokolYuklash';
import { AosrLabPaneli } from '../zakazchik/AosrLabPaneli';
import NazoratAosrStoli from '../nazorat/NazoratAosrStoli';

const qator = (o = {}) => ({ id: 1, sinov_nom: 'Beton kub', natija: 'nomalum', protokol_raqam: 'P-1', protokol_sana: '2027-02-01', namuna: 'Kub 1', tashabbus: true, majburiy: true, obyekt_id: 100, obyekt_nom: 'Obyekt A',
  aosr_id: 1, aosr_raqam: 'A-1', holat: 'bajarildi', qayta_sinov: false, taqdim_id: 9, taqdim_holat: 'tuzatish', qaror_izoh: 'aniq emas', pudratchi_nom: 'Pudratchi', versiya: 2, ...o });
const stol = (rs = [qator()]) => ({ ok: true, natija: { filtr: 'hammasi', jami: { hammasi: rs.length, kutayotgan: 0, tuzatish: 1, nomos: 1, kutilmoqda: 0 }, qatorlar: rs } });
beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); });
afterEach(cleanup);

describe('LabStol', () => {
  it('noma‘lum natija «Mos» deb ko‘rinmaydi; tuzatishga qaytgan protokol qayta yuboriladi', async () => {
    m.labStolOl.mockResolvedValue(stol());
    m.protokolQaytaYubor.mockResolvedValue({ ok: true, natija: { taqdim_id: 10, oldingi_taqdim_id: 9 } });
    render(<LabStol kompaniyaId={3} yangilash={0} />);
    const belgi = await screen.findByTestId('natija-1');
    expect(belgi.textContent).toBe('Noma‘lum');
    expect(belgi.className).toMatch(/warn/);
    fireEvent.click(screen.getByText(/Beton kub/));
    fireEvent.click(await screen.findByText('Tuzatib qayta yuborish'));
    await waitFor(() => expect(m.protokolQaytaYubor).toHaveBeenCalledWith(3, 1));
    expect(screen.getByText('Qayta sinov yuklash')).toBeTruthy();
  });
  it('filtr serverga boradi', async () => {
    m.labStolOl.mockResolvedValue(stol([]));
    render(<LabStol kompaniyaId={3} yangilash={0} />);
    await screen.findByText('Protokol yo‘q');
    fireEvent.click(screen.getByText(/Mos emas \/ noma‘lum/));
    await waitFor(() => expect(m.labStolOl).toHaveBeenLastCalledWith(3, { filtr: 'nomos' }));
  });
});

describe('LabProtokolYuklash', () => {
  const obyektlar = { ok: true, natija: [{ aloqa_id: 2, obyekt_id: 100, obyekt_nom: 'Obyekt A', pudratchi_id: 1, pudratchi_nom: 'Pudratchi', aosrlar: [{ id: 1, raqam: 'A-1', ish_nomi: 'Armatura' }] }] };
  const turlar = { ok: true, natija: [{ kalit: 'boshqa', nom: 'Boshqa sinov', nom_ru: null, standart: null, norma_izoh: null, maydonlar: [{ kalit: 'tavsif', nom: 'Tavsif', tur: 'matn', majburiy: true }] }] };
  it('taklif yo‘q bo‘lsa forma ko‘rinmaydi (izolyatsiya)', async () => {
    m.labObyektlarOl.mockResolvedValue({ ok: true, natija: [] }); m.sinovTurlariOl.mockResolvedValue(turlar);
    render(<LabProtokolYuklash kompaniyaId={3} onTayyor={vi.fn()} onYopish={vi.fn()} />);
    expect((await screen.findByRole('status')).textContent).toMatch(/taklif qilishmagan/);
    expect(screen.queryByTestId('lab-yuklash')).toBeNull();
  });
  it('fayl majburiy; noma‘lum natija ogohlantiradi, fayl R2 ga yuklanib, so‘ng yuboriladi (pulsiz)', async () => {
    m.labObyektlarOl.mockResolvedValue(obyektlar); m.sinovTurlariOl.mockResolvedValue(turlar);
    m.hujjatYukla.mockResolvedValue({ ok: true, data: { document_id: 77 } });
    m.protokolYukla.mockResolvedValue({ ok: true, natija: { id: 5, taqdim_id: 6, natija: 'nomalum', predpisaniya_id: 8 } });
    const tayyor = vi.fn();
    const { container } = render(<LabProtokolYuklash kompaniyaId={3} onTayyor={tayyor} onYopish={vi.fn()} />);
    await screen.findByTestId('lab-yuklash');
    fireEvent.change(screen.getByLabelText(/Sinov turi/), { target: { value: 'boshqa' } });
    fireEvent.click(screen.getByLabelText('Noma‘lum'));
    expect(screen.getByTestId('nomalum-ogoh').textContent).toMatch(/mos» hisoblanmaydi/);
    fireEvent.change(screen.getByLabelText(/Protokol №/), { target: { value: 'P-9' } });
    fireEvent.change(screen.getByLabelText(/Xulosa/), { target: { value: 'O‘qib bo‘lmadi' } });
    fireEvent.click(screen.getByText('Yuklash va taqdim qilish'));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Protokol faylini (PDF / skan) biriktiring', 'danger'));
    expect(m.protokolYukla).not.toHaveBeenCalled();
    const fayl = new File(['%PDF'], 'p.pdf', { type: 'application/pdf' });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [fayl] } });
    fireEvent.click(screen.getByText('Yuklash va taqdim qilish'));
    await waitFor(() => expect(m.protokolYukla).toHaveBeenCalled());
    expect(m.hujjatYukla).toHaveBeenCalledWith(expect.objectContaining({ kompaniyaId: 3, loyihaId: 55, documentType: 'lab_protokol' }));
    const yuk = m.protokolYukla.mock.calls[0][1];
    expect(yuk).toMatchObject({ aloqaId: 2, obyektId: 100, sinovTuri: 'boshqa', natija: 'nomalum', protokolRaqam: 'P-9', documentIds: [77], maydon: {} });
    expect(JSON.stringify(yuk)).not.toMatch(/summa|invoys/);
    expect(tayyor).toHaveBeenCalled();
  });
});

describe('AosrLabPaneli va texnadzor stoli', () => {
  it('bloklovchi noma‘lum natija ogohlantirish bilan ko‘rinadi', async () => {
    m.aosrLabOl.mockResolvedValue({ ok: true, natija: { aosr_id: 1, bloklangan: true, protokollar: [{ id: 1, sinov_nom: 'Beton kub', natija: 'nomalum', protokol_raqam: 'P-1', protokol_sana: null, namuna: null, majburiy: true, qayta_sinov: false,
      tashabbus: true, xulosa: 'aniq emas', lab_nom: 'Lab A', taqdim_id: 9, taqdim_holat: 'yuborilgan', bloklaydi: true }] } });
    render(<AosrLabPaneli kompaniyaId={2} aosrId={1} />);
    expect((await screen.findByTestId('aosr-lab-blok')).textContent).toMatch(/akt tasdiqlanmaydi/);
    expect(screen.getByText(/Noma‘lum/)).toBeTruthy();
    expect(screen.queryByText('Mos')).toBeNull();
  });
  it('texnadzor stoli «lab» filtri va sinov belgisi', async () => {
    m.aosrStolOl.mockResolvedValue({ ok: true, natija: { filtr: 'lab', jami: { kutayotgan: 1, ochiq_remark: 0, tekshirishda: 0, tuzatishda: 0, lab_muammo: 1 }, qatorlar: [{ taqdim_id: 9, aloqa_id: 1, aosr_id: 1, nom: 'АОСР № A-1', obyekt_id: 100, obyekt_nom: 'Obyekt A',
      holat: 'yuborilgan', taqdim_vaqti: '2027-02-01T00:00:00Z', qayta: false, ochiq_remark: 0, tekshirishda: 0, kechikkan: 0, bog_soni: 1, lab_nomos: 1, lab_kutilmoqda: 0, lab_soni: 1 }] } });
    render(<NazoratAosrStoli />);
    expect((await screen.findByTestId('lab-chip')).textContent).toMatch(/Sinov: 1\/0/);
    fireEvent.click(screen.getByText('Sinov to‘sib turgan'));
    await waitFor(() => expect(m.aosrStolOl).toHaveBeenLastCalledWith(2, { filtr: 'lab' }));
  });
});
