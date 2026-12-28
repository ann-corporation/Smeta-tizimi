import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { memo } from 'react';
import { KompaniyaProvider, useKompaniya } from './KompaniyaKontekst';

const men = {
  ok: true, platform_role: 'none', foydalanuvchi: { id: 7 }, azoliklar: [],
  context_kompaniyalar: [17, 21].map((id) => ({ kompaniya_id: id, nom: `K${id}`, kod: `K${id}`, faol: true, membership_role: 'boss', effective_role: 'boss', is_director: true })),
};
vi.mock('../../api/t2-men', () => ({ useMen: () => ({ data: men, isLoading: false, refetch: vi.fn() }) }));

afterEach(() => { cleanup(); localStorage.clear(); });

describe('ish joyi almashganda', () => {
  it('qayta chizilmaydigan sahifa skeletda qolmaydi; sessiya keshi saqlanadi', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['sessiya'], { email: 'a@example.test' });
    qc.setQueryData(['eski', 17], [1]);
    const javoblar: ((v: string) => void)[] = [];
    const Sahifa = memo(function Sahifa() {
      const q = useQuery({ queryKey: ['royxat'], queryFn: () => new Promise<string>((r) => { javoblar.push(r); }) });
      return <p>{q.data ?? 'skelet'}</p>;
    });
    function Tanla() { const k = useKompaniya(); return <button onClick={() => k.tanla(21)}>tanla</button>; }
    render(<QueryClientProvider client={qc}><KompaniyaProvider><Tanla /><Sahifa /></KompaniyaProvider></QueryClientProvider>);
    await waitFor(() => expect(javoblar).toHaveLength(1));
    fireEvent.click(screen.getByText('tanla'));
    await waitFor(() => expect(javoblar).toHaveLength(2));
    act(() => { javoblar[1]('yangi ish joyi'); });
    await waitFor(() => expect(screen.getByText('yangi ish joyi')).toBeTruthy());
    expect(qc.getQueryData(['sessiya'])).toEqual({ email: 'a@example.test' });
    expect(qc.getQueryData(['eski', 17])).toBeUndefined();
  });
});
