import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ buxOsvOl: vi.fn(), buxJurnalOl: vi.fn(), buxSverkaOl: vi.fn() }));
vi.mock('../../api/t2-bux-hisob', async (asl) => ({ ...(await asl<Record<string, unknown>>()), ...api }));

import { TekshiruvOldi } from './TekshiruvOldi';

const davr = { dan: '2026-01-01', gacha: '2026-12-31' };
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('Tekshiruv oldi paneli', () => {
  it('manfiy bank qoldig‘i ko‘rsatiladi va tuzatish joyiga olib boradi', async () => {
    api.buxOsvOl.mockResolvedValue({ ok: true, natija: { qatorlar: [{ kod: '5110', tur: 'aktiv', yopilish: -5, nom_uz: 'Bank' }], jami_dt: 0, jami_kt: 0 } });
    api.buxJurnalOl.mockResolvedValue({ ok: true, natija: { qatorlar: [], jami: 0, limit: 500 } });
    const och = vi.fn();
    render(<MemoryRouter><TekshiruvOldi kid={1} davr={davr as never} versiya={0} onOch={och} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Kartochkani ochish/ }));
    expect(och).toHaveBeenCalledWith({ tab: 'kartochka', hisob: '5110' });
  });
  it('server {ok:true} bersa ham (natijasiz) «topilmadi» demaydi', async () => {
    api.buxOsvOl.mockResolvedValue({ ok: true, natija: {} });
    api.buxJurnalOl.mockResolvedValue({ ok: true, natija: {} });
    render(<MemoryRouter><TekshiruvOldi kid={1} davr={davr as never} versiya={0} onOch={vi.fn()} /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('tekshiruv-bosh').textContent).toMatch(/5 ta bandni tekshirib bo‘lmadi/));
    expect(screen.queryByText('Topilmadi')).toBeNull();
  });
});
