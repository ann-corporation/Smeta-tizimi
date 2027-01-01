import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ permissions: undefined as string[] | undefined, superadmin: false, loyiha: vi.fn(), akt: vi.fn(), hujjat: vi.fn() }));
vi.mock('./KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriyId: 17, globalRejim: false, yuklanmoqda: false, superadmin: m.superadmin, joriy: { id: 17, permissions: m.permissions } }) }));
vi.mock('../../api/t2-loyiha', () => ({ sbT2LoyihalarOl: m.loyiha }));
vi.mock('../../api/supabase', () => ({ sbT2ObyektlarOlKomp: async () => ({ ok: true, qatorlar: [{ id: 127, kompaniya_id: 17, loyiha_id: 1, nom: 'Sinov obyekt' }] }), sbT2AktReestrOl: m.akt }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatRoyxatOl: m.hujjat }));
const { PTOWorkspaceProvider, usePTOWorkspace } = await import('./PTOWorkspaceContext');

let api: ReturnType<typeof usePTOWorkspace>;
const Probe = () => { api = usePTOWorkspace(); return null; };
const och = () => render(<MemoryRouter initialEntries={['/admin/logistika?obyekt=127']}><PTOWorkspaceProvider><Probe /></PTOWorkspaceProvider></MemoryRouter>);
beforeEach(() => { m.superadmin = false; m.loyiha.mockReset().mockResolvedValue({ ok: false, error: 'RAD' }); m.akt.mockReset().mockResolvedValue({ ok: false, error: 'RAD' }); m.hujjat.mockReset().mockResolvedValue({ documents: [] }); });
afterEach(cleanup);

describe('ish doirasi: huquqi yo‘q ro‘yxat so‘ralmaydi', () => {
  it('omborchi: loyiha va F-2 so‘ralmaydi, obyekt tanlanadi, xato chiqmaydi', async () => {
    m.permissions = ['company.read', 'object.read', 'document.read', 'warehouse.read']; och();
    await waitFor(() => expect(m.hujjat).toHaveBeenCalled());
    await waitFor(() => expect(api.objects).toHaveLength(1));
    expect(api.scope.objectId).toBe(127); expect(api.error).toBeNull();
    expect(m.loyiha).not.toHaveBeenCalled(); expect(m.akt).not.toHaveBeenCalled();
  });
  it('buxgalter loyihani moliya huquqi bilan o‘qiydi', async () => {
    m.permissions = ['object.read', 'financial.read']; m.loyiha.mockResolvedValue({ ok: true, qatorlar: [] }); och();
    await waitFor(() => expect(api.objects).toHaveLength(1));
    expect(m.loyiha).toHaveBeenCalledWith(17); expect(m.hujjat).not.toHaveBeenCalled(); expect(api.error).toBeNull();
  });
  it('huquqi bor odamda haqiqiy xato yashirilmaydi; ro‘yxat kelmagan (eski server) holatda ham so‘raladi', async () => {
    for (const p of [['object.read', 'project.read', 'f2.read'], undefined]) { m.permissions = p; och(); await waitFor(() => expect(api.error).toBe('RAD')); cleanup(); }
    expect(m.loyiha).toHaveBeenCalledTimes(2);
  });
});
