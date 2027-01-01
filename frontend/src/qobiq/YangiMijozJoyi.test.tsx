/** Yangi mijoz /q/bosh ga tushadi: birinchi qadamlar va ushlangan bonus aynan shu yerda, telefon va kompyuterda bitta joyda. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ROLE_PERMISSIONS } from '../lib/company-authorization/effective-authorization';

const S = vi.hoisted(() => ({ mobil: false, direktor: true, superadmin: false, holat: vi.fn(), permissions: [] as string[] }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: false, superadmin: S.superadmin, foydalanuvchi: { id: 1 }, joriy: { id: 5, rol: 'boss', is_director: S.direktor, permissions: S.permissions } }) }));
vi.mock('./useNavKontekst', () => ({ useNavKontekst: () => ({ superadmin: S.superadmin, rol: 'boss', permissions: S.permissions }) }));
vi.mock('./useKutilmoqda', () => ({ useKutilmoqda: () => ({ data: { jami: 0, oqilmagan: 0, qatorlar: [] }, isPending: false, isError: false, refetch: vi.fn() }) }));
vi.mock('../components/vizual/RahbarKartalari', () => ({ RahbarKartalari: () => null }));
vi.mock('../components/telefon/TelefonBonusKarta', () => ({ TelefonBonusKarta: () => <div data-testid="bonus" /> }));
vi.mock('../umumiy/ui/useIyerarxiya', async (asl) => ({ ...(await asl<object>()), useIyerarxiya: () => null }));
vi.mock('../lib/mobil/useMobilEkran', async (asl) => ({ ...(await asl<object>()), useMobilEkran: () => S.mobil }));
vi.mock('../api/t2-obyektlar-kesh', async (asl) => ({ ...(await asl<object>()), useT2ObyektlarRoyxati: () => ({ obyektlar: [], xato: '', yuklanmoqda: false }) }));
vi.mock('../api/t2-faollik', async (asl) => {
  const { useQuery } = await import('@tanstack/react-query');
  return { ...(await asl<object>()), useFaollikHolat: (kid: number | null) => useQuery({ queryKey: ['f', kid], queryFn: () => S.holat(kid), enabled: kid != null, retry: false }) };
});
vi.mock('../suhbat/api', async (asl) => { const m = await asl<{ suhbatApi: object }>(); return { ...m, suhbatApi: { ...m.suhbatApi, royxat: async () => ({ ok: true, natija: { qatorlar: [] }, royxat: [] }) } }; });
import { BoshBolim } from './bolimlar';

const yangi = { obyekt: false, smeta: false, telefon: false, f2: false, taklif: false, keyingi: 'obyekt', tayyor: false, namuna_obyekt_id: null, namuna_nom: null };
const och = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/q/bosh']}><BoshBolim /></MemoryRouter></QueryClientProvider>);
beforeEach(() => { S.mobil = false; S.direktor = true; S.superadmin = false; S.permissions = [...(ROLE_PERMISSIONS as Record<string, readonly string[]>).boss]; S.holat.mockResolvedValue(yangi); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Bosh: yangi mijozning boshlash joyi', () => {
  it('kompyuterda «Bugun» oynasida; havolalar /q ichida qoladi', async () => {
    och();
    const joy = await within(await screen.findByTestId('bugun-oyna')).findByTestId('birinchi-qadamlar');
    expect(within(joy).getByTestId('birinchi-qadamlar-keyingi').getAttribute('href')).toBe('/q/a/obyektlar?yangi=1');
    expect(screen.getAllByTestId('bonus')).toHaveLength(1);
    expect(screen.getAllByTestId('birinchi-qadamlar')).toHaveLength(1);
  });
  it('telefonda ro‘yxat tepasida, «Bugun» da takrorlanmaydi', async () => {
    S.mobil = true; och();
    await screen.findByTestId('birinchi-qadamlar');
    expect(screen.getAllByTestId('birinchi-qadamlar')).toHaveLength(1);
    expect(within(screen.getByTestId('bugun-oyna')).queryByTestId('birinchi-qadamlar')).toBeNull();
    /* Menyu qatorlari qadamlardan KEYIN va shu aylanadigan ro'yxat ichida — aks holda ular ekranni to'ldirib, qadamlar ko'rinmasdi. */
    const royxat = screen.getByTestId('bosh-royxat'); const tepa = within(royxat).getByTestId('bosh-tepa');
    expect(screen.getByTestId('birinchi-qadamlar').compareDocumentPosition(tepa) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('hamma qadam va telefon tayyor — hech narsa chizilmaydi', async () => {
    S.holat.mockResolvedValue({ ...yangi, obyekt: true, smeta: true, f2: true, taklif: true, telefon: true, tayyor: true, keyingi: null }); och();
    await waitFor(() => expect(S.holat).toHaveBeenCalled()); await screen.findByTestId('bugun-oyna');
    expect(screen.queryByTestId('yangi-mijoz-joyi')).toBeNull();
  });
  it('direktor emas yoki superadmin — so‘rov ham yuborilmaydi', async () => {
    S.direktor = false; och(); await screen.findByTestId('bugun-oyna'); cleanup();
    S.direktor = true; S.superadmin = true; och(); await screen.findByTestId('bugun-oyna');
    expect(S.holat).not.toHaveBeenCalled();
  });
});
