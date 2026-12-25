/** Qulflangan/yuborilgan Ф-2 ni F2 tarixida ko'rish BEPUL: token yo'q, fayl yo'q; yuklab olish yo'li o'zgarmagan. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const h = vi.hoisted(() => ({ soravlar: [] as Array<Record<string, unknown>>, yukla: vi.fn(), token: vi.fn() }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 5, rol: 'pto', permissions: ['company.read', 'f2.read'] }, superadmin: false }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({ companyId: 5, isProvider: false, setObjectId: vi.fn() }) }));
const AKT = { id: 11, tur: 'f2', holat: 'tasdiqlangan', lifecycle_status: 'approved', oy: '2026-09-01', raqam: '7', hujjat_jami: 100, yozilgan_jami: 100, qator_soni: 1, reestr_holat: 'mos', obyekt_id: 3 };
vi.mock('../../api/supabase', () => ({
  sbT2AktReestrOl: async () => ({ ok: true, qatorlar: [AKT] }),
  sbT2ObyektlarOlKomp: async () => ({ ok: true, qatorlar: [{ id: 3, nom: 'Obyekt', kompaniya_id: 5 }] }),
  sbT2DaraxtOl: async () => ({ ok: true, qatorlar: [] }),
  sbOqi: async () => ({ ok: true, qatorlar: [{ id: 5, f2_tasdiq_rejimi: 'shaxsiy' }] }),
  yangiOperationId: () => 'op',
}));
vi.mock('../../api/t2-narx', () => ({ sbT2F2TafsilotOl: async () => ({ ok: true, qatorlar: [{ akt_id: 11, akt_qator_id: 1, qator_id: 2, nom: 'Sun ish', birlik: 'm3', hajm: 1, narx: 100, summa: 100, kat: 'ish', qator_tur: 'bosh' }] }) }));
vi.mock('../../lib/f2-manba', () => ({ f2ImportAktlari: async () => new Set<number>(), f2ImportQilinganmi: async () => false }));
vi.mock('../../lib/eksport', async (asl) => ({ ...(await asl<object>()), downloadBlob: h.yukla }));
vi.mock('../../api/t2-token', async (asl) => ({ ...(await asl<object>()), tokenBilan: h.token }));
vi.mock('../../api/vaqtli-fetch', async (asl) => ({
  ...(await asl<object>()),
  vaqtliOqish: async (yol: string, init: RequestInit) => {
    if (yol !== '/api/hujjat-yarat') return Response.json({ ok: false });
    const b = JSON.parse(String(init.body)) as Record<string, unknown>;
    h.soravlar.push(b);
    return Response.json({ ok: true, narx_token: 4, bepul: false, varaqlar: [{ nom: 'Ф-2', raqamQatori: null, ustunlar: [{ c: 0, kenglik: 20 }],
      qatorlar: [{ r: 1, turi: 'sarlavha', kataklar: [{ c: 0, matn: 'SUN-HUJJAT', span: 1 }] }] }] });
  },
}));
import { F2TarixNative } from './F2TarixNative';

afterEach(() => { cleanup(); h.soravlar.length = 0; h.yukla.mockClear(); h.token.mockClear(); });

describe('F2 tarixi — tasdiqlangan aktni bepul ko‘rish', () => {
  it('faqat `korinish` so‘rovi ketadi: token ham, fayl ham yo‘q; belgi bor', async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/admin/f2-tarix?obyekt=3&akt=11']}><F2TarixNative /></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByTestId('f2-ekranda-korish'));
    expect((await screen.findByTestId('bepul-korish')).textContent).toContain('SUN-HUJJAT');
    expect(screen.getByTestId('bepul-korish-belgi').textContent).toContain('QURAI');
    expect(screen.queryByTestId('f2-narx-tasdiq')).toBeNull();
    await waitFor(() => expect(h.soravlar).toHaveLength(1));
    expect(h.soravlar[0]).toMatchObject({ amal: 'korinish', tur: 'f2', kompaniya_id: 5, obyekt_id: 3, akt_id: 11 });
    expect(h.yukla).not.toHaveBeenCalled();
    expect(h.token).not.toHaveBeenCalled();
  });
});
