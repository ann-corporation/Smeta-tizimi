import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ saqla: vi.fn(async () => ({ ok: true, documentId: 1, takror: false })) }));
vi.mock('../../api/t2-asl-fayl', () => ({ aslFaylSaqla: m.saqla }));
import { EsfKiruvchiImport } from './EsfKiruvchiImport';
beforeEach(() => m.saqla.mockClear());

const esf = (vatSum: string) => JSON.stringify({
  FacturaDoc: { FacturaNo: 'ESF-77', FacturaDate: '05.12.2026' }, ContractDoc: { ContractNo: 'K-1', ContractDate: '2026-01-10' },
  SellerTin: '301234567', BuyerTin: '207654321', Seller: { Name: 'Sinov yetkazuvchi' },
  ProductList: { Products: [{ OrdNo: 1, Name: 'Sement', Count: 10, Summa: 100, DeliverySum: 1000, VatRate: 12, VatSum: vatSum, DeliverySumWithVat: 1000 + Number(vatSum) }] },
});
const yukla = (matn: string) => {
  const input = screen.getByLabelText(/Kiruvchi ESF JSON/) as HTMLInputElement;
  const f = new File([matn], 'esf.json', { type: 'application/json' });
  Object.defineProperty(f, 'text', { value: () => Promise.resolve(matn) });
  fireEvent.change(input, { target: { files: [f] } });
};

describe('EsfKiruvchiImport', () => {
  it('to‘g‘ri ESF: raqam va sana taklif qilinadi, summa solishtiriladi', async () => {
    const onTaklif = vi.fn();
    render(<EsfKiruvchiImport kompaniyaId={9} xarid={{ inn: '301 234 567', asos: 1000, nds: 100 }} onTaklif={onTaklif} />);
    yukla(esf('120'));
    await waitFor(() => expect(onTaklif).toHaveBeenCalledWith({ raqam: 'ESF-77', sana: '2026-12-05' }));
    expect(screen.getByRole('status').textContent).toMatch(/Sinov yetkazuvchi/);
    const items = screen.getAllByRole('listitem').map((x) => x.textContent);
    expect(m.saqla).toHaveBeenCalledWith(expect.any(File), { kompaniyaId: 9, turi: 'asl_boshqa' });
    expect(items[0]).toMatch(/mos$/); expect(items[1]).toMatch(/mos$/); expect(items[2]).toMatch(/mos emas/);
  });
  it('arifmetikasi buzilgan ESF — hech narsa to‘ldirilmaydi', async () => {
    const onTaklif = vi.fn();
    render(<EsfKiruvchiImport kompaniyaId={9} xarid={{ inn: null, asos: null, nds: null }} onTaklif={onTaklif} />);
    yukla(esf('130'));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(onTaklif).not.toHaveBeenCalled();
    expect(m.saqla).not.toHaveBeenCalled();
  });
  it('JSON emas — xabar', async () => {
    const onTaklif = vi.fn();
    render(<EsfKiruvchiImport kompaniyaId={9} xarid={{ inn: null, asos: null, nds: null }} onTaklif={onTaklif} />);
    yukla('salom');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/JSON/));
    expect(onTaklif).not.toHaveBeenCalled();
  });
});
