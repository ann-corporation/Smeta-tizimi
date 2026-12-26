import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ProrabBugun } from './ProrabBugun';

const m = vi.hoisted(() => ({ yubor: vi.fn(), ishlar: vi.fn(), m29: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 1, permissions: ['fakt.write'] } }) }));
vi.mock('../../api/t2-quruvchi', () => ({ bugunManbaOl: async () => null }));
vi.mock('../../api/t2-ish-jurnali', () => ({ faktOl: async () => ({ ok: true, qatorlar: [] }) }));
vi.mock('../../api/t2-texnika-hujjat', () => ({ texnikaMalumotOl: async () => ({ ok: false, error: 'x' }) }));
vi.mock('../../api/t2-usta', () => ({ faktTogriYoz: m.yubor, navbatYozuviniYubor: vi.fn() }));
vi.mock('../../lib/usta/bugungi-ishlar', () => ({ bugungiIshlarManbasi: m.ishlar }));
vi.mock('../../lib/oylik-hujjat/m29', () => ({ m29KirishOl: m.m29 }));
vi.mock('../sahifalar/fakt-manba/useFaktManba', () => ({ useFaktManba: () => ({ holat: { t: 'yoq', sabab: '' }, qaytaYukla: () => {} }) }));

afterEach(() => { cleanup(); m.yubor.mockReset(); m.ishlar.mockReset(); m.m29.mockReset(); });

describe('ProrabBugun', () => {
  it('50% bir bosishda qoldiqdan hajm to‘ldiradi va fakt navbat orqali yuboriladi', async () => {
    m.ishlar.mockResolvedValue({ ok: true, naryad: [], qatorlar: [{ qator_id: 22, kod: 'BL-1', nom: 'Beton quyish', birlik: 'm3', smeta_hajm: 100, fakt_hajm: 60, qoldiq_hajm: 40 }] });
    m.yubor.mockResolvedValue({ ok: true });
    render(<ProrabBugun kompaniyaId={1} obyektId={8} obyektNom="Sinov obyekt" bugun="2026-12-26" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Beton quyish: qoldiqning 50%' }));
    expect((screen.getByLabelText('Beton quyish: bajarilgan hajm') as HTMLInputElement).value).toBe('20');
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(m.yubor).toHaveBeenCalledWith(expect.objectContaining({ obyektId: 8, payload: expect.objectContaining({ qatorlar: [{ qator_id: 22, hajm: 20 }] }) })));
    await screen.findByText('Fakt yozildi.');
  });
  it('smeta o‘qilmasa sabab va qayta urinish ko‘rinadi', async () => {
    m.ishlar.mockResolvedValue({ ok: false, naryad: [], qatorlar: [] });
    render(<ProrabBugun kompaniyaId={1} obyektId={8} obyektNom="Sinov obyekt" bugun="2026-12-26" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Smeta ishlari o‘qilmadi');
  });
});
