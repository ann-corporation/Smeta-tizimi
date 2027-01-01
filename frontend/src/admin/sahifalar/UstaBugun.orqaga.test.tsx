// @vitest-environment jsdom
/** Usta ekrani: «orqaga» yozilganni o'chirmaydi, telefonning orqaga tugmasi bir qadam qaytaradi, rad etilgan yozuvning haqiqiy sababi aytiladi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const sb = vi.hoisted(() => ({ sbOqi: vi.fn(), yangiOperationId: vi.fn() }));
const usta = vi.hoisted(() => ({ faktTogriYoz: vi.fn(), navbatYozuviniYubor: vi.fn(), sbUstaQoralamalarOl: vi.fn(), ustaNaryadlarOl: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 17, nom: 'Sinov MChJ', permissions: ['company.read', 'fakt.read', 'self.work.write'] }, superadmin: false }) }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: [{ id: 5, nom: 'Obyekt A' }], yuklanmoqda: false, xato: '' }) }));
vi.mock('../../api/supabase', () => sb);
vi.mock('../../api/t2-usta', () => usta);
vi.mock('../../api/t2-hr', () => ({ hrOyOl: vi.fn(), hrTabelSaqla: vi.fn(), hrXodimlarOl: vi.fn(), hrXato: () => 'xato' }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast }));
import UstaBugun from './UstaBugun';

let n = 0;
beforeEach(() => {
  [...Object.values(sb), ...Object.values(usta)].forEach((f) => f.mockReset()); toast.mockReset();
  n = 0; sb.yangiOperationId.mockImplementation(() => `op-${++n}`);
  sb.sbOqi.mockResolvedValue({ ok: true, qatorlar: [{ qator_id: 301, kod: '1.1', nom: 'Beton quyish', birlik: 'м3', smeta_hajm: 10, fakt_hajm: 2, qoldiq_hajm: 8 }] });
  usta.navbatYozuviniYubor.mockResolvedValue({ ok: true });
  usta.sbUstaQoralamalarOl.mockResolvedValue({ ok: true, qatorlar: [] });
  usta.ustaNaryadlarOl.mockResolvedValue([]);
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
});
afterEach(cleanup);

const ishgaOt = async () => {
  render(<UstaBugun />);
  fireEvent.click(await screen.findByRole('button', { name: /Obyekt A/ }));
  fireEvent.click(await screen.findByText('Beton quyish'));
};
const miqdor = () => (screen.getByLabelText('Miqdor') as HTMLInputElement).value;

describe('Usta «Bugun»: orqaga va rad', () => {
  it('telefonning «orqaga» tugmasi ro‘yxatga qaytaradi, yozilgan miqdor turadi', async () => {
    await ishgaOt();
    fireEvent.click(await screen.findByRole('button', { name: 'Ko‘paytirish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ko‘paytirish' }));
    expect(miqdor()).toBe('2');
    window.history.back();
    await waitFor(() => expect(screen.queryByLabelText('Miqdor')).toBeNull());
    fireEvent.click(await screen.findByText('Beton quyish'));
    expect(miqdor()).toBe('2');
  });

  it('yuborilgach qoralama o‘chadi: qayta ochilganda miqdor noldan', async () => {
    await ishgaOt();
    fireEvent.click(await screen.findByRole('button', { name: 'Ko‘paytirish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Yuborildi — prorab tasdiqlashini kutmoqda', 'ok'));
    fireEvent.click(await screen.findByText('Beton quyish'));
    expect(miqdor()).not.toBe('1');
  });

  it('server rad etsa «saqlab qo‘yildi» emas, sababi aytiladi', async () => {
    usta.navbatYozuviniYubor.mockResolvedValue({ ok: false, qayta: false, xato: 'Bu obyekt sizga biriktirilmagan.' });
    await ishgaOt();
    fireEvent.click(await screen.findByRole('button', { name: 'Ko‘paytirish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Yuborilmadi: Bu obyekt sizga biriktirilmagan.', 'danger'));
    expect(toast.mock.calls.some(([m]) => /Saqlab qo‘yildi/.test(String(m)))).toBe(false);
  });
});
