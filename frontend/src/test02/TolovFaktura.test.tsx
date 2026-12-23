import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const M = vi.hoisted(() => ({
  ruxsat: ['financial.read', 'financial.write'] as string[],
  dash: vi.fn(), tolovlar: vi.fn(), shartnomalar: vi.fn(), ochir: vi.fn(), fakturalar: vi.fn(), obyektlar: vi.fn(), sklad: vi.fn(), fakturaYoz: vi.fn(), ai: vi.fn(), tasdiq: vi.fn(),
}));
vi.mock('./KompaniyaTanlov', () => ({ useKompaniya: () => ({ superadmin: false, joriy: { id: 7, permissions: M.ruxsat } }) }));
vi.mock('../umumiy/ui/useIyerarxiya', async (asl) => ({ ...(await asl<object>()), useIyerarxiya: () => ({ loyihalar: [{ id: 11, nom: 'Yangi maktab' }], shartnomalar: [], boglar: [] }) }));
vi.mock('../umumiy/ui/Tasdiq', () => ({ tasdiqSora: M.tasdiq }));
vi.mock('../umumiy/ui/ObyektOptionlari', () => ({ ObyektOptionlari: ({ obyektlar }: { obyektlar: { id: number; nom: string }[] }) => <>{obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</> }));
vi.mock('../hujjat-maydoni/DiskdanTanlash', () => ({ DiskdanTanlashTugma: () => null }));
vi.mock('../components/moliya/TolovForma', () => ({ TolovForma: ({ shartnomaId }: { shartnomaId: number | null }) => <p data-testid="forma">{String(shartnomaId)}</p> }));
vi.mock('../api/t2-buxgalteriya', async (asl) => ({ ...(await asl<object>()), sbT2BuxDashboardOl: M.dash, sbT2TolovlarOl: M.tolovlar, sbT2TolovOchir: M.ochir }));
vi.mock('../api/t2-shartnoma', async (asl) => ({ ...(await asl<object>()), sbT2ShartnomalarOl: M.shartnomalar }));
vi.mock('../api/t2-asl-fayl', () => ({ aslFaylSaqla: vi.fn(async () => ({ ok: true })) }));
vi.mock('../api/hooks', () => ({ useFakturaAiParse: () => ({ mutateAsync: M.ai }) }));
vi.mock('../api/supabase', async (asl) => ({ ...(await asl<object>()), sbFakturalarOl: M.fakturalar, sbT2ObyektlarOl: M.obyektlar, sbSkladgaYozish: M.sklad, sbFakturaYoz: M.fakturaYoz }));
import TestTolov from './TestTolov';
import TestFaktura from './TestFaktura';

const q = (qatorlar: unknown[]) => ({ ok: true, qatorlar });
const tolov = { id: 31, kompaniya_id: 7, shartnoma_id: 987654, obyekt_id: null, sana: '2026-10-05', summa: 100, tur: 'tolov', izoh: null, holat: 'faol', versiya: 2 };
const faktura = { id: 9, kompaniya_id: 7, raqam: 'A-1', sana: '2026-12-01', kontragent: 'Sement MChJ', inn: '123456789', summa: 500, holat: 'yangi', versiya: 1, items: [{ nomi: 'Sement', birligi: 't', miqdori: 2 }, { nomi: 'Qum', birligi: 'm3', miqdori: 3 }] };
const och = (el: React.ReactNode) => render(<MemoryRouter>{el}</MemoryRouter>);
beforeEach(() => {
  vi.clearAllMocks(); M.ruxsat = ['financial.read', 'financial.write', 'warehouse.write'];
  M.dash.mockResolvedValue(q([{ shartnoma_id: 987654, raqam: '12/2026', nom: 'Maktab', taraf: 'Buyurtmachi', holat: 'faol', dog_summa: 1000, bajarilgan: 600, tolangan: 100, debitor: 500, avans: 0 }]));
  M.tolovlar.mockResolvedValue(q([tolov])); M.shartnomalar.mockResolvedValue(q([{ id: 987654, raqam: '12/2026', loyiha_id: 11, holat: 'faol' }]));
  M.fakturalar.mockResolvedValue(q([faktura])); M.obyektlar.mockResolvedValue(q([{ id: 1, nom: 'Maktab' }, { id: 2, nom: 'Sport zal' }]));
  M.sklad.mockResolvedValue({ ok: true }); M.fakturaYoz.mockResolvedValue({ ok: true }); M.tasdiq.mockResolvedValue(true); M.ochir.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe('To‘lovlar', () => {
  it('xulosa, loyiha va shartnoma raqami; bazadagi ichki id odamga ko‘rsatilmaydi', async () => {
    och(<TestTolov />);
    expect((await screen.findByTestId('tolov-xulosa')).textContent).toContain('05.10.2026');
    expect(within(screen.getByTestId('tolov-loyiha-11')).getByText('Yangi maktab')).toBeTruthy();
    expect(document.body.textContent).not.toContain('987654');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '12/2026' } });
    expect(screen.getByTestId('tolov-31')).toBeTruthy();
  });
  it('o‘qilmasa «kiritilmagan» demaydi: xato va qayta urinish', async () => {
    M.tolovlar.mockResolvedValueOnce({ ok: false, qatorlar: [], error: 'Aloqa yo‘q' });
    och(<TestTolov />);
    expect((await screen.findByRole('alert')).textContent).toContain('Aloqa yo‘q');
    expect(screen.queryByTestId('tolov-xulosa')).toBeNull();
    fireEvent.click(screen.getByText('Qayta urinish'));
    expect(await screen.findByTestId('tolov-xulosa')).toBeTruthy();
  });
  it('faqat {ok:true} kelsa sahifa yiqilmaydi', async () => { M.dash.mockResolvedValue({ ok: true }); och(<TestTolov />); expect(await screen.findByRole('alert')).toBeTruthy(); });
  it('noto‘g‘ri yozilgan to‘lov tasdiq bilan bekor qilinadi', async () => {
    och(<TestTolov />); await screen.findByTestId('tolov-31');
    fireEvent.click(screen.getByRole('button', { name: /To‘lovni bekor qilish/ }));
    await waitFor(() => expect(M.ochir).toHaveBeenCalledWith(31, 2));
  });
  it('shartnoma ichidan forma o‘sha shartnoma bilan ochiladi; huquqsizda yozish tugmasi yo‘q', async () => {
    och(<TestTolov />); fireEvent.click((await screen.findByTestId('tolov-shartnoma-987654')).querySelector('summary')!);
    fireEvent.click(await screen.findByText('Shu shartnomaga to‘lov kiritish'));
    expect(screen.getByTestId('forma').textContent).toBe('987654');
    cleanup(); M.ruxsat = ['financial.read']; och(<TestTolov />); await screen.findByTestId('tolov-31');
    expect(screen.queryByText('To‘lov kiritish')).toBeNull(); expect(screen.queryByRole('button', { name: /bekor qilish/ })).toBeNull();
  });
});

describe('Fakturalar', () => {
  const ochFaktura = async () => { och(<TestFaktura />); fireEvent.click((await screen.findByTestId('faktura-9')).querySelector('summary')!); };
  it('obyekt o‘zi tanlanib qolmaydi; uzilib qayta bosilganda kirim kalitlari o‘zgarmaydi', async () => {
    M.sklad.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, error: 'Aloqa uzildi' });
    await ochFaktura();
    const tugma = await screen.findByRole('button', { name: 'Omborga qabul qilish' });
    expect((tugma as HTMLButtonElement).disabled).toBe(true);
    await screen.findByRole('option', { name: 'Sport zal' });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } }); fireEvent.click(tugma);
    await waitFor(() => expect(M.sklad).toHaveBeenCalledTimes(2));
    await waitFor(() => expect((screen.getByRole('combobox') as HTMLSelectElement).disabled).toBe(true));
    expect(M.fakturaYoz).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Omborga qabul qilish' }));
    await waitFor(() => expect(M.fakturaYoz).toHaveBeenCalledTimes(1));
    const kalit = M.sklad.mock.calls.map((c) => c[2].operation_id);
    expect(kalit.slice(0, 2)).toEqual(kalit.slice(2, 4)); expect(kalit[0]).not.toBe(kalit[1]);
    expect(M.sklad.mock.calls.every((c) => c[2].obyekt_id === 2 && c[2].postavshik === 'Sement MChJ')).toBe(true);
  });
  it('ombor huquqi yo‘q buxgalterga rad javobi emas, sababi ko‘rinadi', async () => {
    M.ruxsat = ['financial.read', 'financial.write', 'warehouse.read']; await ochFaktura();
    expect(await screen.findByText(/omborchi yoki rahbar yozadi/)).toBeTruthy(); expect(screen.queryByRole('button', { name: 'Omborga qabul qilish' })).toBeNull();
  });
  it('AI o‘qiy olmasa ish to‘xtamaydi: qo‘lda kiritib saqlanadi, STIR oldingi fakturadan to‘ladi', async () => {
    M.ai.mockRejectedValue(new Error('AI band')); och(<TestFaktura />); await screen.findByTestId('faktura-xulosa');
    fireEvent.change(screen.getByLabelText('Faktura fayli'), { target: { files: [new File(['x'], 'f.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(within(await screen.findByRole('alert')).getByText('Qo‘lda kiritish'));
    const d = await screen.findByRole('dialog');
    fireEvent.change(within(d).getByLabelText('Yetkazib beruvchi'), { target: { value: 'Sement MChJ' } });
    expect((within(d).getByLabelText('STIR') as HTMLInputElement).value).toBe('123456789');
    fireEvent.change(within(d).getByLabelText('Faktura raqami'), { target: { value: 'B-2' } });
    fireEvent.change(within(d).getByLabelText(/Jami summa/), { target: { value: '750' } });
    fireEvent.click(within(d).getByText('Saqlash'));
    await waitFor(() => expect(M.fakturaYoz).toHaveBeenCalledTimes(1));
    expect(M.fakturaYoz.mock.calls[0][0]).toMatchObject({ kompaniya_id: 7, raqam: 'B-2', inn: '123456789', summa: 750, holat: 'yangi' });
  });
  it('faqat {ok:true} kelsa sahifa yiqilmaydi', async () => { M.fakturalar.mockResolvedValue({ ok: true }); och(<TestFaktura />); expect(await screen.findByRole('alert')).toBeTruthy(); });
});
