/** Bosh telefonda: suhbat xizmati ishlamasa ham ish qoladi; har rolning asosiy ishi birinchi ekranda. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ROLE_PERMISSIONS } from '../lib/company-authorization/effective-authorization';

const ST = vi.hoisted(() => ({ rol: 'bugalter', permissions: [] as string[], royxat: vi.fn() }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: false, superadmin: false, foydalanuvchi: { id: 1 }, joriy: { id: 5, rol: ST.rol, permissions: ST.permissions } }) }));
vi.mock('./useNavKontekst', () => ({ useNavKontekst: () => ({ superadmin: false, rol: ST.rol, permissions: ST.permissions }) }));
vi.mock('./useKutilmoqda', () => ({ useKutilmoqda: () => ({ data: { jami: 0, oqilmagan: 0, qatorlar: [] }, isPending: false, isError: false, refetch: vi.fn() }) }));
vi.mock('../components/vizual/RahbarKartalari', () => ({ RahbarKartalari: () => null }));
vi.mock('../umumiy/ui/useIyerarxiya', async (asl) => ({ ...(await asl<object>()), useIyerarxiya: () => null }));
vi.mock('../suhbat/api', async (asl) => { const m = await asl<{ suhbatApi: object }>(); return { ...m, suhbatApi: { ...m.suhbatApi, royxat: ST.royxat } }; });
import { BoshBolim } from './bolimlar';

const Joy = () => <div data-testid="joy">{useLocation().pathname}</div>;
const och = (rol: string) => {
  ST.rol = rol; ST.permissions = [...(ROLE_PERMISSIONS as Record<string, readonly string[]>)[rol]];
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/q/bosh']}><BoshBolim /><Joy /></MemoryRouter></QueryClientProvider>);
};
afterEach(() => { cleanup(); ST.royxat.mockReset(); });

describe('Bosh', () => {
  it('suhbatlar o‘qilmasa Bosh yo‘qolmaydi: tugmalar va Bugun qoladi, xabar faqat suhbat qismida', async () => {
    ST.royxat.mockResolvedValue({ ok: false, code: 'XATO' }); och('bugalter');
    expect(await screen.findByTestId('bosh-suhbat-xato')).toBeTruthy();
    expect(screen.getByTestId('bosh-kutilmoqda')).toBeTruthy(); expect(screen.getByTestId('bugun-tez')).toBeTruthy();
    fireEvent.click(within(screen.getByTestId('bosh-suhbat-xato')).getByRole('button'));
    await waitFor(() => expect(ST.royxat).toHaveBeenCalledTimes(2)); expect(screen.getByTestId('bosh-kutilmoqda')).toBeTruthy();
  });
  it.each([['bugalter', 'moliya', '/q/a/moliya'], ['kadr', 'hr', '/q/a/hr'], ['boss', 'moliya', '/q/a/moliya']])('%s: asosiy ishi bir bosishda', async (rol, kalit, yol) => {
    ST.royxat.mockResolvedValue({ ok: false, code: 'XATO' }); och(rol);
    fireEvent.click(await screen.findByTestId(`bosh-rol-${kalit}`)); expect(screen.getByTestId('joy').textContent).toBe(yol);
  });
});
