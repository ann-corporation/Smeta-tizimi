import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { KompaniyaProvider, useKompaniya } from './KompaniyaKontekst';

/* Yangi ochilgan / qo'shilgan kompaniya: tanla(id) ro'yxat yangilanmasdan chaqiriladi.
 * Oldin id ro'yxatda yo'q deb rad etilardi va yangi kompaniya hech qachon faol bo'lmasdi. */
const qator = (id: number) => ({ kompaniya_id: id, nom: `Kompaniya ${id}`, kod: `K${id}`, faol: true, membership_role: 'boss', effective_role: 'boss', is_director: true });
const holat = { men: { ok: true, platform_role: 'none', foydalanuvchi: { id: 7 }, azoliklar: [], context_kompaniyalar: [qator(17), qator(18)] } };
vi.mock('../../api/t2-men', () => ({ useMen: () => ({ data: holat.men, isLoading: false, refetch: vi.fn() }) }));

function Probe() {
  const k = useKompaniya();
  return <div><span data-testid="joriy">{k.joriy?.id ?? 'yo‘q'}</span><button onClick={() => k.tanla(21)}>tanla21</button></div>;
}
const daraxt = (qc: QueryClient) => <QueryClientProvider client={qc}><KompaniyaProvider><Probe /></KompaniyaProvider></QueryClientProvider>;

afterEach(() => { cleanup(); localStorage.clear(); });

describe('yangi kompaniya tanlovi kutiladi', () => {
  it('ro‘yxatda hali yo‘q kompaniya ro‘yxat yangilangach faol bo‘ladi', async () => {
    const qc = new QueryClient();
    const { rerender } = render(daraxt(qc));
    await waitFor(() => expect(screen.getByTestId('joriy').textContent).toBe('yo‘q'));
    fireEvent.click(screen.getByText('tanla21'));
    expect(screen.getByTestId('joriy').textContent).toBe('yo‘q');
    act(() => { holat.men = { ...holat.men, context_kompaniyalar: [qator(17), qator(18), qator(21)] }; });
    rerender(daraxt(qc));
    await waitFor(() => expect(screen.getByTestId('joriy').textContent).toBe('21'));
  });
});
