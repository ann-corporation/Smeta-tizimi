// @vitest-environment jsdom
/** To'lov muddati, «Tizim topdi» server yopishlari, o'zbekcha hisob varaqasi. Sintetik ma'lumot. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderHook, act } from '@testing-library/react';

const api = vi.hoisted(() => ({
  buxTolovMuddatOl: vi.fn(), buxTolovMuddatYoz: vi.fn(), buxTopilmaYopiqOl: vi.fn(), buxTopilmaYopish: vi.fn(),
}));
vi.mock('../../api/t2-bux-hisob', () => api);

import { TolovMuddatlari } from './TolovMuddatlari';
import { useYopilganlar } from '../../components/rahbar-panel/useYopilganlar';
import { yopilganlarOl, yopilganlarYoz } from '../../lib/buxgalteriya/topilma';

const qarz = { provodka_id: 11, manba_tur: 'qarz_ish', kontragent: 'Sinov MCHJ', sana: '2026-12-01', muddat: null, summa: 500, hafta: false };

beforeEach(() => { localStorage.clear(); Object.values(api).forEach((f) => f.mockReset()); window.history.replaceState({}, '', '/'); });
afterEach(cleanup);

describe('to‘lov muddatlari', () => {
  it('server funksiyasi yo‘q bo‘lsa sabab yoziladi, 0 emas', async () => {
    api.buxTolovMuddatOl.mockResolvedValue({ ok: false, error: 'x' });
    render(<TolovMuddatlari kid={1} versiya={0} />);
    expect(await screen.findByText('to‘lov muddatlari manbasi hali yoqilmagan')).toBeTruthy();
  });

  it('sana kiritilib saqlanadi', async () => {
    api.buxTolovMuddatOl.mockResolvedValue({ ok: true, natija: { muddatli_soni: 0, muddatsiz_soni: 1, hafta_summa: null, royxat: [qarz] } });
    api.buxTolovMuddatYoz.mockResolvedValue({ ok: true });
    render(<TolovMuddatlari kid={1} versiya={0} />);
    const input = await screen.findByLabelText('To‘lov muddati', { selector: 'input' });
    fireEvent.change(input, { target: { value: '2026-12-30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash', hidden: true }));
    await waitFor(() => expect(api.buxTolovMuddatYoz).toHaveBeenCalledWith(expect.objectContaining({ kompaniyaId: 1, provodkaId: 11, muddat: '2026-12-30' })));
  });

  it('?muddat=7 faqat shu haftadagilarni ko‘rsatadi', async () => {
    window.history.replaceState({}, '', '/?muddat=7');
    api.buxTolovMuddatOl.mockResolvedValue({ ok: true, natija: { muddatli_soni: 1, muddatsiz_soni: 1, hafta_summa: 700, royxat: [qarz, { ...qarz, provodka_id: 12, muddat: '2026-12-28', hafta: true }] } });
    render(<TolovMuddatlari kid={1} versiya={0} />);
    await waitFor(() => expect(screen.getAllByTestId('muddat-qator')).toHaveLength(1));
  });
});

describe('«Tizim topdi» yopishlari', () => {
  it('brauzerdagi yopishlar bir marta serverga ko‘chadi', async () => {
    yopilganlarYoz(1, { a: { sabab: 'avans', imzo: 'i', vaqt: '2026-12-01T00:00:00Z' } });
    api.buxTopilmaYopiqOl
      .mockResolvedValueOnce({ ok: true, natija: { qatorlar: [] } })
      .mockResolvedValue({ ok: true, natija: { qatorlar: [{ kalit: 'a', imzo: 'i', sabab: 'avans', kim: 'Buxgalter', vaqt: '2026-12-02T00:00:00Z' }] } });
    api.buxTopilmaYopish.mockResolvedValue({ ok: true });
    const h = renderHook(() => useYopilganlar(1));
    await waitFor(() => expect(h.result.current.yopilgan.a?.kim).toBe('Buxgalter'));
    expect(api.buxTopilmaYopish).toHaveBeenCalledTimes(1);
    expect(yopilganlarOl(1)).toEqual({});

    await act(() => h.result.current.qaytar('a'));
    expect(api.buxTopilmaYopish).toHaveBeenLastCalledWith(expect.objectContaining({ kalit: 'a', sabab: null }));
    expect(h.result.current.yopilgan.a).toBeUndefined();
  });

  it('server yo‘q bo‘lsa brauzerda saqlanadi', async () => {
    api.buxTopilmaYopiqOl.mockResolvedValue({ ok: false, error: 'x' });
    const h = renderHook(() => useYopilganlar(2));
    await act(async () => { await h.result.current.yopSaqla({ id: 'b', imzo: 'i' } as never, 'sabab'); });
    expect(h.result.current.serverda).toBe(false);
    expect(yopilganlarOl(2).b.sabab).toBe('sabab');
    expect(api.buxTopilmaYopish).not.toHaveBeenCalled();
  });
});
