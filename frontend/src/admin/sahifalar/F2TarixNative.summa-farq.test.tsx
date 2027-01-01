import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { sinovUlagichOrnat } from '../../umumiy/ui/tasdiq-yadro';

/* Egasi 2026-12-31: summa hajm × narxga teng bo'lmasa tasdiqlovchi buni tasdiqdan OLDIN ikkala raqami bilan ko'radi, tasdiq esa o'tadi. */
const AKT = { id: 11, tur: 'f2', holat: 'qoralama', lifecycle_status: 'checked', versiya: 3, oy: '2026-09-01', raqam: '7', hujjat_jami: 500, yozilgan_jami: 500, qator_soni: 1, reestr_holat: 'mos', obyekt_id: 3 };
const m = vi.hoisted(() => ({ summa: 500, otkaz: vi.fn() }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 5, rol: 'boss', permissions: ['company.read', 'f2.read', 'f2.prepare', 'f2.approve', 'f2.cancel'] }, superadmin: false }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({ companyId: 5, isProvider: false, setObjectId: vi.fn() }) }));
vi.mock('../../api/supabase', () => ({
  sbT2AktReestrOl: async () => ({ ok: true, qatorlar: [AKT] }), sbT2ObyektlarOlKomp: async () => ({ ok: true, qatorlar: [{ id: 3, nom: 'Obyekt', kompaniya_id: 5 }] }),
  sbT2DaraxtOl: async () => ({ ok: true, qatorlar: [{ id: 21, ota_id: null, tur: 'mat', nom: 'Beton', birlik: 'm3', hajm: 5, narx: 10, summa: 50, kat: 'МАТ', tartib: 1 }] }),
  sbOqi: async (p: { jadval: string }) => ({ ok: true, toliq: true, qatorlar: p.jadval === 't2_akt_qator' ? [{ id: 1, akt_id: 11, qator_id: 21, certified_quantity: 2, certified_unit_price: 10, certified_amount: m.summa, raw_snapshot: null }]
    : p.jadval === 't2_akt' ? [{ id: 11, versiya: 3, lifecycle_status: 'checked' }]
    : p.jadval === 't2_kompaniya' ? [{ id: 5, f2_tasdiq_rejimi: 'korporativ' }] : p.jadval === 't2_qator_holat' ? [{ qator_id: 21, nom: 'Beton', f2_hajm: 0, fakt_hajm: 5, smeta_hajm: 5, fakt_manbasi: 'DIRECT' }] : [] }),
  yangiOperationId: () => '00000000-0000-4000-8000-000000000001',
}));
vi.mock('../../api/t2-akt-lifecycle', () => ({ t2AktLifecycleTransition: m.otkaz }));
vi.mock('../../api/t2-narx', () => ({ sbT2F2TafsilotOl: async () => ({ ok: true, qatorlar: [] }) }));
vi.mock('../../lib/f2-manba', () => ({ f2ImportAktlari: async () => new Set<number>(), f2ImportQilinganmi: async () => false }));
import { F2TarixNative } from './F2TarixNative';

let sorov: string[] = [];
beforeEach(() => { sorov = []; m.otkaz.mockReset(); m.otkaz.mockResolvedValue({ ok: true, version: 4 }); sinovUlagichOrnat({ tasdiq: (x) => { sorov.push(x); return true; } }); });
afterEach(() => { cleanup(); sinovUlagichOrnat(null); });
const chiz = () => render(<MemoryRouter initialEntries={['/admin/f2-tarix?obyekt=3&akt=11']}><F2TarixNative /></MemoryRouter>);
const FARQ = /«Beton» \(№21\): hujjatda 500,00, hajm × narx 20,00, farq 480,00/;

describe('F2 tasdiqlash: summa hajm × narxdan farq qiladi', () => {
  it('hujjat ostida ham, tasdiq oynasida ham ikkala raqam va farq; tasdiqlash o‘tadi', async () => {
    m.summa = 500; chiz();
    expect((await screen.findByTestId('tasdiq-sabab-summa_farq')).textContent).toMatch(FARQ);
    const b = screen.getByRole('button', { name: /^Tasdiqlash/ }) as HTMLButtonElement; expect(b.disabled).toBe(false); fireEvent.click(b);
    await waitFor(() => expect(m.otkaz).toHaveBeenCalledWith(expect.objectContaining({ aktId: 11, toStatus: 'approved', expectedVersion: 3 })));
    expect(sorov).toHaveLength(1); expect(sorov[0]).toMatch(FARQ);
  });
  it('yaxlitlash farqi (20,9) aytilmaydi', async () => {
    m.summa = 20.9; chiz();
    const b = await screen.findByRole('button', { name: /^Tasdiqlash/ }); fireEvent.click(b); await waitFor(() => expect(m.otkaz).toHaveBeenCalled());
    expect(screen.queryByTestId('tasdiq-sabab-summa_farq')).toBeNull(); expect(sorov[0]).not.toContain('teng emas');
  });
});
