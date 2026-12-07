// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { Karta } from '../../lib/kutilmoqda/kutilmoqda';

const oqildi = vi.fn(async (_idlar: number[]) => ({ ok: true, natija: {} }));
const ol = vi.fn();
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 7 } }) }));
vi.mock('../../api/t2-kutilmoqda', () => ({ kutilmoqdaOl: (...a: unknown[]) => ol(...a), kartaOqildi: (i: number[]) => oqildi(i) }));
vi.mock('../../umumiy/ui/Sahifa', () => ({ Sahifa: ({ sarlavha, children }: { sarlavha: string; children: React.ReactNode }) => <div><h1>{sarlavha}</h1>{children}</div> }));
import Kutilmoqda from './Kutilmoqda';

const karta = (o: Partial<Karta>): Karta => ({ tur: 'javob', manba_jadval: 't2_xat', manba_id: 1, obyekt_id: null, sarlavha: 'Talabnoma', kimdan: 'Texnadzor', muddat: '2026-12-08', holat: 'yuborildi', amallar: ['ochish', 'javob'], summa: null, yaratilgan: '2026-12-01', kechikkan: false, oqilmagan: false, bildirishnoma_idlar: [], ...o });
const Joy = () => <div data-testid="joy">{useLocation().pathname + useLocation().search}</div>;
const chiz = () => render(<MemoryRouter initialEntries={['/admin/kutilmoqda']}><Routes><Route path="/admin/kutilmoqda" element={<Kutilmoqda />} /><Route path="*" element={<Joy />} /></Routes></MemoryRouter>);

describe('Kutilmoqda sahifasi', () => {
  beforeEach(() => { ol.mockReset(); oqildi.mockClear(); });
  afterEach(cleanup);

  it('bo‘sh bo‘lsa «Hammasi tayyor»', async () => {
    ol.mockResolvedValue({ ok: true, natija: { qatorlar: [], jami: 0, oqilmagan: 0 } });
    chiz();
    expect(await screen.findByTestId('kutilmoqda-bosh')).toBeTruthy();
  });

  it('kartalar, o‘qilmagan soni va tur filtri; tugma mavjud oqimga o‘tkazadi va o‘qildi belgisini yuboradi', async () => {
    ol.mockResolvedValue({ ok: true, natija: { jami: 2, oqilmagan: 1, qatorlar: [
      karta({ tur: 'imzo', manba_jadval: 't2_tomon_taqdim', manba_id: 5, sarlavha: 'AOSR-14', amallar: ['ochish', 'tasdiqlash', 'rad', 'izoh'], oqilmagan: true, bildirishnoma_idlar: [3, 4] }),
      karta({}),
    ] } });
    chiz();
    expect(await screen.findAllByTestId('kutilmoqda-karta')).toHaveLength(2);
    expect(screen.getByTestId('oqilmagan-soni').textContent).toContain('1');
    expect(screen.getAllByTestId('yangi-belgi')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Javob · 1/ }));
    expect(screen.getAllByTestId('kutilmoqda-karta')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Hammasi/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(screen.getByTestId('joy').textContent).toBe('/admin/taqdimlar?id=5'));
    expect(oqildi).toHaveBeenCalledWith([3, 4]);
  });

  it('o‘qilgan karta ochilganda qayta belgilanmaydi', async () => {
    ol.mockResolvedValue({ ok: true, natija: { jami: 1, oqilmagan: 0, qatorlar: [karta({})] } });
    chiz();
    fireEvent.click(await screen.findByRole('button', { name: 'Javob berish' }));
    await waitFor(() => expect(screen.getByTestId('joy').textContent).toBe('/admin/hujjat-aylanish?xat=1'));
    expect(oqildi).not.toHaveBeenCalled();
  });

  it('xato holatida xabar va «Qayta urinish»', async () => {
    ol.mockResolvedValueOnce({ ok: false, error: 'Server xatosi' }).mockResolvedValueOnce({ ok: true, natija: { qatorlar: [], jami: 0, oqilmagan: 0 } });
    chiz();
    expect((await screen.findByRole('alert')).textContent).toContain('Server xatosi');
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByTestId('kutilmoqda-bosh')).toBeTruthy();
  });
});
