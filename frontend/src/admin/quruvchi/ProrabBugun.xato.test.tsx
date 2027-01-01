import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProrabBugun } from './ProrabBugun';

const m = vi.hoisted(() => ({ yubor: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 1, permissions: ['fakt.write'] } }) }));
vi.mock('../../api/t2-quruvchi', () => ({ bugunManbaOl: async () => null }));
vi.mock('../../api/t2-ish-jurnali', () => ({ faktOl: async () => ({ ok: true, qatorlar: [] }) }));
vi.mock('../../api/t2-texnika-hujjat', () => ({ texnikaMalumotOl: async () => ({ ok: false, error: 'x' }) }));
vi.mock('../../api/t2-usta', () => ({ faktTogriYoz: m.yubor, navbatYozuviniYubor: vi.fn(), vaqtinchalikXato: () => false }));
vi.mock('./ProrabAvval', () => ({ ProrabAvval: () => null }));
/* Server qoldig'i kechikadi: yozilgandan keyin ham 40 qaytadi. */
vi.mock('../../lib/usta/bugungi-ishlar', () => ({ bugungiIshlarManbasi: async () => ({ ok: true, naryad: [], qatorlar: [{ qator_id: 22, kod: 'BL-1', nom: 'Beton quyish', birlik: 'm3', smeta_hajm: 100, fakt_hajm: 60, qoldiq_hajm: 40 }] }) }));
vi.mock('../../lib/oylik-hujjat/m29', () => ({ m29KirishOl: vi.fn() }));
vi.mock('../sahifalar/fakt-manba/useFaktManba', () => ({ useFaktManba: () => ({ holat: { t: 'bor' }, qaytaYukla: () => {} }) }));

afterEach(() => { cleanup(); m.yubor.mockReset(); localStorage.clear(); });

describe('ProrabBugun — saqlash xatosi va qoldiq', () => {
  it('manbasiz saqlash: sabab shu kartada, tanlovga fokus; tanlov eslab qolinadi va qoldiq darhol kamayadi', async () => {
    m.yubor.mockResolvedValue({ ok: true });
    render(<MemoryRouter><ProrabBugun kompaniyaId={1} obyektId={8} obyektNom="Sinov obyekt" bugun="2026-12-26" /></MemoryRouter>);
    const tugma = await screen.findByRole('button', { name: 'Beton quyish: qoldiqning 25%' });
    expect(tugma.textContent).toContain('10');
    fireEvent.click(tugma);
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    const karta = screen.getByTestId('bugun-ish');
    expect(within(karta).getByRole('alert').textContent).toContain('manbasini tanlang');
    await waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('radio'));
    expect(m.yubor).not.toHaveBeenCalled();
    fireEvent.click(within(karta).getAllByRole('radio')[0]);
    expect(localStorage.getItem('qurai:fakt-manba')).toContain('manba');
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await screen.findByText('Fakt yozildi.');
    await waitFor(() => expect(screen.getByTestId('bugun-qoldiq').textContent).toContain('30'));
  });
});
