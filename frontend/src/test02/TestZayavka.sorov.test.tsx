import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ROLE_PERMISSIONS } from '../lib/company-authorization/effective-authorization';

const ctx = vi.hoisted(() => ({ joriy: { id: 17, nom: 'Sinov', permissions: [] as string[] } }));
const zay = vi.hoisted(() => ({ sbZayavkalarOl: vi.fn(), sbZayavkaYoz: vi.fn(), sbZayavkaHolatYoz: vi.fn() }));
const xarid = vi.hoisted(() => ({ materialSora: vi.fn() }));
const sbOqi = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
vi.mock('./KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: ctx.joriy }) }));
vi.mock('../api/t2-zayavka', () => zay);
vi.mock('../api/t2-xarid', () => xarid);
vi.mock('../api/supabase', () => ({ sbOqi, sbT2ObyektlarOlKomp: vi.fn(async () => ({ qatorlar: [{ id: 5, nom: 'Obyekt A' }] })), yangiOperationId: () => 'op-1' }));
vi.mock('../components/buyurtma/aloqalar', () => ({ useFaolAloqalar: () => ({ aloqalar: [], yuklanmoqda: false }) }));
vi.mock('../components/buyurtma/BuyurtmaRoyxati', () => ({ BuyurtmaRoyxati: () => null }));
vi.mock('../umumiy/ui/Toast', () => ({ toast }));
vi.mock('./TestSklad', () => ({ default: () => <div>SKLAD OYNASI</div> }));
vi.mock('./TestBirja', () => ({ default: () => null }));
vi.mock('./TestMaterialAlias', () => ({ default: () => null }));

import TestZayavka from './TestZayavka';
import WrapperLogistika from './WrapperLogistika';

const rol = (r: keyof typeof ROLE_PERMISSIONS) => { ctx.joriy = { ...ctx.joriy, permissions: [...ROLE_PERMISSIONS[r]] }; };
beforeEach(() => {
  Object.values(zay).forEach((f) => f.mockReset()); xarid.materialSora.mockReset(); sbOqi.mockReset(); toast.mockReset();
  zay.sbZayavkalarOl.mockResolvedValue({ qatorlar: [] });
  xarid.materialSora.mockResolvedValue({ ok: true, takror: false, javob: {} });
  sbOqi.mockResolvedValue({ ok: true, qatorlar: [{ nom: 'Sement M400', birlik: 'т', smeta_hajm: 50, hajm: 50 }] });
});
afterEach(cleanup);

describe('Yangi zayavka: har rol o\'z yo\'li bilan', () => {
  it.each(['prorab', 'taminotchi'] as const)('%s formasi rad etiladigan boshqaruvchi yo\'li emas, «Material kerak» yo\'li bilan ketadi', async (r) => {
    rol(r);
    const { container } = render(<MemoryRouter initialEntries={['/admin/logistika?obyekt=5']}><TestZayavka /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Yangi zayavka/ }));
    await waitFor(() => expect(container.ownerDocument.querySelector('datalist#zayavka-materiallar option')).toBeTruthy());
    expect(sbOqi.mock.calls[0][0].jadval).toBe(r === 'prorab' ? 't2_qator' : 't2_qator_holat');
    fireEvent.change(screen.getByPlaceholderText('M400 beton'), { target: { value: 'Sement M400' } });
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: /^\s*Yuborish/ }));
    await waitFor(() => expect(xarid.materialSora).toHaveBeenCalledWith(expect.objectContaining({ kompaniyaId: 17, obyektId: 5, nomi: 'Sement M400', miqdor: 7, birligi: 'т' })));
    expect(zay.sbZayavkaYoz).not.toHaveBeenCalled();
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('So‘rov yuborildi'), 'ok'));
  });
  it('omborchi: so\'rash huquqi yo\'q - tugma ko\'rinmaydi, kim so\'rashi aytiladi (?yarat=1 ham forma ochmaydi)', async () => {
    rol('omborchi');
    render(<MemoryRouter initialEntries={['/admin/logistika?yarat=1']}><TestZayavka /></MemoryRouter>);
    expect(await screen.findByText(/prorab yoki ta’minotchi beradi/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Yangi zayavka/ })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('boshqaruvchi - avvalgi yo\'l', async () => {
    ctx.joriy = { ...ctx.joriy, permissions: ['control.company.write', 'smeta.read', 'procurement.write'] };
    render(<MemoryRouter initialEntries={['/admin/logistika?obyekt=5']}><TestZayavka /></MemoryRouter>);
    zay.sbZayavkaYoz.mockResolvedValue({ ok: true });
    fireEvent.click(await screen.findByRole('button', { name: /Yangi zayavka/ }));
    await waitFor(() => expect(sbOqi).toHaveBeenCalled());
    fireEvent.change(screen.getByPlaceholderText('M400 beton'), { target: { value: 'Sement M400' } });
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: /^\s*Yuborish/ }));
    await waitFor(() => expect(zay.sbZayavkaYoz).toHaveBeenCalled());
    expect(xarid.materialSora).not.toHaveBeenCalled();
  });
});

describe('Ta\'minot va sklad: birinchi oyna', () => {
  it('omborchiga darhol sklad ochiladi', async () => { rol('omborchi'); render(<MemoryRouter><WrapperLogistika /></MemoryRouter>); expect(await screen.findByText('SKLAD OYNASI')).toBeTruthy(); });
  it.each(['taminotchi', 'prorab'] as const)('%s - avvalgidek zayavkalar', async (r) => { rol(r); render(<MemoryRouter><WrapperLogistika /></MemoryRouter>); expect(await screen.findByRole('button', { name: /Yangi zayavka/ })).toBeTruthy(); });
});
