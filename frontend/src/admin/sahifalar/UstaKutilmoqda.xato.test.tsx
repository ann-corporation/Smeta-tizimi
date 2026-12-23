import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({ sbUstaQaror: vi.fn(), sbUstaQoralamalarOl: vi.fn(), ustaXatoMatni: () => 'xato' }));
vi.mock('../../api/t2-usta', () => api);
vi.mock('../../api/t2-naryad', () => ({ naryadlarOl: vi.fn(async () => []) }));
vi.mock('../../api/t2-men', () => ({ kompaniyaAzolariOl: vi.fn(async () => [{ foydalanuvchi_id: 9, login: 'usta1', ism: 'Test Usta' }]) }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import { UstaKutilmoqda } from './UstaKutilmoqda';

const q = { id: 1, kompaniya_id: 17, obyekt_id: 5, qator_id: 301, sana: '2026-12-20', hajm: 3, izoh: null, foto_hujjat_id: 77, yozgan_actor_id: 9, holat: 'qoralama', qaror_izoh: null, created_at: '' };
const och = () => render(<MemoryRouter><UstaKutilmoqda kompaniyaId={17} obyektId={5} qatorlar={[{ id: 301, nom: 'Beton quyish', birlik: 'м3' }]} /></MemoryRouter>);
beforeEach(() => { api.sbUstaQoralamalarOl.mockReset(); });
afterEach(cleanup);

describe('prorab navbati: jim yo\'qolmaydi, kim va qanday suratligi ko\'rinadi', () => {
  it('server rad etsa «ochib bo\'lmadi» deyiladi va qayta urinish ishlaydi', async () => {
    api.sbUstaQoralamalarOl.mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    och();
    expect((await screen.findByRole('alert')).textContent).toMatch(/ochib bo‘lmadi/);
    api.sbUstaQoralamalarOl.mockResolvedValue({ ok: true, qatorlar: [q] });
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    expect(await screen.findByText('Beton quyish')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('usta ismi va suratning o\'zi (raqami emas)', async () => {
    api.sbUstaQoralamalarOl.mockResolvedValue({ ok: true, qatorlar: [q] });
    och();
    expect(await screen.findByText(/Test Usta/)).toBeTruthy();
    const rasm = screen.getByRole('img', { name: 'Ish surati' });
    expect(rasm.getAttribute('src')).toContain('id=77');
    expect(rasm.closest('a')!.getAttribute('href')).toContain('korish=1');
    expect(document.body.textContent).not.toContain('#77');
  });
});
