// PTO oylik yo'lidagi boshi berk joylar: ruxsatlar haqiqiy ROLE_PERMISSIONS dan olinadi (qo'lda ko'chirilmagan). Sintetik ma'lumot.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ROLE_PERMISSIONS, type CompanyMembershipRole } from '../../lib/company-authorization/effective-authorization';

const m = vi.hoisted(() => ({
  joriy: null as { rol: string; permissions?: string[] } | null, tayin: vi.fn(), azolar: vi.fn(), obyektlar: vi.fn(), aloqalar: vi.fn(), f3: vi.fn(), akt: vi.fn(), davom: vi.fn(),
  ws: { companyId: 7, scope: { objectId: 5 as number | null }, objects: [{ id: 5, jami: 1000, narxsiz: 0 }], scopeSearch: () => '?obyekt=5&davr=2026-11' },
}));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: m.joriy, joriyId: 7, superadmin: false }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => m.ws }));
vi.mock('../../api/t2-men', () => ({ azolikRuxsatlariOl: m.azolar }));
vi.mock('../../api/t2-tomon', () => ({ nazoratTayinlarOl: m.tayin, zakazchikObyektlarOl: m.obyektlar, aloqalarOl: m.aloqalar, nazoratTayinBekor: vi.fn(), nazoratTayinla: vi.fn(), vakolatBekor: vi.fn(), vakolatBer: vi.fn() }));
vi.mock('../../api/supabase', () => ({ sbT2AktReestrOl: m.akt, yozAmali: vi.fn() }));
vi.mock('../../api/t2-f2-davom', () => ({ f2DavomRoyxatOl: m.davom }));
vi.mock('../../lib/pto-markazi/forma3-holat', () => ({ forma3OyHolati: m.f3 }));

import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import NazoratTayinlash from '../zakazchik/NazoratTayinlash';
import { ZanjirChizigi } from '../components/ZanjirChizigi';
import { qadamMalumotKeshTozala } from '../../lib/pto-markazi/useQadamMalumot';
import { AktRekvizit } from './AktRekvizit';

const rol = (r: CompanyMembershipRole) => { m.joriy = { rol: r, permissions: [...ROLE_PERMISSIONS[r]] }; };
const Korsat = ({ kod }: { kod: string }) => <i data-testid="r">{String(useRuxsat(kod))}</i>;
beforeEach(() => {
  rol('pto'); m.ws.scope.objectId = 5;
  m.tayin.mockResolvedValue({ ok: true, natija: { bergan: [], xodimlar: [{ id: 1, foydalanuvchi_id: 4, ism: 'Sinov nazoratchi', obyekt_nom: 'Sinov obyekt' }] } });
  m.azolar.mockResolvedValue({ azolar: [] }); m.obyektlar.mockResolvedValue({ ok: true, natija: [] }); m.aloqalar.mockResolvedValue({ ok: true, natija: [] });
  m.akt.mockResolvedValue({ ok: true, qatorlar: [] }); m.davom.mockResolvedValue({ ok: true, qatorlar: [] }); m.f3.mockResolvedValue(null);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); qadamMalumotKeshTozala(); });

describe('useRuxsat: ekran server bilan bir xil', () => {
  it.each([['pto', 'financial.write', false], ['pto', 'financial.read', false], ['pto', 'company.member.manage', false], ['pto', 'f2.prepare', true], ['pto', 'fakt.write', true],
    ['bugalter', 'financial.write', true]] as const)('%s: %s = %s', (r, kod, kutilgan) => {
    rol(r); render(<Korsat kod={kod} />);
    expect(screen.getByTestId('r').textContent).toBe(String(kutilgan));
  });
  it('ruxsatlar ro‘yxati kelmagan (eski server): ekran avvalgidek ochiq, qaror serverda', () => {
    m.joriy = { rol: 'pto' }; render(<Korsat kod="financial.write" />);
    expect(screen.getByTestId('r').textContent).toBe('true');
  });
});

describe('Buyurtmachi sahifasi: texnik nazorat', () => {
  it('PTO kim tayinlanganini ko‘radi; 403 beradigan so‘rov ketmaydi, ishlamaydigan tugma yo‘q', async () => {
    render(<NazoratTayinlash kompaniyaId={7} />);
    expect(await screen.findByText('Sinov nazoratchi')).toBeTruthy();
    expect(screen.getByTestId('nazorat-korish')).toBeTruthy();
    expect(m.azolar).not.toHaveBeenCalled();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
  it('direktor avvalgidek tayinlaydi', async () => {
    rol('boss'); render(<NazoratTayinlash kompaniyaId={7} />);
    await waitFor(() => expect(m.azolar).toHaveBeenCalledWith(7));
    expect(screen.getByTestId('nazorat-xodim')).toBeTruthy();
    expect(screen.queryByTestId('nazorat-korish')).toBeNull();
  });
});

describe('Zanjir: to‘lov qadami', () => {
  it.each([5, null])('PTO uchun moliya sahifasiga havola emas (403 edi), kimning ishi ekani yozilgan; obyekt %s', (id) => {
    m.ws.scope.objectId = id; render(<MemoryRouter><ZanjirChizigi /></MemoryRouter>);
    const q = screen.getByTestId('zanjir-qadam-tolov');
    expect(q.tagName).not.toBe('A'); expect(q.textContent).toContain('Buxgalter ishi');
  });
  it('buxgalterda havola', () => {
    rol('bugalter'); render(<MemoryRouter><ZanjirChizigi /></MemoryRouter>);
    expect(screen.getByTestId('zanjir-qadam-tolov').getAttribute('href')).toContain('/admin/moliya');
  });
});

describe('Akt rekviziti', () => {
  it('{ ok: true } xolos javob PTO sahifasini ham yiqitmaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) })));
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AktRekvizit kompaniyaId={7} aktId={5} /></QueryClientProvider>);
    fireEvent.click(screen.getByTestId('akt-rekvizit-tugma'));
    expect(await screen.findByTestId('akt-rekvizit-xato')).toBeTruthy();
  });
});
